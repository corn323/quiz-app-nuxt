import { resizeGray } from './resize'
import type { GrayImage, ResizeFilter } from './resize'

export interface RgbaImage {
  data: Uint8Array
  width: number
  height: number
}

export interface OcrModelConfig {
  maxWidth: number
  maxHeight: number
  minWidth: number
  minHeight: number
  bosToken: number
  eosToken: number
  maxSeqLen: number
}

export const DEFAULT_MODEL_CONFIG: OcrModelConfig = {
  maxWidth: 672,
  maxHeight: 192,
  minWidth: 32,
  minHeight: 32,
  bosToken: 1,
  eosToken: 2,
  maxSeqLen: 512,
}

export class OcrPreprocessError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'OcrPreprocessError'
  }
}

const MEAN = 0.7931
const STD = 0.1738
const PADDING_MULTIPLE = 32

function roundToUint8(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)))
}

export function cropToContent(input: RgbaImage): GrayImage {
  const pixelCount = input.width * input.height
  const luminance = new Uint8Array(pixelCount)
  const alpha = new Uint8Array(pixelCount)

  let alphaSum = 0
  let alphaSumSq = 0
  for (let i = 0; i < pixelCount; i += 1) {
    const offset = i * 4
    const r = input.data[offset] ?? 0
    const g = input.data[offset + 1] ?? 0
    const b = input.data[offset + 2] ?? 0
    const a = input.data[offset + 3] ?? 255
    luminance[i] = Math.round(0.299 * r + 0.587 * g + 0.114 * b)
    alpha[i] = a
    alphaSum += a
    alphaSumSq += a * a
  }

  const alphaMean = alphaSum / pixelCount
  const alphaVariance = alphaSumSq / pixelCount - alphaMean * alphaMean
  const useAlpha = alphaVariance > 1e-6

  const data = new Float64Array(pixelCount)
  let min = Number.POSITIVE_INFINITY
  let max = Number.NEGATIVE_INFINITY
  for (let i = 0; i < pixelCount; i += 1) {
    const value = useAlpha ? 255 - (alpha[i] ?? 255) : (luminance[i] ?? 0)
    data[i] = value
    if (value < min) min = value
    if (value > max) max = value
  }
  if (max <= min) {
    throw new OcrPreprocessError('圖片中找不到可辨識的內容，請確認選取的區域包含公式。')
  }

  let sum = 0
  const range = max - min
  for (let i = 0; i < pixelCount; i += 1) {
    data[i] = ((data[i]! - min) / range) * 255
    sum += data[i]!
  }
  const mean = sum / pixelCount

  const mask = new Uint8Array(pixelCount)
  if (mean > 128) {
    for (let i = 0; i < pixelCount; i += 1) mask[i] = data[i]! < 128 ? 255 : 0
  } else {
    for (let i = 0; i < pixelCount; i += 1) {
      mask[i] = data[i]! > 128 ? 255 : 0
      data[i] = 255 - data[i]!
    }
  }

  let xMin = input.width
  let yMin = input.height
  let xMax = -1
  let yMax = -1
  for (let y = 0; y < input.height; y += 1) {
    for (let x = 0; x < input.width; x += 1) {
      if (mask[y * input.width + x]) {
        if (x < xMin) xMin = x
        if (x > xMax) xMax = x
        if (y < yMin) yMin = y
        if (y > yMax) yMax = y
      }
    }
  }
  if (xMax < xMin || yMax < yMin) {
    throw new OcrPreprocessError('圖片中找不到可辨識的內容，請確認選取的區域包含公式。')
  }

  const cropWidth = xMax - xMin + 1
  const cropHeight = yMax - yMin + 1
  const paddedWidth = Math.ceil(cropWidth / PADDING_MULTIPLE) * PADDING_MULTIPLE
  const paddedHeight = Math.ceil(cropHeight / PADDING_MULTIPLE) * PADDING_MULTIPLE
  const output = new Uint8Array(paddedWidth * paddedHeight).fill(255)

  for (let y = 0; y < cropHeight; y += 1) {
    for (let x = 0; x < cropWidth; x += 1) {
      const source = data[(y + yMin) * input.width + (x + xMin)]!
      output[y * paddedWidth + x] = roundToUint8(source)
    }
  }

  return { data: output, width: paddedWidth, height: paddedHeight }
}

export function minmaxSize(img: GrayImage, config: OcrModelConfig): GrayImage {
  let current = img
  const maxDims = [config.maxWidth, config.maxHeight]
  const ratios = [current.width / maxDims[0]!, current.height / maxDims[1]!]
  const maxRatio = Math.max(...ratios)
  if (maxRatio > 1) {
    const width = Math.max(1, Math.floor(current.width / maxRatio))
    const height = Math.max(1, Math.floor(current.height / maxRatio))
    current = resizeGray(current, width, height, 'bilinear')
  }

  const targetWidth = Math.max(current.width, config.minWidth)
  const targetHeight = Math.max(current.height, config.minHeight)
  if (targetWidth !== current.width || targetHeight !== current.height) {
    const padded = new Uint8Array(targetWidth * targetHeight).fill(255)
    for (let y = 0; y < current.height; y += 1) {
      padded.set(current.data.subarray(y * current.width, (y + 1) * current.width), y * targetWidth)
    }
    current = { data: padded, width: targetWidth, height: targetHeight }
  }
  return current
}

export function toTensor(img: GrayImage): Float32Array {
  const tensor = new Float32Array(img.width * img.height)
  const mean = MEAN * 255
  const inverseStd = 1 / (STD * 255)
  for (let i = 0; i < img.data.length; i += 1) {
    tensor[i] = ((img.data[i] ?? 0) - mean) * inverseStd
  }
  return tensor
}

export function resizeForLoop(
  img: GrayImage,
  ratio: number,
  width: number,
  height: number,
  config: OcrModelConfig,
): { resized: GrayImage; padded: GrayImage } {
  const filter: ResizeFilter = ratio > 1 ? 'bilinear' : 'lanczos'
  const resized = resizeGray(img, width, height, filter)
  const limited = minmaxSize(resized, config)
  const padded = padToMultiple(limited)
  return { resized, padded }
}

export function padToMultiple(img: GrayImage): GrayImage {
  const width = Math.ceil(img.width / PADDING_MULTIPLE) * PADDING_MULTIPLE
  const height = Math.ceil(img.height / PADDING_MULTIPLE) * PADDING_MULTIPLE
  if (width === img.width && height === img.height) return img
  const padded = new Uint8Array(width * height).fill(255)
  for (let y = 0; y < img.height; y += 1) {
    padded.set(img.data.subarray(y * img.width, (y + 1) * img.width), y * width)
  }
  return { data: padded, width, height }
}

export function argmax(values: Float32Array | number[]): number {
  let best = 0
  let bestValue = Number.NEGATIVE_INFINITY
  for (let i = 0; i < values.length; i += 1) {
    const value = values[i] ?? Number.NEGATIVE_INFINITY
    if (value > bestValue) {
      bestValue = value
      best = i
    }
  }
  return best
}
