export class OcrCancelledError extends Error {
  constructor() {
    super('OCR 工作已取消')
    this.name = 'OcrCancelledError'
  }
}

export class OcrEngineError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'OcrEngineError'
  }
}
