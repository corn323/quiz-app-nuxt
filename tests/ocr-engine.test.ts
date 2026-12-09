import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import sharp from 'sharp'
import { LatexOcrEngine } from '../electron/ocr/engine'

const modelDir = path.resolve('resources/ocr/models/rapid-latex-ocr')
const samplePath = path.resolve('ocr-samples/frac-superscript.png')
const hasModel = ['image_resizer.onnx', 'encoder.onnx', 'decoder.onnx', 'tokenizer.json'].every((file) =>
  fs.existsSync(path.join(modelDir, file)),
)
const hasSample = fs.existsSync(samplePath)

describe.skipIf(!hasModel || !hasSample)('OCR engine integration', () => {
  it(
    'recognizes a printed fraction formula',
    async () => {
      const engine = await LatexOcrEngine.create({
        imageResizer: path.join(modelDir, 'image_resizer.onnx'),
        encoder: path.join(modelDir, 'encoder.onnx'),
        decoder: path.join(modelDir, 'decoder.onnx'),
        tokenizer: path.join(modelDir, 'tokenizer.json'),
      })
      const { data, info } = await sharp(samplePath).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
      const result = await engine.recognize({ data: new Uint8Array(data), width: info.width, height: info.height })
      expect(result.latex).toContain('\\frac')
      expect(result.decodeSteps).toBeLessThan(200)
      expect(result.elapsedMs).toBeLessThan(60_000)
    },
    120_000,
  )
})
