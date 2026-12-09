export interface Subject {
  id: number
  name: string
}

export interface Tag {
  id: number
  name: string
}

export interface Asset {
  id: string
  fileName: string
  mimeType: string
  byteSize: number
  createdAt: string
}

export interface OcrRecord {
  id: number
  assetId: string | null
  latex: string
  engine: string
  modelVersion: string
  elapsedMs: number
  createdAt: string
}

export interface AppInfo {
  name: string
  version: string
  electron: string
  chrome: string
  node: string
  platform: string
  databasePath: string
  userDataPath: string
}

export interface FilePayload {
  name: string
  mimeType: string
  data: Uint8Array
}

export interface SaveFileRequest {
  defaultName: string
  filters: { name: string; extensions: string[] }[]
  data: Uint8Array
}

export interface BackupInfo {
  fileName: string
  path: string
  sizeBytes: number
  createdAt: string
}

export interface OcrModelInfo {
  id: string
  name: string
  version: string
  installed: boolean
  directory: string
  files: { name: string; sizeBytes: number; present: boolean }[]
  totalSizeBytes: number
  description: string
}

export interface OcrModelManifest {
  id: string
  name: string
  version: string
  description: string
  license: string
  files: { name: string; sha256: string; sizeBytes: number }[]
}

export interface OcrProgressEvent {
  taskId: string
  stage: 'loading-model' | 'preprocessing' | 'recognizing' | 'done' | 'error' | 'cancelled'
  step?: number
  maxSteps?: number
  message?: string
}

export interface OcrRequest {
  taskId: string
  width: number
  height: number
  pixels: Uint8Array
}

export interface OcrResult {
  taskId: string
  latex: string
  elapsedMs: number
  modelVersion: string
}
