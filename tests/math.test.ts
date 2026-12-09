import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Packer } from 'docx'
import { MATH_SAMPLES } from './helpers/math-samples'
import { createTempDatabase } from './helpers/database'
import type { TempDatabase } from './helpers/database'
import { readZipEntries } from './helpers/zip'
import { normalizeMathLatex } from '../shared/math/latex'
import { renderLatexToHtml } from '../shared/math/render'
import { latexToOmml } from '../shared/docx/math'
import { buildExamDocument } from '../shared/docx/document'
import { createDefaultExamSettings } from '../shared/defaults'
import type { Exam } from '../shared/exam'
import { QuestionRepository } from '../electron/db/questions'
import { richContent } from '../shared/content'

describe('MathLive compatibility normalization', () => {
  it('rewrites MathLive constants into standard LaTeX', () => {
    expect(normalizeMathLatex(String.raw`\exponentialE`)).toBe(String.raw`\mathrm{e}`)
    expect(normalizeMathLatex(String.raw`\imaginaryI`)).toBe(String.raw`\mathrm{i}`)
    expect(normalizeMathLatex(String.raw`\differentialD x`)).toBe(String.raw`\mathrm{d} x`)
  })

  it('keeps placeholder content and replaces empty placeholders', () => {
    expect(normalizeMathLatex(String.raw`\placeholder[sel]{x+1}`)).toBe('x+1')
    expect(normalizeMathLatex(String.raw`\placeholder{}`)).toBe(String.raw`\square`)
  })

  it('does not touch unknown or standard commands', () => {
    expect(normalizeMathLatex(String.raw`\frac{a}{b}+\exponentialEuler`)).toBe(String.raw`\frac{a}{b}+\exponentialEuler`)
  })

  it('fixes the formula from the screenshot', () => {
    const result = renderLatexToHtml(String.raw`9999\exponentialE\pi`)
    expect(result.ok).toBe(true)
    expect(result.error).toBeNull()
    expect(result.html).toContain('katex')
    expect(result.latex).toBe(String.raw`9999\mathrm{e}\pi`)
  })
})

describe('display rendering', () => {
  it('reports unsupported commands clearly instead of silently drawing raw text', () => {
    const result = renderLatexToHtml(String.raw`\thisCommandDoesNotExist{x}`)
    expect(result.ok).toBe(false)
    expect(result.html).toBe('')
    expect(result.error).toContain(String.raw`\thisCommandDoesNotExist`)
  })

  it('reports malformed input without throwing', () => {
    const result = renderLatexToHtml(String.raw`\frac{`)
    expect(result.ok).toBe(false)
    expect(result.error).toBeTruthy()
  })

  it('treats an empty formula as an error, not a crash', () => {
    const result = renderLatexToHtml('   ')
    expect(result.ok).toBe(false)
    expect(result.error).toContain('空')
  })

  it('does not trust raw html embedded in the source', () => {
    const result = renderLatexToHtml(String.raw`<img src=x onerror=alert(1)>`)
    expect(result.ok).toBe(true)
    expect(result.html).not.toContain('<img')
  })
})

describe.each(MATH_SAMPLES.map((sample) => [sample.label, sample.latex] as const))('%s', (label, latex) => {
  it('renders in the display engine', () => {
    const result = renderLatexToHtml(latex)
    expect(result.error, `${label}: ${result.error ?? ''}`).toBeNull()
    expect(result.ok).toBe(true)
  })

  it('converts to editable Office Math', () => {
    const result = latexToOmml(latex)
    expect(result.error, `${label}: ${result.error ?? ''}`).toBeNull()
    expect(result.ok).toBe(true)
    expect(result.omml).toContain('<m:oMath')
  })
})

describe('math persistence', () => {
  let temp: TempDatabase
  let repository: QuestionRepository

  beforeEach(() => {
    temp = createTempDatabase()
    repository = new QuestionRepository(temp.handle.db)
  })

  afterEach(() => {
    temp.cleanup()
  })

  it('round-trips every sample through SQLite unchanged', () => {
    for (const sample of MATH_SAMPLES) {
      const created = repository.create({
        type: 'fill_blank',
        stem: richContent({ type: 'display_math', latex: sample.latex }),
        options: [],
        answer: { kind: 'text', value: 'x' },
        explanation: null,
        tags: [],
        subjectId: null,
      })
      const loaded = repository.get(created.id)
      const block = loaded?.stem.blocks[0]
      expect(block, sample.label).toEqual({ type: 'display_math', latex: sample.latex })
      expect(renderLatexToHtml(sample.latex).ok, sample.label).toBe(true)
    }
  })
})

describe('DOCX export with the full formula matrix', () => {
  it('produces Office Math for every sample and no fallback marker', async () => {
    const settings = createDefaultExamSettings()
    const exam: Exam = {
      id: 1,
      title: '公式矩陣測試',
      templateId: null,
      settings,
      items: MATH_SAMPLES.map((sample, index) => ({
        id: index + 1,
        examId: 1,
        orderIndex: index,
        questionId: null,
        points: null,
        snapshot: {
          stem: richContent({ type: 'display_math', latex: sample.latex }),
          type: 'fill_blank',
          options: [],
          answer: { kind: 'text', value: '' },
        },
      })),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }

    const document = buildExamDocument(exam)
    const buffer = await Packer.toBuffer(document)
    const xml = readZipEntries(buffer).get('word/document.xml')?.toString('utf-8') ?? ''
    const mathCount = (xml.match(/<m:oMath/g) ?? []).length
    expect(mathCount).toBeGreaterThanOrEqual(MATH_SAMPLES.length)
    expect(xml).not.toContain('⟦')
  })
})
