import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { ExamRepository, TemplateRepository } from '../electron/db/exams'
import { createDefaultExamSettings } from '../shared/defaults'
import type { ExamInput } from '../shared/exam'
import { createTempDatabase } from './helpers/database'
import type { TempDatabase } from './helpers/database'

function makeExamInput(title = '第一次段考'): ExamInput {
  return {
    title,
    templateId: null,
    settings: createDefaultExamSettings(),
    items: [
      {
        questionId: null,
        points: 5,
        snapshot: {
          stem: { version: 1, blocks: [{ type: 'text', text: '第一題' }] },
          type: 'multiple_choice',
          options: [
            { id: 'a', content: { version: 1, blocks: [{ type: 'text', text: '1' }] } },
            { id: 'b', content: { version: 1, blocks: [{ type: 'text', text: '2' }] } },
          ],
          answer: { kind: 'choice', optionIds: ['a'] },
        },
      },
      {
        questionId: null,
        points: null,
        snapshot: {
          stem: { version: 1, blocks: [{ type: 'display_math', latex: '\\frac{1}{2}' }] },
          type: 'fill_blank',
          options: [],
          answer: { kind: 'text', value: '0.5' },
        },
      },
    ],
  }
}

let temp: TempDatabase

beforeEach(() => {
  temp = createTempDatabase()
})

afterEach(() => {
  temp.cleanup()
})

describe('ExamRepository', () => {
  it('creates an exam with ordered items and reads it back', () => {
    const repository = new ExamRepository(temp.handle.db)
    const created = repository.create(makeExamInput())
    expect(created.id).toBeGreaterThan(0)
    expect(created.items).toHaveLength(2)
    expect(created.items[0]?.orderIndex).toBe(0)
    expect(created.items[1]?.orderIndex).toBe(1)
    expect(created.items[1]?.snapshot.stem.blocks[0]).toEqual({ type: 'display_math', latex: '\\frac{1}{2}' })

    const listed = repository.list()
    expect(listed).toHaveLength(1)
    expect(listed[0]?.itemCount).toBe(2)
  })

  it('updates an exam and replaces its items', () => {
    const repository = new ExamRepository(temp.handle.db)
    const created = repository.create(makeExamInput())
    const input = makeExamInput('修改後')
    input.items = input.items.slice(0, 1)
    const updated = repository.update(created.id, input)
    expect(updated.title).toBe('修改後')
    expect(updated.items).toHaveLength(1)
  })

  it('duplicates and deletes exams', () => {
    const repository = new ExamRepository(temp.handle.db)
    const created = repository.create(makeExamInput())
    const copy = repository.duplicate(created.id)
    expect(copy.title).toContain('複本')
    expect(copy.items).toHaveLength(2)
    repository.delete(created.id)
    expect(repository.list()).toHaveLength(1)
    repository.delete(copy.id)
    expect(repository.list()).toHaveLength(0)
  })
})

describe('TemplateRepository', () => {
  it('creates templates and enforces a single default', () => {
    const repository = new TemplateRepository(temp.handle.db)
    const first = repository.create({ name: 'A', settings: createDefaultExamSettings(), isDefault: true })
    const second = repository.create({ name: 'B', settings: createDefaultExamSettings(), isDefault: true })
    expect(repository.list().filter((template) => template.isDefault)).toHaveLength(1)
    expect(repository.defaultTemplate()?.id).toBe(second.id)
    repository.setDefault(first.id)
    expect(repository.defaultTemplate()?.id).toBe(first.id)
  })

  it('duplicates and deletes templates', () => {
    const repository = new TemplateRepository(temp.handle.db)
    const created = repository.create({ name: '標準', settings: createDefaultExamSettings(), isDefault: false })
    const copy = repository.duplicate(created.id)
    expect(copy.name).toBe('標準（複本）')
    repository.delete(created.id)
    expect(repository.list()).toHaveLength(1)
  })
})
