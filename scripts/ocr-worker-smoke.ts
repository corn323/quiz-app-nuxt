import fs from 'node:fs'
import path from 'node:path'
import { app, nativeImage } from 'electron'
import { OcrManager } from '../electron/ocr/manager'
import type { OcrModelConfig } from '../electron/ocr/preprocess'

function loadConfig(): OcrModelConfig {
  const manifestPath = path.resolve('resources/ocr/models/manifest.json')
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as { models: { config: OcrModelConfig }[] }
  const config = manifest.models[0]?.config
  if (!config) throw new Error('manifest config missing')
  return config
}

function loadRgba(filePath: string): { data: Uint8Array; width: number; height: number } {
  const image = nativeImage.createFromPath(filePath)
  const size = image.getSize()
  const bgra = image.toBitmap()
  const data = new Uint8Array(bgra.length)
  for (let i = 0; i < bgra.length; i += 4) {
    data[i] = bgra[i + 2] ?? 0
    data[i + 1] = bgra[i + 1] ?? 0
    data[i + 2] = bgra[i] ?? 0
    data[i + 3] = bgra[i + 3] ?? 255
  }
  return { data, width: size.width, height: size.height }
}

app.whenReady().then(async () => {
  try {
    const modelDir = path.resolve('resources/ocr/models/rapid-latex-ocr')
    const model: OcrModelConfig = loadConfig()
    const manager = new OcrManager({
      workerScript: path.resolve('dist-electron/ocr-worker.cjs'),
      resolveModel: () => ({ modelDir, modelVersion: 'smoke-test', config: model }),
      onProgress: (event) => {
        if (event.stage === 'recognizing' && (event.step ?? 0) % 5 === 0) {
          console.log(`progress: ${event.stage} ${event.step}/${event.maxSteps}`)
        }
      },
    })

    const image = loadRgba(path.resolve('ocr-samples/frac-superscript.png'))
    console.log(`image: ${image.width}x${image.height}`)
    const request = { width: image.width, height: image.height, pixels: image.data }
    const started = Date.now()
    const result = await manager.recognize({ taskId: 'smoke-1', ...request })
    console.log(`OCR result (${Date.now() - started}ms): ${result.latex}`)

    const cancelled = manager.recognize({ taskId: 'smoke-2', ...request })
    setTimeout(() => manager.cancel('smoke-2'), 100)
    try {
      await cancelled
      console.log('cancel test: completed before cancel')
    } catch (error) {
      console.log(`cancel test: ${(error as Error).message}`)
    }

    await manager.dispose()
    console.log('worker disposed cleanly')
    app.quit()
  } catch (error) {
    console.error('SMOKE FAILED', error)
    app.exit(1)
  }
})
