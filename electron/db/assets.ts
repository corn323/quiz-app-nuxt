import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import type { Asset, OcrRecord } from '../../shared/entities'
import type { SqlDatabase } from './database'
import { nowIso, toNumber, toStringOrEmpty } from './database'

export class AssetStore {
  constructor(
    private readonly db: SqlDatabase,
    private readonly assetsDir: string,
  ) {
    fs.mkdirSync(assetsDir, { recursive: true })
  }

  save(fileName: string, mimeType: string, data: Uint8Array): Asset {
    const id = crypto.randomUUID()
    const extension = path.extname(fileName) || mimeTypeToExtension(mimeType)
    const storedName = `${id}${extension}`
    fs.writeFileSync(path.join(this.assetsDir, storedName), data)
    const sha256 = crypto.createHash('sha256').update(data).digest('hex')
    const createdAt = nowIso()
    this.db
      .prepare('INSERT INTO assets (id, file_name, mime_type, byte_size, sha256, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(id, storedName, mimeType, data.byteLength, sha256, createdAt)
    return { id, fileName: storedName, mimeType, byteSize: data.byteLength, createdAt }
  }

  read(assetId: string): { asset: Asset; data: Uint8Array } | null {
    const row = this.db.prepare('SELECT * FROM assets WHERE id = ?').get(assetId) as
      | { id: string; file_name: string; mime_type: string; byte_size: number; sha256: string; created_at: string }
      | undefined
    if (!row) return null
    const filePath = path.join(this.assetsDir, row.file_name)
    if (!fs.existsSync(filePath)) return null
    return {
      asset: {
        id: row.id,
        fileName: row.file_name,
        mimeType: row.mime_type,
        byteSize: toNumber(row.byte_size),
        createdAt: toStringOrEmpty(row.created_at),
      },
      data: fs.readFileSync(filePath),
    }
  }
}

function mimeTypeToExtension(mimeType: string): string {
  switch (mimeType) {
    case 'image/png':
      return '.png'
    case 'image/jpeg':
      return '.jpg'
    case 'image/webp':
      return '.webp'
    case 'image/svg+xml':
      return '.svg'
    default:
      return '.bin'
  }
}

export class OcrRecordRepository {
  constructor(private readonly db: SqlDatabase) {}

  save(latex: string, engine: string, modelVersion: string, elapsedMs: number, assetId: string | null): OcrRecord {
    const createdAt = nowIso()
    const result = this.db
      .prepare('INSERT INTO ocr_records (asset_id, latex, engine, model_version, elapsed_ms, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(assetId, latex, engine, modelVersion, elapsedMs, createdAt)
    return { id: toNumber(result.lastInsertRowid), assetId, latex, engine, modelVersion, elapsedMs, createdAt }
  }

  list(limit: number): OcrRecord[] {
    const rows = this.db
      .prepare('SELECT * FROM ocr_records ORDER BY created_at DESC, id DESC LIMIT ?')
      .all(limit) as {
      id: number
      asset_id: string | null
      latex: string
      engine: string
      model_version: string
      elapsed_ms: number
      created_at: string
    }[]
    return rows.map((row) => ({
      id: toNumber(row.id),
      assetId: row.asset_id,
      latex: toStringOrEmpty(row.latex),
      engine: toStringOrEmpty(row.engine),
      modelVersion: toStringOrEmpty(row.model_version),
      elapsedMs: toNumber(row.elapsed_ms),
      createdAt: toStringOrEmpty(row.created_at),
    }))
  }
}
