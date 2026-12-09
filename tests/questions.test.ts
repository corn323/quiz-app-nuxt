import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { QuestionRepository } from '../electron/db/questions'
import { createTempDatabase } from './helpers/database'
import type { TempDatabase } from './helpers/database'
import { makeMathQuestionInput, makeQuestionInput } from './helpers/questions'

let temp: TempDatabase
let repository: QuestionRepository

beforeEach(() => {
  temp = createTempDatabase()
  repository = new QuestionRepository(temp.handle.db)
})

afterEach(() => {
  temp.cleanup()
})

describe('QuestionRepository', () => {
  it('creates and reads a question with tags', () => {
    const created = repository.create(makeQuestionInput())
    expect(created.id).toBeGreaterThan(0)
    expect(created.type).toBe('multiple_choice')
    expect(created.tags).toEqual(['基礎', '數學'])
    expect(created.options).toHaveLength(4)
    expect(created.answer).toEqual({ kind: 'choice', optionIds: ['opt-b'] })

    const loaded = repository.get(created.id)
    expect(loaded).not.toBeNull()
    expect(loaded?.stem.blocks).toEqual([{ type: 'text', text: '下列何者為質數？' }])
  })

  it('lists with search, type and tag filters', () => {
    repository.create(makeQuestionInput({ tags: ['代數'] }))
    repository.create(makeQuestionInput({ tags: ['幾何'], stem: { version: 1, blocks: [{ type: 'text', text: '三角形內角和' }] } }))
    repository.create(makeMathQuestionInput())

    expect(repository.list({}).total).toBe(3)
    expect(repository.list({ search: '質數' }).total).toBe(1)
    expect(repository.list({ search: '三角形' }).total).toBe(1)
    expect(repository.list({ search: 'frac' }).total).toBe(1)
    expect(repository.list({ tag: '幾何' }).total).toBe(1)
    expect(repository.list({ type: 'fill_blank' }).total).toBe(1)
    expect(repository.list({ search: '不存在的關鍵字' }).total).toBe(0)
  })

  it('paginates results', () => {
    for (let i = 0; i < 7; i += 1) repository.create(makeQuestionInput())
    const page = repository.list({ offset: 2, limit: 3 })
    expect(page.total).toBe(7)
    expect(page.items).toHaveLength(3)
    expect(page.offset).toBe(2)
  })

  it('updates a question and replaces its tags', () => {
    const created = repository.create(makeQuestionInput())
    const updated = repository.update(created.id, makeQuestionInput({ tags: ['新標籤'], answer: { kind: 'choice', optionIds: ['opt-a'] } }))
    expect(updated.tags).toEqual(['新標籤'])
    expect(updated.answer).toEqual({ kind: 'choice', optionIds: ['opt-a'] })
  })

  it('deletes questions', () => {
    const first = repository.create(makeQuestionInput())
    const second = repository.create(makeQuestionInput())
    expect(repository.delete([first.id, second.id])).toBe(2)
    expect(repository.list({}).total).toBe(0)
  })

  it('computes stats', () => {
    repository.create(makeQuestionInput())
    repository.create(makeQuestionInput({ type: 'true_false', answer: { kind: 'boolean', value: 'O' } }))
    repository.create(makeMathQuestionInput())
    const stats = repository.stats()
    expect(stats.total).toBe(3)
    expect(stats.byType.multiple_choice).toBe(1)
    expect(stats.byType.true_false).toBe(1)
    expect(stats.byType.fill_blank).toBe(1)
    expect(stats.tagCount).toBeGreaterThanOrEqual(3)
    expect(stats.recentQuestions).toHaveLength(3)
  })

  it('exports all questions', () => {
    repository.create(makeQuestionInput())
    repository.create(makeMathQuestionInput())
    expect(repository.all()).toHaveLength(2)
  })
})
