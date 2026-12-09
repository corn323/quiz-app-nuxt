import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import { LatexOcrEngine } from '../electron/ocr/engine'

interface TruthSample {
  id: string
  file: string
  latex: string
  quality: string
  width: number
  height: number
}

interface ReferenceResult {
  id: string
  latex: string
  elapsed: number
}

interface SampleReport {
  id: string
  quality: string
  groundTruth: string
  reference: string | null
  recognized: string
  matchesReference: boolean
  similarityToTruth: number
  similarityToReference: number | null
  structureF1: number
  timeMs: number
  decodeSteps: number
  width: number
  height: number
}

function normalizeLatex(input: string): string {
  return input
    .replace(/\\left|\\right/g, '')
    .replace(/\\[dt]frac/g, '\\frac')
    .replace(/\\[,;:! ]/g, '')
    .replace(/\\mathrm\s*\{([^{}]*)\}/g, '$1')
    .replace(/\\text\s*\{([^{}]*)\}/g, '$1')
    .replace(/\\displaystyle|\\textstyle/g, '')
    .replace(/[{}()\s]/g, '')
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0
  const m = a.length
  const n = b.length
  if (m === 0) return n
  if (n === 0) return m
  let previous = Array.from({ length: n + 1 }, (_, j) => j)
  for (let i = 1; i <= m; i += 1) {
    const current = [i]
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      current[j] = Math.min((previous[j] ?? 0) + 1, (current[j - 1] ?? 0) + 1, (previous[j - 1] ?? 0) + cost)
    }
    previous = current
  }
  return previous[n] ?? 0
}

function similarity(a: string, b: string): number {
  const na = normalizeLatex(a)
  const nb = normalizeLatex(b)
  const maxLength = Math.max(na.length, nb.length)
  if (maxLength === 0) return 1
  return 1 - levenshtein(na, nb) / maxLength
}

function commandSet(latex: string): Map<string, number> {
  const counts = new Map<string, number>()
  for (const match of latex.matchAll(/\\[a-zA-Z]+/g)) {
    counts.set(match[0], (counts.get(match[0]) ?? 0) + 1)
  }
  return counts
}

function structureF1(reference: string, candidate: string): number {
  const ref = commandSet(reference)
  const cand = commandSet(candidate)
  if (ref.size === 0 && cand.size === 0) return 1
  let overlap = 0
  for (const [command, count] of ref) {
    overlap += Math.min(count, cand.get(command) ?? 0)
  }
  const refTotal = [...ref.values()].reduce((a, b) => a + b, 0)
  const candTotal = [...cand.values()].reduce((a, b) => a + b, 0)
  if (refTotal + candTotal === 0) return 1
  return (2 * overlap) / (refTotal + candTotal)
}

function percentile(values: number[], p: number): number {
  const sorted = [...values].sort((a, b) => a - b)
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1))
  return sorted[index] ?? 0
}

async function main(): Promise<void> {
  const baseDir = path.resolve('ocr-samples')
  const modelDir = path.resolve('resources/ocr/models/rapid-latex-ocr')
  const samples = JSON.parse(fs.readFileSync(path.join(baseDir, 'ground-truth.json'), 'utf-8')) as TruthSample[]
  const referencePath = path.join(baseDir, 'reference.json')
  const reference = fs.existsSync(referencePath)
    ? (JSON.parse(fs.readFileSync(referencePath, 'utf-8')) as ReferenceResult[])
    : []
  const referenceById = new Map(reference.map((entry) => [entry.id, entry]))

  const modelSizeBytes = ['image_resizer.onnx', 'encoder.onnx', 'decoder.onnx', 'tokenizer.json'].reduce(
    (sum, file) => sum + fs.statSync(path.join(modelDir, file)).size,
    0,
  )

  const rssBeforeLoad = process.memoryUsage().rss
  const loadStart = performance.now()
  const engine = await LatexOcrEngine.create({
    imageResizer: path.join(modelDir, 'image_resizer.onnx'),
    encoder: path.join(modelDir, 'encoder.onnx'),
    decoder: path.join(modelDir, 'decoder.onnx'),
    tokenizer: path.join(modelDir, 'tokenizer.json'),
  })
  const loadMs = performance.now() - loadStart
  const rssAfterLoad = process.memoryUsage().rss

  const reports: SampleReport[] = []
  for (const sample of samples) {
    const { data, info } = await sharp(path.join(baseDir, sample.file))
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true })
    const start = performance.now()
    const result = await engine.recognize({ data: new Uint8Array(data), width: info.width, height: info.height })
    const timeMs = performance.now() - start
    const ref = referenceById.get(sample.id)
    reports.push({
      id: sample.id,
      quality: sample.quality,
      groundTruth: sample.latex,
      reference: ref?.latex ?? null,
      recognized: result.latex,
      matchesReference: ref ? normalizeLatex(ref.latex) === normalizeLatex(result.latex) : false,
      similarityToTruth: similarity(sample.latex, result.latex),
      similarityToReference: ref ? similarity(ref.latex, result.latex) : null,
      structureF1: structureF1(sample.latex, result.latex),
      timeMs,
      decodeSteps: result.decodeSteps,
      width: info.width,
      height: info.height,
    })
    console.log(
      `${sample.id.padEnd(18)} ${(timeMs / 1000).toFixed(2)}s  steps=${String(result.decodeSteps).padStart(3)}  sim=${reports[reports.length - 1]?.similarityToTruth.toFixed(2)}  ${result.latex}`,
    )
  }

  const rssAfterRun = process.memoryUsage().rss
  const times = reports.map((report) => report.timeMs)
  const means = {
    similarityToTruth: reports.reduce((sum, report) => sum + report.similarityToTruth, 0) / reports.length,
    structureF1: reports.reduce((sum, report) => sum + report.structureF1, 0) / reports.length,
    referenceAgreement:
      reference.length > 0
        ? reports.filter((report) => report.matchesReference).length / reports.length
        : null,
  }

  const summary = {
    generatedAt: new Date().toISOString(),
    model: {
      id: 'rapid-latex-ocr',
      version: '0.0.9-onnx',
      totalSizeBytes: modelSizeBytes,
      loadMs,
    },
    environment: {
      platform: process.platform,
      arch: process.arch,
      cpu: (await import('node:os')).cpus()[0]?.model ?? 'unknown',
      cpuCount: (await import('node:os')).cpus().length,
      node: process.version,
      memoryTotalBytes: (await import('node:os')).totalmem(),
    },
    resourceUsage: {
      rssBeforeLoadBytes: rssBeforeLoad,
      rssAfterLoadBytes: rssAfterLoad,
      rssAfterRunBytes: rssAfterRun,
      rssDeltaRunBytes: rssAfterRun - rssAfterLoad,
    },
    timing: {
      totalMs: times.reduce((a, b) => a + b, 0),
      meanMs: times.reduce((a, b) => a + b, 0) / times.length,
      medianMs: percentile(times, 50),
      p90Ms: percentile(times, 90),
      minMs: Math.min(...times),
      maxMs: Math.max(...times),
    },
    quality: means,
    samples: reports,
  }

  fs.writeFileSync(path.join(baseDir, 'benchmark.json'), JSON.stringify(summary, null, 2))
  console.log('\n=== 摘要 ===')
  console.log(`模型大小：${(modelSizeBytes / 1024 / 1024).toFixed(1)} MB，載入時間：${(loadMs / 1000).toFixed(2)}s`)
  console.log(`平均辨識時間：${(summary.timing.meanMs / 1000).toFixed(2)}s（中位數 ${(summary.timing.medianMs / 1000).toFixed(2)}s，P90 ${(summary.timing.p90Ms / 1000).toFixed(2)}s）`)
  console.log(`與標準答案平均相似度：${(means.similarityToTruth * 100).toFixed(1)}%`)
  console.log(`結構（LaTeX 指令）F1：${(means.structureF1 * 100).toFixed(1)}%`)
  console.log(`與 Python 參考實作輸出一致比例：${means.referenceAgreement === null ? '（無參考資料）' : `${(means.referenceAgreement * 100).toFixed(1)}%`}`)
  console.log(`執行後 RSS 增量：${((rssAfterRun - rssAfterLoad) / 1024 / 1024).toFixed(1)} MB`)
}

main().catch((error: unknown) => {
  console.error(error)
  process.exit(1)
})
