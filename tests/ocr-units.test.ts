import { describe, expect, it } from 'vitest'
import { postProcessLatex } from '../electron/ocr/postprocess'
import { LatexTokenizer } from '../electron/ocr/tokenizer'
import { cropToContent, minmaxSize, DEFAULT_MODEL_CONFIG, OcrPreprocessError } from '../electron/ocr/preprocess'
import { resizeGray } from '../electron/ocr/resize'

describe('LaTeX post-processing', () => {
  it('removes spaces around operators like the reference implementation', () => {
    expect(postProcessLatex('a + b = c')).toBe('a+b=c')
    expect(postProcessLatex('\\frac { 1 } { 2 }')).toBe('\\frac{1}{2}')
  })

  it('keeps escaped spaces and letter sequences intact', () => {
    expect(postProcessLatex('a\\ b')).toBe('a\\ b')
    expect(postProcessLatex('\\alpha \\beta')).toBe('\\alpha\\beta')
  })
})

describe('ByteLevel tokenizer', () => {
  it('decodes byte-level tokens and strips special tokens', () => {
    const tokenizer = new LatexTokenizer({
      model: {
        vocab: {
          '[PAD]': 0,
          '[BOS]': 1,
          '[EOS]': 2,
          'Ġ': 3,
          a: 4,
          b: 5,
          '?': 6,
        },
      },
    })
    expect(tokenizer.decode([4, 5])).toBe('ab')
    expect(tokenizer.decode([1, 4, 3, 5, 2])).toBe('ab')
    expect(tokenizer.decode([4, 6, 5])).toBe('a b')
  })
})

function makeRgba(width: number, height: number, draw: (x: number, y: number) => [number, number, number, number]): {
  data: Uint8Array
  width: number
  height: number
} {
  const data = new Uint8Array(width * height * 4)
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const [r, g, b, a] = draw(x, y)
      const offset = (y * width + x) * 4
      data[offset] = r
      data[offset + 1] = g
      data[offset + 2] = b
      data[offset + 3] = a
    }
  }
  return { data, width, height }
}

describe('OCR preprocessing', () => {
  it('crops to the ink bounding box and pads to a multiple of 32', () => {
    const image = makeRgba(100, 60, (x, y) => (x >= 20 && x < 60 && y >= 10 && y < 40 ? [0, 0, 0, 255] : [255, 255, 255, 255]))
    const cropped = cropToContent(image)
    expect(cropped.width % 32).toBe(0)
    expect(cropped.height % 32).toBe(0)
    expect(cropped.width).toBe(64)
    expect(cropped.height).toBe(32)
    expect(cropped.data[0]).toBe(0)
    expect(cropped.data[cropped.width - 1]).toBe(255)
  })

  it('inverts dark-background images to dark ink on light background', () => {
    const image = makeRgba(64, 32, (x, y) => (x >= 8 && x < 40 && y >= 8 && y < 24 ? [255, 255, 255, 255] : [0, 0, 0, 255]))
    const cropped = cropToContent(image)
    expect(cropped.data[0]).toBe(0)
    const center = cropped.data[Math.floor(cropped.height / 2) * cropped.width + Math.floor(cropped.width / 2)]
    expect(center).toBe(255)
  })

  it('rejects blank images with a clear error', () => {
    const image = makeRgba(64, 32, () => [255, 255, 255, 255])
    expect(() => cropToContent(image)).toThrow(OcrPreprocessError)
  })

  it('pads small images up to the minimum dimensions', () => {
    const image = { data: new Uint8Array(8 * 8).fill(255), width: 8, height: 8 }
    const result = minmaxSize(image, DEFAULT_MODEL_CONFIG)
    expect(result.width).toBe(32)
    expect(result.height).toBe(32)
  })
})

describe('grayscale resize', () => {
  it('keeps uniform images uniform', () => {
    const image = { data: new Uint8Array(64 * 64).fill(120), width: 64, height: 64 }
    const result = resizeGray(image, 32, 48, 'lanczos')
    expect(result.width).toBe(32)
    expect(result.height).toBe(48)
    for (const value of result.data) expect(value).toBe(120)
  })

  it('preserves a solid square when downscaling', () => {
    const width = 64
    const height = 64
    const data = new Uint8Array(width * height).fill(255)
    for (let y = 16; y < 48; y += 1) {
      for (let x = 16; x < 48; x += 1) data[y * width + x] = 0
    }
    const result = resizeGray({ data, width, height }, 32, 32, 'bilinear')
    const center = result.data[16 * 32 + 16]
    expect(center).toBeLessThan(30)
  })
})
