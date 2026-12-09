import type { RichContent } from './content'

export type QuestionType = 'multiple_choice' | 'true_false' | 'fill_blank' | 'short_answer'

export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  multiple_choice: '選擇題',
  true_false: '是非題',
  fill_blank: '填空題',
  short_answer: '簡答題',
}

export const QUESTION_TYPES = Object.keys(QUESTION_TYPE_LABELS) as QuestionType[]

export type QuestionAnswer =
  | { kind: 'choice'; optionIds: string[] }
  | { kind: 'boolean'; value: 'O' | 'X' }
  | { kind: 'text'; value: string }

export interface QuestionOption {
  id: string
  content: RichContent
}

export interface Question {
  id: number
  legacyId: number | null
  type: QuestionType
  stem: RichContent
  options: QuestionOption[]
  answer: QuestionAnswer
  explanation: RichContent | null
  tags: string[]
  subjectId: number | null
  createdAt: string
  updatedAt: string
}

export interface QuestionInput {
  type: QuestionType
  stem: RichContent
  options: QuestionOption[]
  answer: QuestionAnswer
  explanation: RichContent | null
  tags: string[]
  subjectId: number | null
}

export interface QuestionListFilter {
  search?: string
  type?: QuestionType | null
  tag?: string | null
  subjectId?: number | null
  offset?: number
  limit?: number
  sort?: 'newest' | 'oldest'
}

export interface QuestionListResult {
  items: Question[]
  total: number
  offset: number
  limit: number
}

export interface QuestionStats {
  total: number
  byType: Record<QuestionType, number>
  tagCount: number
  subjectCount: number
  recentQuestions: Question[]
}

export function answerToPlainText(answer: QuestionAnswer): string {
  switch (answer.kind) {
    case 'choice':
      return answer.optionIds.join(', ')
    case 'boolean':
      return answer.value
    case 'text':
      return answer.value
  }
}

export function answerSummaryText(answer: QuestionAnswer, optionIds: string[]): string {
  switch (answer.kind) {
    case 'choice':
      return answer.optionIds
        .map((id) => {
          const index = optionIds.indexOf(id)
          return index >= 0 ? String.fromCharCode(65 + index) : '?'
        })
        .join(', ')
    case 'boolean':
      return answer.value === 'O' ? '○（是）' : '×（非）'
    case 'text':
      return answer.value
  }
}
