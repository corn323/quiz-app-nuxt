import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import type { OcrModelInfo } from '../../shared/entities'
import type { OcrModelConfig } from './preprocess'

export interface ModelFileSpec {
  name: string
  sha256: string
  sizeBytes: number
}

export interface ModelPackManifest {
  id: string
  name: string
  version: string
  description: string
  license: string
  config: OcrModelConfig
  files: ModelFileSpec[]
}

interface RegistryFile {
  schemaVersion: number
  models: ModelPackManifest[]
}

export interface ResolvedModel {
  manifest: ModelPackManifest
  directory: string
}

export function sha256File(filePath: string): string {
  const hash = crypto.createHash('sha256')
  hash.update(fs.readFileSync(filePath))
  return hash.digest('hex')
}

function readRegistry(directory: string): ModelPackManifest[] {
  const manifestPath = path.join(directory, 'manifest.json')
  if (!fs.existsSync(manifestPath)) return []
  try {
    const parsed = JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as RegistryFile
    if (!Array.isArray(parsed.models)) return []
    return parsed.models.filter((model) => typeof model.id === 'string' && Array.isArray(model.files))
  } catch {
    return []
  }
}

export type ModelFileStatus = 'present' | 'missing' | 'size-mismatch'

export function inspectModelDirectory(manifest: ModelPackManifest, directory: string): ModelFileStatus[] {
  return manifest.files.map((file) => {
    const filePath = path.join(directory, file.name)
    if (!fs.existsSync(filePath)) return 'missing'
    const size = fs.statSync(filePath).size
    return size === file.sizeBytes ? 'present' : 'size-mismatch'
  })
}

export class OcrModelStore {
  constructor(
    private readonly bundledDir: string,
    private readonly userDir: string,
  ) {}

  private directories(): string[] {
    return [this.userDir, this.bundledDir]
  }

  list(): OcrModelInfo[] {
    const seen = new Map<string, OcrModelInfo>()
    for (const directory of this.directories()) {
      for (const manifest of readRegistry(directory)) {
        if (seen.has(manifest.id)) continue
        const modelDir = path.join(directory, manifest.id)
        const statuses = inspectModelDirectory(manifest, modelDir)
        const files = manifest.files.map((file, index) => ({
          name: file.name,
          sizeBytes: file.sizeBytes,
          present: statuses[index] === 'present',
        }))
        seen.set(manifest.id, {
          id: manifest.id,
          name: manifest.name,
          version: manifest.version,
          installed: files.every((file) => file.present),
          directory: modelDir,
          files,
          totalSizeBytes: files.reduce((sum, file) => sum + file.sizeBytes, 0),
          description: manifest.description,
        })
      }
    }
    return [...seen.values()]
  }

  resolve(id: string): ResolvedModel | null {
    for (const directory of this.directories()) {
      const manifest = readRegistry(directory).find((model) => model.id === id)
      if (!manifest) continue
      const modelDir = path.join(directory, id)
      const statuses = inspectModelDirectory(manifest, modelDir)
      if (statuses.every((status) => status === 'present')) {
        return { manifest, directory: modelDir }
      }
    }
    return null
  }

  verify(id: string): { ok: boolean; problems: string[] } {
    const resolved = this.resolve(id)
    if (!resolved) return { ok: false, problems: ['模型未安裝或檔案不完整'] }
    const problems: string[] = []
    for (const file of resolved.manifest.files) {
      const filePath = path.join(resolved.directory, file.name)
      const actual = sha256File(filePath)
      if (actual !== file.sha256) problems.push(`${file.name} 檔案內容驗證失敗`)
    }
    return { ok: problems.length === 0, problems }
  }

  importFromFolder(folderPath: string): OcrModelInfo {
    const manifestPath = path.join(folderPath, 'manifest.json')
    if (!fs.existsSync(manifestPath)) {
      throw new Error('模型資料夾中找不到 manifest.json')
    }
    const parsed = JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as RegistryFile
    const manifest = parsed.models?.[0]
    if (!manifest) throw new Error('manifest.json 中沒有模型資訊')

    const problems: string[] = []
    for (const file of manifest.files) {
      const filePath = path.join(folderPath, file.name)
      if (!fs.existsSync(filePath)) {
        problems.push(`缺少檔案 ${file.name}`)
        continue
      }
      if (fs.statSync(filePath).size !== file.sizeBytes) {
        problems.push(`${file.name} 檔案大小不符`)
        continue
      }
      if (sha256File(filePath) !== file.sha256) problems.push(`${file.name} 檔案驗證失敗`)
    }
    if (problems.length) throw new Error(`模型驗證失敗：${problems.join('、')}`)

    const targetDir = path.join(this.userDir, manifest.id)
    fs.mkdirSync(targetDir, { recursive: true })
    for (const file of manifest.files) {
      fs.copyFileSync(path.join(folderPath, file.name), path.join(targetDir, file.name))
    }

    const registryPath = path.join(this.userDir, 'manifest.json')
    const existing = fs.existsSync(registryPath)
      ? (JSON.parse(fs.readFileSync(registryPath, 'utf-8')) as RegistryFile)
      : { schemaVersion: 1, models: [] }
    existing.models = existing.models.filter((model) => model.id !== manifest.id)
    existing.models.push(manifest)
    fs.writeFileSync(registryPath, JSON.stringify(existing, null, 2))

    const info = this.list().find((model) => model.id === manifest.id)
    if (!info) throw new Error('模型匯入後無法讀取')
    return info
  }
}
