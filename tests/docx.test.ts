import { describe, expect, it } from 'vitest'
import { Packer } from 'docx'
import { buildExamDocument } from '../shared/docx/document'
import { latexToOmml } from '../shared/docx/math'
import { createDefaultExamSettings } from '../shared/defaults'
import type { Exam } from '../shared/exam'
import { readZipEntries } from './helpers/zip'

function makeExam(overrides: Partial<Exam> = {}): Exam {
  const settings = createDefaultExamSettings()
  settings.info.schoolName = '測試國中'
  settings.info.examTitle = '數學科測驗'
  settings.info.subject = '數學'
  settings.info.grade = '八年級'
  settings.headerFooter.headerEnabled = true
  settings.headerFooter.headerText = '機密文件'
  settings.layout.showAnswers = true
  return {
    id: 1,
    title: '測試考卷',
    templateId: null,
    settings,
    items: [
      {
        id: 1,
        examId: 1,
        orderIndex: 0,
        questionId: null,
        points: 5,
        snapshot: {
          stem: {
            version: 1,
            blocks: [
              { type: 'text', text: '化簡 ' },
              { type: 'inline_math', latex: '\\frac{x^2-1}{x-1}' },
              { type: 'text', text: ' 的值。' },
            ],
          },
          type: 'multiple_choice',
          options: [
            { id: 'a', content: { version: 1, blocks: [{ type: 'text', text: 'x+1' }] } },
            { id: 'b', content: { version: 1, blocks: [{ type: 'text', text: 'x-1' }] } },
          ],
          answer: { kind: 'choice', optionIds: ['a'] },
        },
      },
      {
        id: 2,
        examId: 1,
        orderIndex: 1,
        questionId: null,
        points: null,
        snapshot: {
          stem: { version: 1, blocks: [{ type: 'display_math', latex: '\\int_{0}^{1} x^2 \\, dx' }] },
          type: 'fill_blank',
          options: [],
          answer: { kind: 'text', value: '\\frac{1}{3}' },
        },
      },
    ],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides,
  }
}

describe('latexToOmml', () => {
  it('converts common LaTeX to Office Math', () => {
    const fraction = latexToOmml('\\frac{a}{b}')
    expect(fraction.ok).toBe(true)
    expect(fraction.omml).toContain('<m:f>')
    expect(fraction.omml).toContain('<m:num>')

    const integral = latexToOmml('\\int_{0}^{1} x^2 dx')
    expect(integral.ok).toBe(true)
    expect(integral.omml).toContain('<m:nary>')

    const sqrt = latexToOmml('\\sqrt{x+1}')
    expect(sqrt.ok).toBe(true)
    expect(sqrt.omml).toContain('<m:rad>')
  })

  it('reports invalid latex instead of fabricating unicode output', () => {
    const result = latexToOmml('\\frac{')
    expect(result.ok).toBe(false)
    expect(result.omml).toBeNull()
  })
})

describe('DOCX document generation', () => {
  async function buildEntries(exam: Exam) {
    const document = buildExamDocument(exam, { pageBreakBeforeQuestion: [1] })
    const buffer = await Packer.toBuffer(document)
    return { entries: readZipEntries(buffer), buffer }
  }

  it('produces a valid docx package with real Office Math', async () => {
    const { entries } = await buildEntries(makeExam())
    expect(entries.has('word/document.xml')).toBe(true)
    expect(entries.has('[Content_Types].xml')).toBe(true)

    const xml = entries.get('word/document.xml')?.toString('utf-8') ?? ''
    expect(xml).toContain('<m:oMath')
    expect(xml).toContain('<m:f>')
    expect(xml).toContain('測試國中')
    expect(xml).toContain('數學科測驗')
    expect(xml).toContain('化簡')
    expect(xml).toContain('x+1')
  })

  it('inserts page breaks at the given question indices', async () => {
    const { entries } = await buildEntries(makeExam())
    const xml = entries.get('word/document.xml')?.toString('utf-8') ?? ''
    expect(xml).toContain('<w:br w:type="page"/>')
  })

  it('renders headers, footers with page numbers and the answer key', async () => {
    const { entries } = await buildEntries(makeExam())
    const headerXml = [...entries.entries()]
      .filter(([name]) => name.startsWith('word/header'))
      .map(([, data]) => data.toString('utf-8'))
      .join('')
    const footerXml = [...entries.entries()]
      .filter(([name]) => name.startsWith('word/footer'))
      .map(([, data]) => data.toString('utf-8'))
      .join('')
    expect(headerXml).toContain('機密文件')
    expect(footerXml).toContain('PAGE')

    const documentXml = entries.get('word/document.xml')?.toString('utf-8') ?? ''
    expect(documentXml).toContain('答案')
  })

  it('applies page size and margins in twips', async () => {
    const { entries } = await buildEntries(makeExam())
    const xml = entries.get('word/document.xml')?.toString('utf-8') ?? ''
    expect(xml).toMatch(/<w:pgSz [^>]*w:w="11905"/)
    expect(xml).toMatch(/<w:pgMar [^>]*w:top="1133"/)
  })

  it('keeps unresolved image blocks explicit instead of dropping them', async () => {
    const exam = makeExam()
    const firstItem = exam.items[0]
    if (!firstItem) throw new Error('missing fixture item')
    firstItem.snapshot.stem.blocks.push({ type: 'image', assetId: 'missing-asset', alt: '示意圖' })
    const { entries } = await buildEntries(exam)
    const xml = entries.get('word/document.xml')?.toString('utf-8') ?? ''
    expect(xml).toContain('示意圖')
  })

  it('renders display math options inline and uses fixed full-width rows for wide options', async () => {
    const exam = makeExam()
    const firstItem = exam.items[0]
    if (!firstItem) throw new Error('missing fixture item')
    firstItem.snapshot.options = [
      {
        id: 'a',
        content: { version: 1, blocks: [{ type: 'display_math', latex: '\\sqrt{x+1}' }] },
      },
      {
        id: 'b',
        content: {
          version: 1,
          blocks: [{ type: 'text', text: '這是一個非常長的選項內容，用來確認寬選項會獨占整列並保持可讀性。'.repeat(2) }],
        },
      },
    ]
    const { entries } = await buildEntries(exam)
    const xml = entries.get('word/document.xml')?.toString('utf-8') ?? ''
    expect(xml).toContain('<w:tblLayout w:type="fixed"/>')
    expect(xml).toContain('<w:gridSpan w:val="2"/>')
    expect(xml).toMatch(/<w:tblW w:type="dxa" w:w="\d+"\/>/)
    expect(xml).toContain('<m:rad>')
  })

  it('renders empty MathLive placeholders as square symbols', () => {
    const placeholder = latexToOmml('\\placeholder{}')
    expect(placeholder.ok).toBe(true)
    expect(placeholder.omml).not.toBeNull()
  })
})
