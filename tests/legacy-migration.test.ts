import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { findLegacyDatabase, migrateLegacyDatabase } from '../electron/db/legacy'
import { QuestionRepository } from '../electron/db/questions'
import { createTempDatabase } from './helpers/database'
import type { TempDatabase } from './helpers/database'

function createLegacyDatabase(filePath: string): void {
  const db = new DatabaseSync(filePath)
  db.exec(`
    CREATE TABLE "Question" (
      "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
      "question" TEXT NOT NULL,
      "options" TEXT NOT NULL,
      "answer" TEXT NOT NULL,
      "tags" TEXT NOT NULL,
      "isMath" BOOLEAN NOT NULL
    );
  `)
  const insert = db.prepare('INSERT INTO "Question" (question, options, answer, tags, isMath) VALUES (?, ?, ?, ?, ?)')
  insert.run('下列哪一個是質數？', JSON.stringify(['4', '7', '9', '15']), '2', JSON.stringify(['數學', '基礎']), 0)
  insert.run('\\frac{x}{2} = 3，求 x', '[]', '6', JSON.stringify(['代數']), 1)
  insert.run('地球是圓的', '[]', 'O', JSON.stringify(['自然']), 0)
  insert.run('', '[]', '', '[]', 0)
  db.close()
}

let temp: TempDatabase
let legacyPath: string

beforeEach(() => {
  temp = createTempDatabase()
  legacyPath = path.join(temp.dir, 'questions.db')
  createLegacyDatabase(legacyPath)
})

afterEach(() => {
  temp.cleanup()
})

describe('legacy Prisma database migration', () => {
  it('finds a legacy database by SQLite header', () => {
    expect(findLegacyDatabase([path.join(temp.dir, 'missing.db'), legacyPath])).toBe(legacyPath)
    expect(findLegacyDatabase([path.join(temp.dir, 'missing.db')])).toBeNull()
  })

  it('migrates legacy questions preserving content, answers and tags', () => {
    const repository = new QuestionRepository(temp.handle.db)
    const backupDir = path.join(temp.dir, 'backups')
    const result = migrateLegacyDatabase(temp.handle.db, legacyPath, backupDir, repository)

    expect(result.migrated).toBe(3)
    expect(result.skipped).toBe(1)
    expect(fs.existsSync(result.backupPath)).toBe(true)

    const all = repository.all()
    expect(all).toHaveLength(3)

    const choice = all.find((question) => question.legacyId === 1)
    expect(choice).toBeDefined()
    expect(choice?.type).toBe('multiple_choice')
    expect(choice?.options).toHaveLength(4)
    const correctOption = choice?.options[1]
    expect(choice?.answer).toEqual({ kind: 'choice', optionIds: [correctOption?.id] })
    expect(choice?.tags.sort()).toEqual(['基礎', '數學'])

    const math = all.find((question) => question.legacyId === 2)
    expect(math?.stem.blocks[0]?.type).toBe('display_math')
    expect(math?.answer).toEqual({ kind: 'text', value: '6' })

    const trueFalse = all.find((question) => question.legacyId === 3)
    expect(trueFalse?.type).toBe('true_false')
    expect(trueFalse?.answer).toEqual({ kind: 'boolean', value: 'O' })
  })

  it('is idempotent: re-running skips already migrated rows', () => {
    const repository = new QuestionRepository(temp.handle.db)
    const backupDir = path.join(temp.dir, 'backups')
    migrateLegacyDatabase(temp.handle.db, legacyPath, backupDir, repository)
    const second = migrateLegacyDatabase(temp.handle.db, legacyPath, backupDir, repository)
    expect(second.migrated).toBe(0)
    expect(second.skipped).toBe(4)
    expect(repository.all()).toHaveLength(3)
  })

  it('rejects databases without a Question table', () => {
    const otherPath = path.join(temp.dir, 'other.db')
    const db = new DatabaseSync(otherPath)
    db.exec('CREATE TABLE Foo (id INTEGER)')
    db.close()
    const repository = new QuestionRepository(temp.handle.db)
    expect(() => migrateLegacyDatabase(temp.handle.db, otherPath, path.join(temp.dir, 'backups'), repository)).toThrow(
      /找不到題目資料表/,
    )
  })
})
