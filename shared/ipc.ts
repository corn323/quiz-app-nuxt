import type { RichContent } from './content'
import type { Exam, ExamInput, ExamSummary, ExamTemplate, ExamTemplateInput } from './exam'
import type { Question, QuestionInput, QuestionListFilter, QuestionListResult, QuestionStats, QuestionType } from './question'
import type {
  AppInfo,
  Asset,
  BackupInfo,
  FilePayload,
  OcrModelInfo,
  OcrProgressEvent,
  OcrRecord,
  OcrRequest,
  OcrResult,
  SaveFileRequest,
  Subject,
  Tag,
} from './entities'
import type { Result } from './result'

export interface IpcContract {
  'app:info': { input: void; output: AppInfo }
  'app:open-data-folder': { input: void; output: void }
  'app:relaunch': { input: void; output: void }

  'window:minimize': { input: void; output: void }
  'window:toggle-maximize': { input: void; output: boolean }
  'window:is-maximized': { input: void; output: boolean }
  'window:close': { input: void; output: void }

  'questions:list': { input: QuestionListFilter; output: QuestionListResult }
  'questions:get': { input: { id: number }; output: Question | null }
  'questions:create': { input: QuestionInput; output: Question }
  'questions:update': { input: { id: number; data: QuestionInput }; output: Question }
  'questions:delete': { input: { ids: number[] }; output: { deleted: number } }
  'questions:stats': { input: void; output: QuestionStats }
  'questions:export-all': { input: void; output: Question[] }
  'questions:import': { input: { questions: QuestionInput[] }; output: { imported: number } }

  'taxonomy:list': { input: void; output: { subjects: Subject[]; tags: Tag[] } }
  'taxonomy:create-subject': { input: { name: string }; output: Subject }
  'taxonomy:rename-subject': { input: { id: number; name: string }; output: Subject }
  'taxonomy:delete-subject': { input: { id: number }; output: void }
  'taxonomy:create-tag': { input: { name: string }; output: Tag }
  'taxonomy:rename-tag': { input: { id: number; name: string }; output: Tag }
  'taxonomy:delete-tag': { input: { id: number }; output: void }

  'exams:list': { input: void; output: ExamSummary[] }
  'exams:get': { input: { id: number }; output: Exam | null }
  'exams:create': { input: ExamInput; output: Exam }
  'exams:update': { input: { id: number; data: ExamInput }; output: Exam }
  'exams:delete': { input: { id: number }; output: void }
  'exams:duplicate': { input: { id: number }; output: Exam }

  'templates:list': { input: void; output: ExamTemplate[] }
  'templates:create': { input: ExamTemplateInput; output: ExamTemplate }
  'templates:update': { input: { id: number; data: ExamTemplateInput }; output: ExamTemplate }
  'templates:duplicate': { input: { id: number }; output: ExamTemplate }
  'templates:delete': { input: { id: number }; output: void }
  'templates:set-default': { input: { id: number }; output: void }

  'settings:get': { input: { key: string }; output: string | null }
  'settings:set': { input: { key: string; value: string }; output: void }

  'files:open-image': { input: void; output: FilePayload | null }
  'files:open-pdf': { input: void; output: FilePayload | null }
  'files:open-json': { input: void; output: FilePayload | null }
  'files:save': { input: SaveFileRequest; output: { path: string } | null }
  'files:read-asset': { input: { assetId: string }; output: FilePayload | null }
  'files:save-asset': { input: { fileName: string; mimeType: string; data: Uint8Array }; output: Asset }

  'backup:create': { input: void; output: BackupInfo | null }
  'backup:restore': { input: { path: string }; output: void }
  'backup:list': { input: void; output: BackupInfo[] }
  'backup:legacy-status': { input: void; output: LegacyStatus }
  'backup:import-legacy': { input: { path: string | null }; output: { migrated: number; skipped: number } }

  'ocr:models': { input: void; output: OcrModelInfo[] }
  'ocr:verify-model': { input: { id: string }; output: { ok: boolean; problems: string[] } }
  'ocr:import-model-pack': { input: void; output: OcrModelInfo | null }
  'ocr:recognize': { input: OcrRequest; output: OcrResult }
  'ocr:cancel': { input: { taskId: string }; output: void }
  'ocr:history': { input: { limit: number }; output: OcrRecord[] }
  'ocr:save-record': { input: { latex: string; elapsedMs: number; image: { mimeType: string; data: Uint8Array } | null }; output: OcrRecord }
}

export type IpcChannel = keyof IpcContract

export type IpcInput<K extends IpcChannel> = IpcContract[K]['input']
export type IpcOutput<K extends IpcChannel> = IpcContract[K]['output']

export interface IpcEvents {
  'ocr:progress': OcrProgressEvent
  'window:maximized': boolean
}

export type IpcEventChannel = keyof IpcEvents

export interface IpcApi {
  /** Electron's `process.platform` for the current desktop shell. */
  readonly platform: string
  invoke<K extends IpcChannel>(channel: K, input: IpcInput<K>): Promise<Result<IpcOutput<K>>>
  on<E extends IpcEventChannel>(event: E, listener: (payload: IpcEvents[E]) => void): () => void
}

export interface QuestionExportFile {
  format: 'quiz-app-nuxt-questions'
  version: 1
  exportedAt: string
  questions: (QuestionInput & { legacyId?: number | null })[]
}

export interface QuestionListRow {
  id: number
  type: QuestionType
  stem: RichContent
  tags: string[]
}

export interface LegacyStatus {
  foundPath: string | null
  migratedAt: string | null
  candidates: string[]
}
