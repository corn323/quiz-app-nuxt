import type { QuestionInput } from '../../shared/question'
import { emptyContent, richContent, textContent } from '../../shared/content'

export function makeQuestionInput(overrides: Partial<QuestionInput> = {}): QuestionInput {
  return {
    type: 'multiple_choice',
    stem: textContent('下列何者為質數？'),
    options: [
      { id: 'opt-a', content: textContent('4') },
      { id: 'opt-b', content: textContent('7') },
      { id: 'opt-c', content: textContent('9') },
      { id: 'opt-d', content: textContent('15') },
    ],
    answer: { kind: 'choice', optionIds: ['opt-b'] },
    explanation: null,
    tags: ['數學', '基礎'],
    subjectId: null,
    ...overrides,
  }
}

export function makeMathQuestionInput(): QuestionInput {
  return makeQuestionInput({
    stem: richContent({ type: 'text', text: '化簡 ' }, { type: 'inline_math', latex: '\\frac{x^2-1}{x-1}' }),
    options: [],
    answer: { kind: 'text', value: 'x+1' },
    type: 'fill_blank',
    tags: ['代數'],
    explanation: emptyContent(),
  })
}
