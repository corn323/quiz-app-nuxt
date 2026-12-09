import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { findExistingUserDataDirectory, findOldQuestionDatabases } from '../electron/services/user-data'
import { resolveAppPaths } from '../electron/services/app-paths'

const tempDirs: string[] = []

function tempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'quiz-app-user-data-'))
  tempDirs.push(dir)
  return dir
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true })
})

describe('user data adoption', () => {
  it('adopts an existing legacy data directory when the new directory is empty', () => {
    const appData = tempDir()
    const legacy = path.join(appData, 'Quiz Studio')
    fs.mkdirSync(legacy, { recursive: true })
    fs.writeFileSync(path.join(legacy, 'quiz-studio.db'), '')
    const current = path.join(appData, 'quiz-app-nuxt')

    expect(findExistingUserDataDirectory(current, appData)).toBe(legacy)
  })

  it('does not adopt when the current directory already has a database', () => {
    const appData = tempDir()
    const legacy = path.join(appData, 'Quiz Studio')
    fs.mkdirSync(legacy, { recursive: true })
    fs.writeFileSync(path.join(legacy, 'quiz-studio.db'), '')
    const current = path.join(appData, 'quiz-app-nuxt')
    fs.mkdirSync(current, { recursive: true })
    fs.writeFileSync(path.join(current, 'quiz_generator.db'), '')

    expect(findExistingUserDataDirectory(current, appData)).toBeNull()
  })

  it('returns null when there is nothing to adopt', () => {
    const appData = tempDir()
    expect(findExistingUserDataDirectory(path.join(appData, 'quiz-app-nuxt'), appData)).toBeNull()
  })

  it('finds old questions.db files in known application data folders', () => {
    const appData = tempDir()
    const old = path.join(appData, 'quiz_generator')
    fs.mkdirSync(old, { recursive: true })
    const db = path.join(old, 'questions.db')
    fs.writeFileSync(db, '')

    expect(findOldQuestionDatabases(appData)).toContain(db)
  })

  it('keeps using a legacy database file name when it is the only database present', () => {
    const userData = tempDir()
    fs.writeFileSync(path.join(userData, 'quiz-studio.db'), '')
    const paths = resolveAppPaths({
      isPackaged: true,
      userData,
      appRoot: tempDir(),
      resourcesPath: tempDir(),
      distElectronDir: tempDir(),
    })

    expect(paths.databaseFile).toBe(path.join(userData, 'quiz-studio.db'))
  })

  it('prefers the new database file name when it exists', () => {
    const userData = tempDir()
    fs.writeFileSync(path.join(userData, 'quiz-studio.db'), '')
    fs.writeFileSync(path.join(userData, 'quiz_generator.db'), '')
    const paths = resolveAppPaths({
      isPackaged: true,
      userData,
      appRoot: tempDir(),
      resourcesPath: tempDir(),
      distElectronDir: tempDir(),
    })

    expect(paths.databaseFile).toBe(path.join(userData, 'quiz_generator.db'))
  })
})
