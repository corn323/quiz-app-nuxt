import fs from 'node:fs'
import path from 'node:path'
import { DATABASE_FILE_NAME, LEGACY_DATABASE_FILE_NAME } from './app-paths'

const LEGACY_DIR_NAMES = ['Quiz Studio', 'quiz-studio', 'quiz_generator', 'quiz-studio-app']

function hasCurrentDatabase(directory: string): boolean {
  return [DATABASE_FILE_NAME, LEGACY_DATABASE_FILE_NAME].some((name) => fs.existsSync(path.join(directory, name)))
}

export function findExistingUserDataDirectory(currentUserData: string, appDataDirectory: string): string | null {
  if (hasCurrentDatabase(currentUserData)) return null
  for (const name of LEGACY_DIR_NAMES) {
    const candidate = path.join(appDataDirectory, name)
    if (candidate === currentUserData) continue
    if (hasCurrentDatabase(candidate)) return candidate
  }
  return null
}

export function findOldQuestionDatabases(appDataDirectory: string): string[] {
  return LEGACY_DIR_NAMES.map((name) => path.join(appDataDirectory, name, 'questions.db')).filter((file) =>
    fs.existsSync(file),
  )
}
