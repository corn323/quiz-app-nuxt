import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { openDatabase } from '../../electron/db/database'
import type { DatabaseHandle } from '../../electron/db/database'

export interface TempDatabase {
  dir: string
  handle: DatabaseHandle
  filePath: string
  cleanup: () => void
}

export function createTempDatabase(): TempDatabase {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'quiz-app-test-'))
  const filePath = path.join(dir, 'test.db')
  const handle = openDatabase(filePath)
  return {
    dir,
    handle,
    filePath,
    cleanup: () => {
      try {
        handle.db.close()
      } catch {
        // already closed by the test
      }
      fs.rmSync(dir, { recursive: true, force: true })
    },
  }
}
