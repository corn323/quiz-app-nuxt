import { richContentSchema, questionAnswerSchema, questionOptionSchema } from '../../shared/schemas'
import { contentSearchText, emptyContent } from '../../shared/content'
import type { RichContent } from '../../shared/content'
import type { Question, QuestionInput, QuestionListFilter, QuestionListResult, QuestionStats } from '../../shared/question'
import { QUESTION_TYPES } from '../../shared/question'
import type { SqlDatabase } from './database'
import { nowIso, toNullableNumber, toNumber, toStringOrEmpty, transaction } from './database'
import { normalizeSearchText, parseJson, toJson } from './json'

interface QuestionDbRow {
  id: number
  legacy_id: number | null
  type: string
  stem: string
  options: string
  answer: string
  explanation: string | null
  subject_id: number | null
  created_at: string
  updated_at: string
}

function rowTags(db: SqlDatabase, questionId: number): string[] {
  const rows = db
    .prepare(
      `SELECT t.name AS name FROM question_tags qt JOIN tags t ON t.id = qt.tag_id WHERE qt.question_id = ? ORDER BY t.name`,
    )
    .all(questionId) as { name: string }[]
  return rows.map((row) => row.name)
}

function rowToQuestion(db: SqlDatabase, row: QuestionDbRow): Question {
  const answer = parseJson(row.answer, questionAnswerSchema, { kind: 'text', value: '' })
  return {
    id: toNumber(row.id),
    legacyId: toNullableNumber(row.legacy_id),
    type: (QUESTION_TYPES as string[]).includes(row.type) ? (row.type as Question['type']) : 'short_answer',
    stem: parseJson(row.stem, richContentSchema, emptyContent()),
    options: parseJson(row.options, questionOptionSchema.array(), []),
    answer,
    explanation: row.explanation
      ? parseJson(row.explanation, richContentSchema, emptyContent())
      : null,
    tags: rowTags(db, toNumber(row.id)),
    subjectId: toNullableNumber(row.subject_id),
    createdAt: toStringOrEmpty(row.created_at),
    updatedAt: toStringOrEmpty(row.updated_at),
  }
}

function buildSearchText(input: QuestionInput): string {
  const parts: string[] = [contentSearchText(input.stem)]
  for (const option of input.options) parts.push(contentSearchText(option.content))
  if (input.answer.kind === 'text') parts.push(input.answer.value)
  parts.push(...input.tags)
  return normalizeSearchText(parts.join(' '))
}

export class QuestionRepository {
  constructor(private readonly db: SqlDatabase) {}

  private ensureTags(tagNames: string[]): number[] {
    const ids: number[] = []
    const insert = this.db.prepare('INSERT INTO tags (name, created_at) VALUES (?, ?) ON CONFLICT(name) DO NOTHING')
    const select = this.db.prepare('SELECT id FROM tags WHERE name = ?')
    for (const rawName of tagNames) {
      const name = rawName.trim()
      if (!name) continue
      insert.run(name, nowIso())
      const row = select.get(name) as { id: number } | undefined
      if (row) ids.push(toNumber(row.id))
    }
    return [...new Set(ids)]
  }

  private setQuestionTags(questionId: number, tagIds: number[]): void {
    this.db.prepare('DELETE FROM question_tags WHERE question_id = ?').run(questionId)
    const insert = this.db.prepare('INSERT OR IGNORE INTO question_tags (question_id, tag_id) VALUES (?, ?)')
    for (const tagId of tagIds) insert.run(questionId, tagId)
  }

  list(filter: QuestionListFilter): QuestionListResult {
    const offset = filter.offset ?? 0
    const limit = filter.limit ?? 50
    const conditions: string[] = []
    const params: (string | number)[] = []

    if (filter.search?.trim()) {
      conditions.push('q.search_text LIKE ?')
      params.push(`%${normalizeSearchText(filter.search)}%`)
    }
    if (filter.type) {
      conditions.push('q.type = ?')
      params.push(filter.type)
    }
    if (filter.subjectId) {
      conditions.push('q.subject_id = ?')
      params.push(filter.subjectId)
    }
    if (filter.tag) {
      conditions.push('EXISTS (SELECT 1 FROM question_tags qt JOIN tags t ON t.id = qt.tag_id WHERE qt.question_id = q.id AND t.name = ?)')
      params.push(filter.tag)
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''
    const order = filter.sort === 'oldest' ? 'ASC' : 'DESC'
    const totalRow = this.db.prepare(`SELECT COUNT(*) AS total FROM questions q ${where}`).get(...params) as { total: number } | undefined
    const rows = this.db
      .prepare(`SELECT q.* FROM questions q ${where} ORDER BY q.created_at ${order}, q.id ${order} LIMIT ? OFFSET ?`)
      .all(...params, limit, offset) as unknown as QuestionDbRow[]

    return {
      items: rows.map((row) => rowToQuestion(this.db, row)),
      total: toNumber(totalRow?.total),
      offset,
      limit,
    }
  }

  get(id: number): Question | null {
    const row = this.db.prepare('SELECT * FROM questions WHERE id = ?').get(id) as QuestionDbRow | undefined
    return row ? rowToQuestion(this.db, row) : null
  }

  create(input: QuestionInput, legacyId: number | null = null): Question {
    return transaction(this.db, () => {
      const stamp = nowIso()
      const result = this.db
        .prepare(
          `INSERT INTO questions (legacy_id, type, stem, options, answer, explanation, subject_id, search_text, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          legacyId,
          input.type,
          toJson(input.stem),
          toJson(input.options),
          toJson(input.answer),
          input.explanation ? toJson(input.explanation) : null,
          input.subjectId,
          buildSearchText(input),
          stamp,
          stamp,
        )
      const id = toNumber(result.lastInsertRowid)
      this.setQuestionTags(id, this.ensureTags(input.tags))
      const created = this.get(id)
      if (!created) throw new Error('題目建立後無法讀取')
      return created
    })
  }

  update(id: number, input: QuestionInput): Question {
    return transaction(this.db, () => {
      const result = this.db
        .prepare(
          `UPDATE questions SET type = ?, stem = ?, options = ?, answer = ?, explanation = ?, subject_id = ?, search_text = ?, updated_at = ?
           WHERE id = ?`,
        )
        .run(
          input.type,
          toJson(input.stem),
          toJson(input.options),
          toJson(input.answer),
          input.explanation ? toJson(input.explanation) : null,
          input.subjectId,
          buildSearchText(input),
          nowIso(),
          id,
        )
      if (toNumber(result.changes) === 0) throw new Error('找不到要更新的題目')
      this.setQuestionTags(id, this.ensureTags(input.tags))
      const updated = this.get(id)
      if (!updated) throw new Error('題目更新後無法讀取')
      return updated
    })
  }

  delete(ids: number[]): number {
    return transaction(this.db, () => {
      const stmt = this.db.prepare('DELETE FROM questions WHERE id = ?')
      let deleted = 0
      for (const id of ids) deleted += toNumber(stmt.run(id).changes)
      return deleted
    })
  }

  all(): Question[] {
    const rows = this.db.prepare('SELECT * FROM questions ORDER BY id ASC').all() as unknown as QuestionDbRow[]
    return rows.map((row) => rowToQuestion(this.db, row))
  }

  stats(): QuestionStats {
    const byType = Object.fromEntries(QUESTION_TYPES.map((type) => [type, 0])) as QuestionStats['byType']
    const typeRows = this.db.prepare('SELECT type, COUNT(*) AS total FROM questions GROUP BY type').all() as {
      type: string
      total: number
    }[]
    for (const row of typeRows) {
      if ((QUESTION_TYPES as string[]).includes(row.type)) {
        byType[row.type as keyof QuestionStats['byType']] = toNumber(row.total)
      }
    }
    const total = toNumber((this.db.prepare('SELECT COUNT(*) AS total FROM questions').get() as { total: number } | undefined)?.total)
    const tagCount = toNumber((this.db.prepare('SELECT COUNT(*) AS total FROM tags').get() as { total: number } | undefined)?.total)
    const subjectCount = toNumber((this.db.prepare('SELECT COUNT(*) AS total FROM subjects').get() as { total: number } | undefined)?.total)
    const recent = this.db
      .prepare('SELECT * FROM questions ORDER BY created_at DESC, id DESC LIMIT 5')
      .all() as unknown as QuestionDbRow[]
    return {
      total,
      byType,
      tagCount,
      subjectCount,
      recentQuestions: recent.map((row) => rowToQuestion(this.db, row)),
    }
  }

  findByLegacyId(legacyId: number): Question | null {
    const row = this.db.prepare('SELECT * FROM questions WHERE legacy_id = ?').get(legacyId) as QuestionDbRow | undefined
    return row ? rowToQuestion(this.db, row) : null
  }
}

export type { QuestionDbRow }
export { rowToQuestion, buildSearchText }
export type { RichContent }
