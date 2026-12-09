export interface GrayImage {
  data: Uint8Array
  width: number
  height: number
}

export type ResizeFilter = 'bilinear' | 'lanczos'

const SUPPORT: Record<ResizeFilter, number> = { bilinear: 1, lanczos: 3 }

function kernel(filter: ResizeFilter, x: number): number {
  const ax = Math.abs(x)
  if (filter === 'bilinear') {
    return ax < 1 ? 1 - ax : 0
  }
  if (ax === 0) return 1
  if (ax >= 3) return 0
  const pix = Math.PI * x
  return (3 * Math.sin(pix) * Math.sin(pix / 3)) / (pix * pix)
}

interface PassPlan {
  start: number
  weights: number[]
}

function planPass(srcLength: number, dstLength: number, filter: ResizeFilter): PassPlan[] {
  const scale = srcLength / dstLength
  const filterscale = scale < 1 ? 1 : scale
  const support = SUPPORT[filter] * filterscale
  const plans: PassPlan[] = []
  for (let i = 0; i < dstLength; i += 1) {
    const center = (i + 0.5) * scale
    let start = Math.floor(center - support + 0.5)
    if (start < 0) start = 0
    let end = Math.floor(center + support + 0.5)
    if (end > srcLength) end = srcLength
    if (end <= start) {
      start = Math.max(0, Math.min(srcLength - 1, start))
      end = start + 1
    }
    const weights: number[] = []
    let sum = 0
    for (let j = start; j < end; j += 1) {
      const weight = kernel(filter, (j - center + 0.5) / filterscale)
      weights.push(weight)
      sum += weight
    }
    if (sum === 0) {
      weights.fill(1)
      sum = weights.length
    }
    for (let k = 0; k < weights.length; k += 1) weights[k] = (weights[k] ?? 0) / sum
    plans.push({ start, weights })
  }
  return plans
}

function clampRound(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)))
}

function resizeHorizontal(src: GrayImage, dstWidth: number, filter: ResizeFilter): Float64Array {
  const plans = planPass(src.width, dstWidth, filter)
  const dst = new Float64Array(dstWidth * src.height)
  for (let row = 0; row < src.height; row += 1) {
    const srcRow = row * src.width
    const dstRow = row * dstWidth
    for (let x = 0; x < dstWidth; x += 1) {
      const plan = plans[x]!
      let value = 0
      for (let j = 0; j < plan.weights.length; j += 1) {
        value += (src.data[srcRow + plan.start + j] ?? 0) * plan.weights[j]!
      }
      dst[dstRow + x] = value
    }
  }
  return dst
}

function resizeVertical(src: Float64Array, width: number, srcHeight: number, dstHeight: number, filter: ResizeFilter): Uint8Array {
  const plans = planPass(srcHeight, dstHeight, filter)
  const dst = new Uint8Array(width * dstHeight)
  for (let y = 0; y < dstHeight; y += 1) {
    const plan = plans[y]!
    const dstRow = y * width
    for (let x = 0; x < width; x += 1) {
      let value = 0
      for (let j = 0; j < plan.weights.length; j += 1) {
        value += (src[(plan.start + j) * width + x] ?? 0) * plan.weights[j]!
      }
      dst[dstRow + x] = clampRound(value)
    }
  }
  return dst
}

export function resizeGray(src: GrayImage, width: number, height: number, filter: ResizeFilter): GrayImage {
  const dstWidth = Math.max(1, Math.round(width))
  const dstHeight = Math.max(1, Math.round(height))
  if (src.width === dstWidth && src.height === dstHeight) {
    return { data: src.data.slice(), width: src.width, height: src.height }
  }

  const horizontalFloat = resizeHorizontal(src, dstWidth, filter)
  const horizontal = new Uint8Array(horizontalFloat.length)
  for (let i = 0; i < horizontalFloat.length; i += 1) horizontal[i] = clampRound(horizontalFloat[i]!)

  const vertical = resizeVertical(
    Float64Array.from(horizontal),
    dstWidth,
    src.height,
    dstHeight,
    filter,
  )

  return { data: vertical, width: dstWidth, height: dstHeight }
}
