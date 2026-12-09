import { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'
import path from 'node:path'
import { MIGRATIONS, SCHEMA_VERSION } from './migrations'

export type SqlDatabase = DatabaseSync

export interface DatabaseHandle {
  db: SqlDatabase
  filePath: string
}

export function openDatabase(filePath: string): DatabaseHandle {
  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  const db = new DatabaseSync(filePath)
  db.exec('PRAGMA journal_mode = WAL')
  db.exec('PRAGMA foreign_keys = ON')
  runMigrations(db, filePath)
  return { db, filePath }
}

export function closeDatabase(handle: DatabaseHandle): void {
  handle.db.close()
}

function currentVersion(db: SqlDatabase): number {
  const row = db.prepare('PRAGMA user_version').get() as { user_version?: number } | undefined
  return Number(row?.user_version ?? 0)
}

function runMigrations(db: SqlDatabase, filePath: string): void {
  const from = currentVersion(db)
  if (from >= SCHEMA_VERSION) return

  if (from > 0 && fs.existsSync(filePath)) {
    const backupDir = path.join(path.dirname(filePath), 'backups')
    fs.mkdirSync(backupDir, { recursive: true })
    const stamp = new Date().toISOString().replace(/[:.]/g, '-')
    fs.copyFileSync(filePath, path.join(backupDir, `quiz-pre-migration-v${from}-${stamp}.db`))
  }

  for (const migration of MIGRATIONS) {
    if (migration.version <= from) continue
    transaction(db, () => {
      migration.up(db)
      db.exec(`PRAGMA user_version = ${migration.version}`)
    })
  }
}

const transactionDepth = new WeakMap<SqlDatabase, number>()

export function transaction<T>(db: SqlDatabase, fn: () => T): T {
  const depth = transactionDepth.get(db) ?? 0
  if (depth > 0) {
    transactionDepth.set(db, depth + 1)
    try {
      return fn()
    } finally {
      transactionDepth.set(db, depth)
    }
  }
  db.exec('BEGIN IMMEDIATE')
  transactionDepth.set(db, 1)
  try {
    const result = fn()
    db.exec('COMMIT')
    return result
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  } finally {
    transactionDepth.set(db, 0)
  }
}

export function nowIso(): string {
  return new Date().toISOString()
}

export function toNumber(value: unknown): number {
  if (typeof value === 'number') return value
  if (typeof value === 'bigint') return Number(value)
  return Number(value ?? 0)
}

export function toNullableNumber(value: unknown): number | null {
  if (value === null || value === undefined) return null
  return toNumber(value)
}

export function toStringOrEmpty(value: unknown): string {
  return typeof value === 'string' ? value : String(value ?? '')
}

export function toNullableString(value: unknown): string | null {
  return typeof value === 'string' ? value : null
}
