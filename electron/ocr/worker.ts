import process from 'node:process'
import { LatexOcrEngine } from './engine'
import { OcrCancelledError } from './errors'
import type { OcrModelConfig } from './preprocess'

interface InitMessage {
  type: 'init'
  modelDir: string
  config: OcrModelConfig
}

interface RecognizeMessage {
  type: 'recognize'
  taskId: string
  width: number
  height: number
  pixels: Uint8Array
}

interface CancelMessage {
  type: 'cancel'
  taskId: string
}

interface ShutdownMessage {
  type: 'shutdown'
}

type ParentMessage = InitMessage | RecognizeMessage | CancelMessage | ShutdownMessage

type ProgressStage = 'loading-model' | 'preprocessing' | 'recognizing'

type WorkerMessage =
  | { type: 'ready' }
  | { type: 'init-error'; message: string }
  | { type: 'progress'; taskId: string; stage: ProgressStage; step: number; maxSteps: number }
  | { type: 'result'; taskId: string; latex: string; elapsedMs: number; decodeSteps: number }
  | { type: 'error'; taskId: string; code: string; message: string }
  | { type: 'cancelled'; taskId: string }

function send(message: WorkerMessage): void {
  process.send?.(message)
}

let engine: LatexOcrEngine | null = null
let initializing: Promise<void> | null = null
const cancelled = new Set<string>()
const queue: RecognizeMessage[] = []
let running = false

function ensureEngine(modelDir: string, config: OcrModelConfig): Promise<void> {
  if (engine) return Promise.resolve()
  if (!initializing) {
    initializing = LatexOcrEngine.create(
      {
        imageResizer: `${modelDir}/image_resizer.onnx`,
        encoder: `${modelDir}/encoder.onnx`,
        decoder: `${modelDir}/decoder.onnx`,
        tokenizer: `${modelDir}/tokenizer.json`,
      },
      config,
    )
      .then((created) => {
        engine = created
      })
      .catch((error: unknown) => {
        initializing = null
        throw error
      })
  }
  return initializing
}

async function processQueue(): Promise<void> {
  if (running) return
  running = true
  try {
    while (queue.length > 0) {
      const message = queue.shift()
      if (!message) continue
      if (cancelled.has(message.taskId)) {
        cancelled.delete(message.taskId)
        send({ type: 'cancelled', taskId: message.taskId })
        continue
      }
      if (!engine) {
        send({ type: 'error', taskId: message.taskId, code: 'MODEL_NOT_READY', message: 'OCR 模型尚未載入' })
        continue
      }
      try {
        const result = await engine.recognize(
          { data: message.pixels, width: message.width, height: message.height },
          {
            shouldCancel: () => cancelled.has(message.taskId),
            onProgress: (stage, step, maxSteps) => {
              send({ type: 'progress', taskId: message.taskId, stage, step, maxSteps })
            },
          },
        )
        send({
          type: 'result',
          taskId: message.taskId,
          latex: result.latex,
          elapsedMs: result.elapsedMs,
          decodeSteps: result.decodeSteps,
        })
      } catch (error: unknown) {
        if (error instanceof OcrCancelledError) {
          send({ type: 'cancelled', taskId: message.taskId })
        } else {
          const messageText = error instanceof Error ? error.message : String(error)
          console.error('[ocr-worker] recognition failed:', error)
          send({ type: 'error', taskId: message.taskId, code: 'OCR_FAILED', message: messageText })
        }
      } finally {
        cancelled.delete(message.taskId)
      }
    }
  } finally {
    running = false
  }
}

process.on('message', (raw: unknown) => {
  const message = raw as ParentMessage
  switch (message.type) {
    case 'init': {
      send({ type: 'progress', taskId: '', stage: 'loading-model', step: 0, maxSteps: 0 })
      ensureEngine(message.modelDir, message.config)
        .then(() => send({ type: 'ready' }))
        .catch((error: unknown) => send({ type: 'init-error', message: error instanceof Error ? error.message : String(error) }))
      break
    }
    case 'recognize': {
      queue.push(message)
      void processQueue()
      break
    }
    case 'cancel': {
      cancelled.add(message.taskId)
      break
    }
    case 'shutdown': {
      process.exit(0)
      break
    }
  }
})

process.on('disconnect', () => {
  process.exit(0)
})
