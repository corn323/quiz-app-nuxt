import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import * as ort from 'onnxruntime-node'
import {
  DEFAULT_MODEL_CONFIG,
  OcrPreprocessError,
  argmax,
  cropToContent,
  minmaxSize,
  resizeForLoop,
  toTensor,
} from './preprocess'
import type { OcrModelConfig, RgbaImage } from './preprocess'
import { LatexTokenizer } from './tokenizer'
import type { TokenizerFile } from './tokenizer'
import { postProcessLatex } from './postprocess'
import { OcrCancelledError, OcrEngineError } from './errors'

export interface OcrEnginePaths {
  imageResizer: string
  encoder: string
  decoder: string
  tokenizer: string
}

export interface OcrEngineOptions {
  shouldCancel?: () => boolean
  onProgress?: (stage: 'loading-model' | 'preprocessing' | 'recognizing', step: number, maxSteps: number) => void
}

export interface OcrEngineResult {
  latex: string
  elapsedMs: number
  preprocessMs: number
  decodeSteps: number
}

function ensureFile(filePath: string): void {
  if (!fs.existsSync(filePath)) {
    throw new OcrEngineError(`找不到 OCR 模型檔案：${path.basename(filePath)}`)
  }
}

export class LatexOcrEngine {
  private constructor(
    private readonly resizer: ort.InferenceSession,
    private readonly encoder: ort.InferenceSession,
    private readonly decoder: ort.InferenceSession,
    private readonly tokenizer: LatexTokenizer,
    private readonly config: OcrModelConfig,
  ) {}

  static async create(paths: OcrEnginePaths, config: OcrModelConfig = DEFAULT_MODEL_CONFIG): Promise<LatexOcrEngine> {
    ensureFile(paths.imageResizer)
    ensureFile(paths.encoder)
    ensureFile(paths.decoder)
    ensureFile(paths.tokenizer)

    const options: ort.InferenceSession.SessionOptions = {
      executionProviders: ['cpu'],
      graphOptimizationLevel: 'all',
      intraOpNumThreads: Math.max(1, Math.min(4, Math.floor(os.cpus().length / 2))),
    }

    const [resizer, encoder, decoder] = await Promise.all([
      ort.InferenceSession.create(paths.imageResizer, options),
      ort.InferenceSession.create(paths.encoder, options),
      ort.InferenceSession.create(paths.decoder, options),
    ])
    const tokenizerFile = JSON.parse(fs.readFileSync(paths.tokenizer, 'utf-8')) as TokenizerFile
    return new LatexOcrEngine(resizer, encoder, decoder, new LatexTokenizer(tokenizerFile), config)
  }

  async recognize(image: RgbaImage, options: OcrEngineOptions = {}): Promise<OcrEngineResult> {
    const startedAt = performance.now()
    const checkCancel = () => {
      if (options.shouldCancel?.()) throw new OcrCancelledError()
    }

    const cropped = cropToContent(image)
    const initial = minmaxSize(cropped, this.config)

    let ratio = 1
    let width = initial.width
    let height = initial.height
    let prepared = initial
    for (let iteration = 0; iteration < 10; iteration += 1) {
      checkCancel()
      height = Math.trunc(height * ratio)
      const { padded } = resizeForLoop(initial, ratio, width, height, this.config)
      prepared = padded
      const tensor = toTensor(padded)
      const probs = await this.runResizer(tensor, padded.width, padded.height)
      const bucket = argmax(probs)
      width = (bucket + 1) * 32
      if (width === padded.width) break
      ratio = width / padded.width
    }

    const preprocessMs = performance.now() - startedAt
    options.onProgress?.('preprocessing', 0, this.config.maxSeqLen)
    checkCancel()

    const encoderInput = new ort.Tensor('float32', toTensor(prepared), [1, 1, prepared.height, prepared.width])
    const encoderOutput = await this.encoder.run({ input: encoderInput })
    const context = encoderOutput.output
    if (!context) throw new OcrEngineError('OCR 編碼器沒有輸出')

    const ids: number[] = [this.config.bosToken]
    const mask: number[] = [1]
    let decodeSteps = 0

    for (let step = 0; step < this.config.maxSeqLen; step += 1) {
      checkCancel()
      const windowIds = ids.slice(-this.config.maxSeqLen)
      const windowMask = mask.slice(-this.config.maxSeqLen)
      const xTensor = new ort.Tensor(
        'int64',
        BigInt64Array.from(windowIds.map((id) => BigInt(id))),
        [1, windowIds.length],
      )
      const maskTensor = new ort.Tensor('bool', Uint8Array.from(windowMask), [1, windowMask.length])
      const decoderOutput = await this.decoder.run({ x: xTensor, mask: maskTensor, context })
      const logits = decoderOutput.output
      if (!logits || !(logits.data instanceof Float32Array)) throw new OcrEngineError('OCR 解碼器沒有輸出')

      const sequenceLength = windowIds.length
      const vocabSize = logits.dims[2] ?? 8000
      const offset = (sequenceLength - 1) * vocabSize
      let best = 0
      let bestValue = Number.NEGATIVE_INFINITY
      for (let i = 0; i < vocabSize; i += 1) {
        const value = logits.data[offset + i] ?? Number.NEGATIVE_INFINITY
        if (value > bestValue) {
          bestValue = value
          best = i
        }
      }
      ids.push(best)
      mask.push(1)
      decodeSteps += 1
      options.onProgress?.('recognizing', step + 1, this.config.maxSeqLen)
      if (best === this.config.eosToken) break
    }

    const latex = postProcessLatex(this.tokenizer.decode(ids.slice(1)))
    if (!latex) {
      throw new OcrPreprocessError('無法從圖片辨識出公式，請嘗試重新裁切或使用更清晰的圖片。')
    }
    return {
      latex,
      elapsedMs: performance.now() - startedAt,
      preprocessMs,
      decodeSteps,
    }
  }

  private async runResizer(tensor: Float32Array, width: number, height: number): Promise<Float32Array> {
    const input = new ort.Tensor('float32', tensor, [1, 1, height, width])
    const output = await this.resizer.run({ input })
    const result = output.output
    if (!result || !(result.data instanceof Float32Array)) throw new OcrEngineError('影像縮放模型沒有輸出')
    return result.data
  }
}
