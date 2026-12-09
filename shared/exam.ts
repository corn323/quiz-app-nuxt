import type { QuestionAnswer, QuestionOption, QuestionType } from './question'
import type { RichContent } from './content'

export type PaperSize = 'A4' | 'A5' | 'Letter'
export type PaperOrientation = 'portrait' | 'landscape'

export const PAPER_DIMENSIONS_MM: Record<PaperSize, { width: number; height: number }> = {
  A4: { width: 210, height: 297 },
  A5: { width: 148, height: 210 },
  Letter: { width: 215.9, height: 279.4 },
}

export interface PageSettings {
  size: PaperSize
  orientation: PaperOrientation
  marginTop: number
  marginRight: number
  marginBottom: number
  marginLeft: number
}

export interface HeaderFooterSettings {
  headerEnabled: boolean
  headerText: string
  footerEnabled: boolean
  footerText: string
  showPageNumber: boolean
}

export interface TypographySettings {
  fontFamily: string
  titleSize: number
  bodySize: number
  optionSize: number
  lineSpacing: number
  paragraphSpacing: number
  questionSpacing: number
}

export type OptionLabelStyle = 'alpha' | 'numeric'
export type QuestionNumberStyle = 'arabic-dot' | 'arabic-paren' | 'chinese-dot'

export interface LayoutSettings {
  questionNumberStyle: QuestionNumberStyle
  optionLabelStyle: OptionLabelStyle
  optionsPerRow: number
  showPoints: boolean
  showAnswers: boolean
  indentOptions: boolean
  sectionHeading: string
}

export interface ExamInfoSettings {
  schoolName: string
  subject: string
  grade: string
  className: string
  examTitle: string
  examDate: string
  instructions: string
  showStudentName: boolean
  showSeatNumber: boolean
}

export interface ExamSettings {
  version: 1
  page: PageSettings
  headerFooter: HeaderFooterSettings
  typography: TypographySettings
  layout: LayoutSettings
  info: ExamInfoSettings
}

export interface ExamItemSnapshot {
  stem: RichContent
  type: QuestionType
  options: QuestionOption[]
  answer: QuestionAnswer
}

export interface ExamItem {
  id: number
  examId: number
  orderIndex: number
  questionId: number | null
  points: number | null
  snapshot: ExamItemSnapshot
}

export interface ExamSummary {
  id: number
  title: string
  templateId: number | null
  itemCount: number
  createdAt: string
  updatedAt: string
}

export interface Exam {
  id: number
  title: string
  templateId: number | null
  settings: ExamSettings
  items: ExamItem[]
  createdAt: string
  updatedAt: string
}

export interface ExamInput {
  title: string
  templateId: number | null
  settings: ExamSettings
  items: ExamItemInput[]
}

export interface ExamItemInput {
  questionId: number | null
  points: number | null
  snapshot: ExamItemSnapshot
}

export interface ExamTemplate {
  id: number
  name: string
  settings: ExamSettings
  isDefault: boolean
  createdAt: string
  updatedAt: string
}

export interface ExamTemplateInput {
  name: string
  settings: ExamSettings
  isDefault: boolean
}

export const FONT_OPTIONS = [
  '標楷體',
  '新細明體',
  '微軟正黑體',
  'Noto Sans TC',
  '思源宋體',
  'Times New Roman',
  'Cambria Math',
] as const

export interface ContentLine {
  blocks: RichContent['blocks']
}

export type PaperBlock =
  | { kind: 'title'; id: string }
  | { kind: 'instructions'; id: string }
  | { kind: 'section-heading'; id: string }
  | { kind: 'question'; id: string; index: number }
  | { kind: 'answers'; id: string }

export function buildPaperBlocks(exam: Exam): PaperBlock[] {
  const blocks: PaperBlock[] = [
    { kind: 'title', id: 'title' },
    { kind: 'instructions', id: 'instructions' },
  ]
  if (exam.settings.layout.sectionHeading) blocks.push({ kind: 'section-heading', id: 'section-heading' })
  exam.items.forEach((_, index) => {
    blocks.push({ kind: 'question', id: `question-${index}`, index })
  })
  if (exam.settings.layout.showAnswers) blocks.push({ kind: 'answers', id: 'answers' })
  return blocks
}

export function chineseNumeral(value: number): string {
  const digits = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九']
  if (value <= 10) return value === 10 ? '十' : (digits[value] ?? String(value))
  if (value < 20) return `十${digits[value - 10] ?? ''}`
  if (value < 100) {
    const tens = Math.floor(value / 10)
    const rest = value % 10
    return `${digits[tens] ?? ''}十${rest ? digits[rest] : ''}`
  }
  return String(value)
}

export function questionNumberLabel(index: number, settings: ExamSettings): string {
  const n = index + 1
  switch (settings.layout.questionNumberStyle) {
    case 'arabic-paren':
      return `(${n})`
    case 'chinese-dot':
      return `${chineseNumeral(n)}、`
    default:
      return `${n}.`
  }
}

export function optionLabel(index: number, settings: ExamSettings): string {
  return settings.layout.optionLabelStyle === 'numeric' ? `${index + 1}.` : `${String.fromCharCode(65 + index)}.`
}
