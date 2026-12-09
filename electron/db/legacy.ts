import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import type { SqlDatabase } from './database'
import { nowIso, transaction } from './database'
import type { QuestionRepository } from './questions'
import { legacyQuestionContent, normalizeLatex } from '../../shared/content'
import type { QuestionAnswer, QuestionInput, QuestionOption, QuestionType } from '../../shared/question'

export interface LegacyMigrationResult {
  migrated: number
  skipped: number
  sourcePath: string
  backupPath: string
}

interface LegacyQuestionRow {
  id: number
  question: string | null
  options: string | null
  answer: string | null
  tags: string | null
  isMath: number | null
}

export function findLegacyDatabase(candidates: string[]): string | null {
  for (const candidate of candidates) {
    try {
      if (candidate && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        const header = fs.readFileSync(candidate).subarray(0, 16).toString('latin1')
        if (header.startsWith('SQLite format 3')) return candidate
      }
    } catch {
      continue
    }
  }
  return null
}

function hasQuestionTable(db: SqlDatabase, schema: string): boolean {
  const row = db
    .prepare(`SELECT name FROM ${schema}.sqlite_master WHERE type = 'table' AND name = 'Question'`)
    .get() as { name: string } | undefined
  return Boolean(row)
}

function tableColumns(db: SqlDatabase, schema: string, table: string): Set<string> {
  const rows = db.prepare(`PRAGMA ${schema}.table_info(${table})`).all() as { name: string }[]
  return new Set(rows.map((row) => row.name))
}

function parseStringArray(raw: string | null): string[] {
  if (!raw) return []
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
  } catch {
    return []
  }
}

function parseOptions(raw: string | null): string[] {
  if (!raw) return []
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.map((item) => (typeof item === 'string' ? item : String(item ?? '')))
  } catch {
    return []
  }
}

function mapLegacyQuestion(row: LegacyQuestionRow): QuestionInput {
  const isMath = Number(row.isMath ?? 0) === 1
  const stem = legacyQuestionContent(row.question ?? '', isMath)
  const rawOptions = parseOptions(row.options)
  const optionIndexToId = new Map<number, string>()
  const options: QuestionOption[] = []
  rawOptions.forEach((text, index) => {
    if (!text.trim()) return
    const id = crypto.randomUUID()
    optionIndexToId.set(index, id)
    options.push({ id, content: legacyQuestionContent(text, isMath) })
  })

  const rawAnswer = (row.answer ?? '').trim()
  let answer: QuestionAnswer = { kind: 'text', value: rawAnswer }
  let type: QuestionType = options.length > 0 ? 'multiple_choice' : 'fill_blank'

  if (rawAnswer === 'O' || rawAnswer === 'X') {
    answer = { kind: 'boolean', value: rawAnswer }
    type = 'true_false'
  } else if (options.length > 0) {
    const asIndex = Number.parseInt(rawAnswer, 10)
    const optionId = Number.isInteger(asIndex) ? optionIndexToId.get(asIndex - 1) : undefined
    if (optionId) {
      answer = { kind: 'choice', optionIds: [optionId] }
    } else {
      const letterIndex = rawAnswer.length === 1 ? rawAnswer.charCodeAt(0) - 65 : -1
      const letterOptionId = letterIndex >= 0 ? optionIndexToId.get(letterIndex) : undefined
      answer = letterOptionId ? { kind: 'choice', optionIds: [letterOptionId] } : { kind: 'text', value: rawAnswer }
    }
  }

  return {
    type,
    stem,
    options,
    answer,
    explanation: null,
    tags: parseStringArray(row.tags),
    subjectId: null,
  }
}

export function migrateLegacyDatabase(
  db: SqlDatabase,
  legacyPath: string,
  backupDir: string,
  questions: QuestionRepository,
): LegacyMigrationResult {
  fs.mkdirSync(backupDir, { recursive: true })
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const backupPath = path.join(backupDir, `legacy-questions-${stamp}.db`)
  fs.copyFileSync(legacyPath, backupPath)

  const escaped = legacyPath.replace(/'/g, "''")
  db.exec(`ATTACH DATABASE '${escaped}' AS legacy`)
  try {
    if (!hasQuestionTable(db, 'legacy')) {
      throw new Error('舊資料庫中找不到題目資料表（Question）')
    }
    const columns = tableColumns(db, 'legacy', 'Question')
    const pick = (name: string, fallback: string) => (columns.has(name) ? `"${name}"` : fallback)
    const rows = db
      .prepare(
        `SELECT ${pick('id', 'rowid')} AS id, ${pick('question', "''")} AS question, ${pick('options', 'NULL')} AS options,
                ${pick('answer', 'NULL')} AS answer, ${pick('tags', 'NULL')} AS tags, ${pick('isMath', '0')} AS isMath
         FROM legacy.Question ORDER BY id ASC`,
      )
      .all() as unknown as LegacyQuestionRow[]

    let migrated = 0
    let skipped = 0
    transaction(db, () => {
      for (const row of rows) {
        const legacyId = Number(row.id)
        if (questions.findByLegacyId(legacyId)) {
          skipped += 1
          continue
        }
        const input = mapLegacyQuestion(row)
        if (input.stem.blocks.length === 0 && input.options.length === 0) {
          skipped += 1
          continue
        }
        questions.create(input, legacyId)
        migrated += 1
      }
      db.prepare(
        'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      ).run('legacy_migrated_at', nowIso())
    })
    return { migrated, skipped, sourcePath: legacyPath, backupPath }
  } finally {
    db.exec('DETACH DATABASE legacy')
  }
}

export function normalizeLegacyLatex(raw: string): string {
  return normalizeLatex(raw)
}
