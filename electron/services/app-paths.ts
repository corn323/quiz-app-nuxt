import fs from 'node:fs'
import path from 'node:path'

export const DATABASE_FILE_NAME = 'quiz_generator.db'
export const LEGACY_DATABASE_FILE_NAME = 'quiz-studio.db'

export interface AppPaths {
  userData: string
  databaseFile: string
  assetsDir: string
  backupsDir: string
  ocrModelsUserDir: string
  ocrModelsBundledDir: string
  workerScript: string
  preloadScript: string
  rendererDir: string
}

function resolveDatabaseFile(userData: string): string {
  const preferred = path.join(userData, DATABASE_FILE_NAME)
  if (fs.existsSync(preferred)) return preferred
  const legacy = path.join(userData, LEGACY_DATABASE_FILE_NAME)
  if (fs.existsSync(legacy)) return legacy
  return preferred
}

export function resolveAppPaths(options: {
  isPackaged: boolean
  userData: string
  appRoot: string
  resourcesPath: string
  distElectronDir: string
}): AppPaths {
  const { isPackaged, userData, appRoot, resourcesPath, distElectronDir } = options
  return {
    userData,
    databaseFile: resolveDatabaseFile(userData),
    assetsDir: path.join(userData, 'assets'),
    backupsDir: path.join(userData, 'backups'),
    ocrModelsUserDir: path.join(userData, 'ocr-models'),
    ocrModelsBundledDir: isPackaged
      ? path.join(resourcesPath, 'ocr', 'models')
      : path.join(appRoot, 'resources', 'ocr', 'models'),
    workerScript: path.join(distElectronDir, 'ocr-worker.cjs'),
    preloadScript: path.join(distElectronDir, 'preload.cjs'),
    rendererDir: path.join(distElectronDir, '..', '.output', 'public'),
  }
}
