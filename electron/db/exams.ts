import { examSettingsSchema, examItemSnapshotSchema } from '../../shared/schemas'
import { createDefaultExamSettings } from '../../shared/defaults'
import type { Exam, ExamInput, ExamItem, ExamSettings, ExamSummary, ExamTemplate, ExamTemplateInput } from '../../shared/exam'
import type { SqlDatabase } from './database'
import { nowIso, toNullableNumber, toNumber, toStringOrEmpty, transaction } from './database'
import { parseJson, toJson } from './json'

interface ExamRow {
  id: number
  title: string
  template_id: number | null
  settings: string
  created_at: string
  updated_at: string
}

interface ExamItemRow {
  id: number
  exam_id: number
  order_index: number
  question_id: number | null
  points: number | null
  snapshot: string
}

interface TemplateRow {
  id: number
  name: string
  settings: string
  is_default: number
  created_at: string
  updated_at: string
}

function rowToTemplate(row: TemplateRow): ExamTemplate {
  return {
    id: toNumber(row.id),
    name: toStringOrEmpty(row.name),
    settings: parseJson(row.settings, examSettingsSchema, createDefaultExamSettings()),
    isDefault: toNumber(row.is_default) === 1,
    createdAt: toStringOrEmpty(row.created_at),
    updatedAt: toStringOrEmpty(row.updated_at),
  }
}

export class ExamRepository {
  constructor(private readonly db: SqlDatabase) {}

  list(): ExamSummary[] {
    const rows = this.db
      .prepare(
        `SELECT e.id, e.title, e.template_id, e.created_at, e.updated_at,
                (SELECT COUNT(*) FROM exam_items i WHERE i.exam_id = e.id) AS item_count
         FROM exams e ORDER BY e.updated_at DESC`,
      )
      .all() as { id: number; title: string; template_id: number | null; created_at: string; updated_at: string; item_count: number }[]
    return rows.map((row) => ({
      id: toNumber(row.id),
      title: toStringOrEmpty(row.title),
      templateId: toNullableNumber(row.template_id),
      itemCount: toNumber(row.item_count),
      createdAt: toStringOrEmpty(row.created_at),
      updatedAt: toStringOrEmpty(row.updated_at),
    }))
  }

  get(id: number): Exam | null {
    const row = this.db.prepare('SELECT * FROM exams WHERE id = ?').get(id) as ExamRow | undefined
    if (!row) return null
    const itemRows = this.db
      .prepare('SELECT * FROM exam_items WHERE exam_id = ? ORDER BY order_index ASC, id ASC')
      .all(id) as unknown as ExamItemRow[]
    const items: ExamItem[] = itemRows.map((item) => ({
      id: toNumber(item.id),
      examId: toNumber(item.exam_id),
      orderIndex: toNumber(item.order_index),
      questionId: toNullableNumber(item.question_id),
      points: toNullableNumber(item.points),
      snapshot: parseJson(item.snapshot, examItemSnapshotSchema, {
        stem: { version: 1, blocks: [] },
        type: 'short_answer',
        options: [],
        answer: { kind: 'text', value: '' },
      }),
    }))
    return {
      id: toNumber(row.id),
      title: toStringOrEmpty(row.title),
      templateId: toNullableNumber(row.template_id),
      settings: parseJson(row.settings, examSettingsSchema, createDefaultExamSettings()),
      items,
      createdAt: toStringOrEmpty(row.created_at),
      updatedAt: toStringOrEmpty(row.updated_at),
    }
  }

  create(input: ExamInput): Exam {
    return transaction(this.db, () => {
      const stamp = nowIso()
      const result = this.db
        .prepare('INSERT INTO exams (title, template_id, settings, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
        .run(input.title, input.templateId, toJson(input.settings), stamp, stamp)
      const id = toNumber(result.lastInsertRowid)
      this.insertItems(id, input)
      const created = this.get(id)
      if (!created) throw new Error('考卷建立後無法讀取')
      return created
    })
  }

  update(id: number, input: ExamInput): Exam {
    return transaction(this.db, () => {
      const result = this.db
        .prepare('UPDATE exams SET title = ?, template_id = ?, settings = ?, updated_at = ? WHERE id = ?')
        .run(input.title, input.templateId, toJson(input.settings), nowIso(), id)
      if (toNumber(result.changes) === 0) throw new Error('找不到要更新的考卷')
      this.db.prepare('DELETE FROM exam_items WHERE exam_id = ?').run(id)
      this.insertItems(id, input)
      const updated = this.get(id)
      if (!updated) throw new Error('考卷更新後無法讀取')
      return updated
    })
  }

  private insertItems(examId: number, input: ExamInput): void {
    const stmt = this.db.prepare(
      'INSERT INTO exam_items (exam_id, order_index, question_id, points, snapshot) VALUES (?, ?, ?, ?, ?)',
    )
    input.items.forEach((item, index) => {
      stmt.run(examId, index, item.questionId, item.points, toJson(item.snapshot))
    })
  }

  delete(id: number): void {
    this.db.prepare('DELETE FROM exams WHERE id = ?').run(id)
  }

  duplicate(id: number): Exam {
    const source = this.get(id)
    if (!source) throw new Error('找不到要複製的考卷')
    return this.create({
      title: `${source.title}（複本）`,
      templateId: source.templateId,
      settings: source.settings,
      items: source.items.map((item) => ({
        questionId: item.questionId,
        points: item.points,
        snapshot: item.snapshot,
      })),
    })
  }
}

export class TemplateRepository {
  constructor(private readonly db: SqlDatabase) {}

  list(): ExamTemplate[] {
    const rows = this.db.prepare('SELECT * FROM exam_templates ORDER BY is_default DESC, name ASC').all() as unknown as TemplateRow[]
    return rows.map(rowToTemplate)
  }

  get(id: number): ExamTemplate | null {
    const row = this.db.prepare('SELECT * FROM exam_templates WHERE id = ?').get(id) as TemplateRow | undefined
    return row ? rowToTemplate(row) : null
  }

  create(input: ExamTemplateInput): ExamTemplate {
    return transaction(this.db, () => {
      const stamp = nowIso()
      if (input.isDefault) this.db.prepare('UPDATE exam_templates SET is_default = 0').run()
      const result = this.db
        .prepare('INSERT INTO exam_templates (name, settings, is_default, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
        .run(input.name, toJson(input.settings), input.isDefault ? 1 : 0, stamp, stamp)
      const created = this.get(toNumber(result.lastInsertRowid))
      if (!created) throw new Error('範本建立後無法讀取')
      return created
    })
  }

  update(id: number, input: ExamTemplateInput): ExamTemplate {
    return transaction(this.db, () => {
      if (input.isDefault) this.db.prepare('UPDATE exam_templates SET is_default = 0').run()
      this.db
        .prepare('UPDATE exam_templates SET name = ?, settings = ?, is_default = ?, updated_at = ? WHERE id = ?')
        .run(input.name, toJson(input.settings), input.isDefault ? 1 : 0, nowIso(), id)
      const updated = this.get(id)
      if (!updated) throw new Error('範本更新後無法讀取')
      return updated
    })
  }

  duplicate(id: number): ExamTemplate {
    const source = this.get(id)
    if (!source) throw new Error('找不到要複製的範本')
    return this.create({ name: `${source.name}（複本）`, settings: source.settings, isDefault: false })
  }

  delete(id: number): void {
    this.db.prepare('DELETE FROM exam_templates WHERE id = ?').run(id)
  }

  setDefault(id: number): void {
    transaction(this.db, () => {
      this.db.prepare('UPDATE exam_templates SET is_default = 0').run()
      this.db.prepare('UPDATE exam_templates SET is_default = 1, updated_at = ? WHERE id = ?').run(nowIso(), id)
    })
  }

  defaultTemplate(): ExamTemplate | null {
    const row = this.db.prepare('SELECT * FROM exam_templates WHERE is_default = 1 LIMIT 1').get() as TemplateRow | undefined
    return row ? rowToTemplate(row) : null
  }
}

export function defaultExamSettingsForTemplate(template: ExamTemplate | null): ExamSettings {
  return template ? template.settings : createDefaultExamSettings()
}
