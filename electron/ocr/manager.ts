import { fork } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import type { OcrProgressEvent, OcrRequest, OcrResult } from '../../shared/entities'
import type { OcrModelConfig } from './preprocess'
import { OcrEngineError } from './errors'

interface PendingTask {
  resolve: (result: OcrResult) => void
  reject: (error: Error) => void
}

interface ActiveModel {
  modelDir: string
  modelVersion: string
  config: OcrModelConfig
}

type WorkerMessage =
  | { type: 'ready' }
  | { type: 'init-error'; message: string }
  | { type: 'progress'; taskId: string; stage: OcrProgressEvent['stage']; step: number; maxSteps: number }
  | { type: 'result'; taskId: string; latex: string; elapsedMs: number; decodeSteps: number }
  | { type: 'error'; taskId: string; code: string; message: string }
  | { type: 'cancelled'; taskId: string }

export interface OcrManagerOptions {
  workerScript: string
  resolveModel: () => ActiveModel | null
  onProgress: (event: OcrProgressEvent) => void
}

const TASK_TIMEOUT_MS = 10 * 60 * 1000

export class OcrManager {
  private child: ChildProcess | null = null
  private initPromise: Promise<void> | null = null
  private readonly pending = new Map<string, PendingTask>()
  private readonly timers = new Map<string, NodeJS.Timeout>()
  private disposed = false

  constructor(private readonly options: OcrManagerOptions) {}

  async recognize(request: OcrRequest): Promise<OcrResult> {
    if (this.disposed) throw new OcrEngineError('OCR 服務已關閉')
    const model = this.options.resolveModel()
    if (!model) throw new OcrEngineError('OCR 模型尚未安裝，請至設定頁面安裝或匯入模型。')
    await this.ensureStarted(model)
    const child = this.child
    if (!child?.connected) throw new OcrEngineError('OCR 服務無法啟動')

    return await new Promise<OcrResult>((resolve, reject) => {
      this.pending.set(request.taskId, { resolve, reject })
      const timer = setTimeout(() => {
        this.pending.delete(request.taskId)
        this.timers.delete(request.taskId)
        this.send({ type: 'cancel', taskId: request.taskId })
        reject(new OcrEngineError('OCR 處理逾時'))
      }, TASK_TIMEOUT_MS)
      this.timers.set(request.taskId, timer)
      this.send({
        type: 'recognize',
        taskId: request.taskId,
        width: request.width,
        height: request.height,
        pixels: request.pixels,
      })
    })
  }

  cancel(taskId: string): void {
    if (this.pending.has(taskId)) this.send({ type: 'cancel', taskId })
  }

  async reset(): Promise<void> {
    await this.killChild()
  }

  async dispose(): Promise<void> {
    this.disposed = true
    for (const [, task] of this.pending) task.reject(new OcrEngineError('OCR 服務已關閉'))
    this.pending.clear()
    for (const timer of this.timers.values()) clearTimeout(timer)
    this.timers.clear()
    await this.killChild()
  }

  private async killChild(): Promise<void> {
    const child = this.child
    this.child = null
    this.initPromise = null
    if (!child?.connected) {
      child?.kill()
      return
    }
    this.sendTo(child, { type: 'shutdown' })
    await new Promise<void>((resolve) => {
      const timeout = setTimeout(() => {
        child.kill()
        resolve()
      }, 2_000)
      child.once('exit', () => {
        clearTimeout(timeout)
        resolve()
      })
    })
  }

  private send(message: Record<string, unknown>): void {
    if (this.child) this.sendTo(this.child, message)
  }

  private sendTo(child: ChildProcess, message: Record<string, unknown>): void {
    try {
      child.send(message)
    } catch {
      // channel already closed; the exit handler rejects pending tasks
    }
  }

  private ensureStarted(model: ActiveModel): Promise<void> {
    if (this.initPromise) return this.initPromise
    this.initPromise = new Promise<void>((resolve, reject) => {
      const child = fork(this.options.workerScript, [], {
        execPath: process.execPath,
        env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
        stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
        serialization: 'advanced',
      })
      this.child = child
      child.stdout?.on('data', (chunk: Buffer) => process.stdout.write(`[ocr] ${chunk.toString()}`))
      child.stderr?.on('data', (chunk: Buffer) => process.stderr.write(`[ocr] ${chunk.toString()}`))

      let settled = false
      const settleError = (error: Error) => {
        if (settled) return
        settled = true
        this.initPromise = null
        reject(error)
      }
      const settleOk = () => {
        if (settled) return
        settled = true
        resolve()
      }

      child.on('message', (raw: unknown) => {
        const message = raw as WorkerMessage
        switch (message.type) {
          case 'ready':
            settleOk()
            break
          case 'init-error':
            settleError(new OcrEngineError(`OCR 模型載入失敗：${message.message}`))
            break
          case 'progress':
            if (message.taskId) {
              this.options.onProgress({
                taskId: message.taskId,
                stage: message.stage,
                step: message.step,
                maxSteps: message.maxSteps,
              })
            }
            break
          case 'result': {
            const task = this.takePending(message.taskId)
            task?.resolve({
              taskId: message.taskId,
              latex: message.latex,
              elapsedMs: message.elapsedMs,
              modelVersion: model.modelVersion,
            })
            break
          }
          case 'error': {
            const task = this.takePending(message.taskId)
            task?.reject(new OcrEngineError(message.message))
            break
          }
          case 'cancelled': {
            const task = this.takePending(message.taskId)
            task?.reject(new OcrEngineError('OCR 工作已取消'))
            this.options.onProgress({ taskId: message.taskId, stage: 'cancelled' })
            break
          }
        }
      })

      child.on('error', (error) => settleError(error instanceof Error ? error : new Error(String(error))))
      child.on('exit', (code) => {
        this.child = null
        this.initPromise = null
        const error = new OcrEngineError(`OCR 服務意外結束（代碼 ${code ?? 'unknown'}）`)
        settleError(error)
        for (const [taskId, task] of this.pending) {
          const timer = this.timers.get(taskId)
          if (timer) clearTimeout(timer)
          this.timers.delete(taskId)
          task.reject(error)
        }
        this.pending.clear()
      })

      this.sendTo(child, {
        type: 'init',
        modelDir: model.modelDir,
        config: model.config,
      })
    })
    return this.initPromise
  }

  private takePending(taskId: string): PendingTask | undefined {
    const task = this.pending.get(taskId)
    if (!task) return undefined
    this.pending.delete(taskId)
    const timer = this.timers.get(taskId)
    if (timer) clearTimeout(timer)
    this.timers.delete(taskId)
    return task
  }
}
