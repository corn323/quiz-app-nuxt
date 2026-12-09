import fs from 'node:fs'
import type { AppPaths } from './app-paths'
import type { DatabaseHandle } from '../db/database'
import { closeDatabase, openDatabase } from '../db/database'
import { QuestionRepository } from '../db/questions'
import { TaxonomyRepository } from '../db/taxonomy'
import { ExamRepository, TemplateRepository } from '../db/exams'
import { SettingsRepository } from '../db/settings'
import { AssetStore, OcrRecordRepository } from '../db/assets'
import { OcrManager } from '../ocr/manager'
import { OcrModelStore } from '../ocr/models'
import { DEFAULT_MODEL_CONFIG } from '../ocr/preprocess'
import type { OcrProgressEvent } from '../../shared/entities'

export interface AppContext {
  paths: AppPaths
  database: DatabaseHandle
  questions: QuestionRepository
  taxonomy: TaxonomyRepository
  exams: ExamRepository
  templates: TemplateRepository
  settings: SettingsRepository
  assets: AssetStore
  ocrRecords: OcrRecordRepository
  ocr: OcrManager
  modelStore: OcrModelStore
  emitEvent: (event: string, payload: unknown) => void
}

export function createAppContext(paths: AppPaths, emitEvent: (event: string, payload: unknown) => void): AppContext {
  const database = openDatabase(paths.databaseFile)
  const db = database.db
  const settings = new SettingsRepository(db)
  const modelStore = new OcrModelStore(paths.ocrModelsBundledDir, paths.ocrModelsUserDir)
  const ocr = new OcrManager({
    workerScript: paths.workerScript,
    resolveModel: () => {
      const resolved = modelStore.resolve('rapid-latex-ocr')
      if (!resolved) return null
      return {
        modelDir: resolved.directory,
        modelVersion: resolved.manifest.version,
        config: resolved.manifest.config ?? DEFAULT_MODEL_CONFIG,
      }
    },
    onProgress: (event: OcrProgressEvent) => emitEvent('ocr:progress', event),
  })

  fs.mkdirSync(paths.backupsDir, { recursive: true })

  return {
    paths,
    database,
    questions: new QuestionRepository(db),
    taxonomy: new TaxonomyRepository(db),
    exams: new ExamRepository(db),
    templates: new TemplateRepository(db),
    settings,
    assets: new AssetStore(db, paths.assetsDir),
    ocrRecords: new OcrRecordRepository(db),
    ocr,
    modelStore,
    emitEvent,
  }
}

export async function disposeAppContext(context: AppContext): Promise<void> {
  await context.ocr.dispose()
  closeDatabase(context.database)
}

export function checkpointDatabase(context: AppContext): void {
  context.database.db.exec('PRAGMA wal_checkpoint(TRUNCATE)')
}
