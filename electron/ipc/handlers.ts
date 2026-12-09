import fs from 'node:fs'
import path from 'node:path'
import { app, BrowserWindow, dialog, shell } from 'electron'
import type { IpcMainInvokeEvent } from 'electron'
import type { AppContext } from '../services/context'
import { checkpointDatabase } from '../services/context'
import type { IpcChannel, IpcInput, IpcOutput, LegacyStatus } from '../../shared/ipc'
import { findLegacyDatabase, migrateLegacyDatabase } from '../db/legacy'
import { findOldQuestionDatabases } from '../services/user-data'
import { transaction } from '../db/database'
import type { FilePayload, OcrModelInfo } from '../../shared/entities'

export type IpcHandlers = {
  [K in IpcChannel]: (input: IpcInput<K>, ctx: AppContext, event: IpcMainInvokeEvent) => Promise<IpcOutput<K>> | IpcOutput<K>
}

function mimeFromExtension(extension: string): string {
  switch (extension.toLowerCase()) {
    case '.png':
      return 'image/png'
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg'
    case '.webp':
      return 'image/webp'
    case '.gif':
      return 'image/gif'
    case '.bmp':
      return 'image/bmp'
    case '.pdf':
      return 'application/pdf'
    case '.json':
      return 'application/json'
    default:
      return 'application/octet-stream'
  }
}

async function readFilePayload(filePath: string): Promise<FilePayload> {
  const data = fs.readFileSync(filePath)
  return {
    name: path.basename(filePath),
    mimeType: mimeFromExtension(path.extname(filePath)),
    data: new Uint8Array(data),
  }
}

function legacyCandidates(ctx: AppContext): string[] {
  const appDir = path.dirname(app.getPath('exe'))
  return [
    path.join(ctx.paths.userData, 'questions.db'),
    ...findOldQuestionDatabases(app.getPath('appData')),
    path.join(appDir, 'questions.db'),
    path.join(process.cwd(), 'questions.db'),
    path.join(appDir, 'server', 'questions.db'),
    path.join(app.getAppPath(), 'server', 'questions.db'),
  ]
}

function legacyStatus(ctx: AppContext): LegacyStatus {
  const candidates = legacyCandidates(ctx)
  return {
    foundPath: findLegacyDatabase(candidates),
    migratedAt: ctx.settings.get('legacy_migrated_at'),
    candidates,
  }
}

async function pickFile(filters: { name: string; extensions: string[] }[]): Promise<string | null> {
  const result = await dialog.showOpenDialog({
    properties: ['openFile'],
    filters,
  })
  if (result.canceled || result.filePaths.length === 0) return null
  return result.filePaths[0] ?? null
}

export const handlers: IpcHandlers = {
  'app:info': (_input, ctx) => ({
    name: app.getName(),
    version: app.getVersion(),
    electron: process.versions.electron ?? '',
    chrome: process.versions.chrome ?? '',
    node: process.versions.node ?? '',
    platform: process.platform,
    databasePath: ctx.paths.databaseFile,
    userDataPath: ctx.paths.userData,
  }),

  'app:open-data-folder': async (_input, ctx) => {
    await shell.openPath(ctx.paths.userData)
  },

  'app:relaunch': () => {
    app.relaunch()
    setTimeout(() => app.exit(0), 200)
  },

  'window:minimize': (_input, _ctx, event) => {
    BrowserWindow.fromWebContents(event.sender)?.minimize()
  },

  'window:toggle-maximize': (_input, _ctx, event) => {
    const window = BrowserWindow.fromWebContents(event.sender)
    if (!window) return false
    if (window.isMaximized()) window.unmaximize()
    else window.maximize()
    return window.isMaximized()
  },

  'window:is-maximized': (_input, _ctx, event) =>
    BrowserWindow.fromWebContents(event.sender)?.isMaximized() ?? false,

  'window:close': (_input, _ctx, event) => {
    BrowserWindow.fromWebContents(event.sender)?.close()
  },

  'questions:list': (input, ctx) => ctx.questions.list(input),
  'questions:get': (input, ctx) => ctx.questions.get(input.id),
  'questions:create': (input, ctx) => ctx.questions.create(input),
  'questions:update': (input, ctx) => ctx.questions.update(input.id, input.data),
  'questions:delete': (input, ctx) => ({ deleted: ctx.questions.delete(input.ids) }),
  'questions:stats': (_input, ctx) => ctx.questions.stats(),
  'questions:export-all': (_input, ctx) => ctx.questions.all(),
  'questions:import': (input, ctx) =>
    transaction(ctx.database.db, () => {
      let imported = 0
      for (const question of input.questions) {
        ctx.questions.create(question)
        imported += 1
      }
      return { imported }
    }),

  'taxonomy:list': (_input, ctx) => ctx.taxonomy.list(),
  'taxonomy:create-subject': (input, ctx) => ctx.taxonomy.createSubject(input.name),
  'taxonomy:rename-subject': (input, ctx) => ctx.taxonomy.renameSubject(input.id, input.name),
  'taxonomy:delete-subject': (input, ctx) => ctx.taxonomy.deleteSubject(input.id),
  'taxonomy:create-tag': (input, ctx) => ctx.taxonomy.createTag(input.name),
  'taxonomy:rename-tag': (input, ctx) => ctx.taxonomy.renameTag(input.id, input.name),
  'taxonomy:delete-tag': (input, ctx) => ctx.taxonomy.deleteTag(input.id),

  'exams:list': (_input, ctx) => ctx.exams.list(),
  'exams:get': (input, ctx) => ctx.exams.get(input.id),
  'exams:create': (input, ctx) => ctx.exams.create(input),
  'exams:update': (input, ctx) => ctx.exams.update(input.id, input.data),
  'exams:delete': (input, ctx) => ctx.exams.delete(input.id),
  'exams:duplicate': (input, ctx) => ctx.exams.duplicate(input.id),

  'templates:list': (_input, ctx) => ctx.templates.list(),
  'templates:create': (input, ctx) => ctx.templates.create(input),
  'templates:update': (input, ctx) => ctx.templates.update(input.id, input.data),
  'templates:duplicate': (input, ctx) => ctx.templates.duplicate(input.id),
  'templates:delete': (input, ctx) => ctx.templates.delete(input.id),
  'templates:set-default': (input, ctx) => ctx.templates.setDefault(input.id),

  'settings:get': (input, ctx) => ctx.settings.get(input.key),
  'settings:set': (input, ctx) => ctx.settings.set(input.key, input.value),

  'files:open-image': async () => {
    const filePath = await pickFile([{ name: '圖片', extensions: ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif'] }])
    return filePath ? await readFilePayload(filePath) : null
  },
  'files:open-pdf': async () => {
    const filePath = await pickFile([{ name: 'PDF', extensions: ['pdf'] }])
    return filePath ? await readFilePayload(filePath) : null
  },
  'files:open-json': async () => {
    const filePath = await pickFile([{ name: 'JSON', extensions: ['json'] }])
    return filePath ? await readFilePayload(filePath) : null
  },
  'files:save': async (input) => {
    const result = await dialog.showSaveDialog({
      defaultPath: input.defaultName,
      filters: input.filters,
    })
    if (result.canceled || !result.filePath) return null
    fs.writeFileSync(result.filePath, input.data)
    return { path: result.filePath }
  },
  'files:read-asset': (input, ctx) => {
    const stored = ctx.assets.read(input.assetId)
    if (!stored) return null
    return {
      name: stored.asset.fileName,
      mimeType: stored.asset.mimeType,
      data: new Uint8Array(stored.data),
    }
  },
  'files:save-asset': (input, ctx) => ctx.assets.save(input.fileName, input.mimeType, input.data),

  'backup:create': async (_input, ctx) => {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-')
    const defaultName = `quiz-backup-${stamp}.db`
    const result = await dialog.showSaveDialog({
      defaultPath: path.join(ctx.paths.backupsDir, defaultName),
      filters: [{ name: 'quiz-app-nuxt 備份', extensions: ['db'] }],
    })
    if (result.canceled || !result.filePath) return null
    checkpointDatabase(ctx)
    fs.copyFileSync(ctx.paths.databaseFile, result.filePath)
    const stat = fs.statSync(result.filePath)
    return {
      fileName: path.basename(result.filePath),
      path: result.filePath,
      sizeBytes: stat.size,
      createdAt: stat.mtime.toISOString(),
    }
  },

  'backup:restore': async (input, ctx) => {
    if (!fs.existsSync(input.path)) throw new Error('找不到備份檔案')
    const header = fs.readFileSync(input.path).subarray(0, 16).toString('latin1')
    if (!header.startsWith('SQLite format 3')) throw new Error('選擇的檔案不是有效的 SQLite 資料庫')
    const stamp = new Date().toISOString().replace(/[:.]/g, '-')
    const safetyBackup = path.join(ctx.paths.backupsDir, `pre-restore-${stamp}.db`)
    checkpointDatabase(ctx)
    await ctx.ocr.dispose()
    fs.copyFileSync(ctx.paths.databaseFile, safetyBackup)
    ctx.database.db.close()
    for (const suffix of ['-wal', '-shm']) {
      const sidecar = `${ctx.paths.databaseFile}${suffix}`
      if (fs.existsSync(sidecar)) fs.rmSync(sidecar)
    }
    fs.copyFileSync(input.path, ctx.paths.databaseFile)
    app.relaunch()
    setTimeout(() => app.exit(0), 300)
  },

  'backup:list': (_input, ctx) => {
    if (!fs.existsSync(ctx.paths.backupsDir)) return []
    return fs
      .readdirSync(ctx.paths.backupsDir)
      .filter((name) => name.endsWith('.db'))
      .map((name) => {
        const fullPath = path.join(ctx.paths.backupsDir, name)
        const stat = fs.statSync(fullPath)
        return { fileName: name, path: fullPath, sizeBytes: stat.size, createdAt: stat.mtime.toISOString() }
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  },

  'backup:legacy-status': (_input, ctx) => legacyStatus(ctx),

  'backup:import-legacy': async (input, ctx) => {
    let source = input.path ?? legacyStatus(ctx).foundPath
    if (!source) {
      const picked = await pickFile([{ name: '舊版資料庫', extensions: ['db', 'sqlite', 'sqlite3'] }, { name: '所有檔案', extensions: ['*'] }])
      if (!picked) throw new Error('已取消匯入')
      source = picked
    }
    if (path.resolve(source) === path.resolve(ctx.paths.databaseFile)) {
      throw new Error('不可選擇目前使用中的資料庫')
    }
    const result = migrateLegacyDatabase(ctx.database.db, source, ctx.paths.backupsDir, ctx.questions)
    return { migrated: result.migrated, skipped: result.skipped }
  },

  'ocr:models': (_input, ctx) => ctx.modelStore.list(),
  'ocr:verify-model': (input, ctx) => ctx.modelStore.verify(input.id),
  'ocr:import-model-pack': async (_input, ctx) => {
    const result = await dialog.showOpenDialog({ properties: ['openDirectory'] })
    const folder = result.filePaths[0]
    if (result.canceled || !folder) return null
    const info: OcrModelInfo = ctx.modelStore.importFromFolder(folder)
    await ctx.ocr.reset()
    return info
  },
  'ocr:recognize': (input, ctx) => ctx.ocr.recognize(input),
  'ocr:cancel': (input, ctx) => {
    ctx.ocr.cancel(input.taskId)
  },
  'ocr:history': (input, ctx) => ctx.ocrRecords.list(input.limit),
  'ocr:save-record': (input, ctx) => {
    let assetId: string | null = null
    if (input.image) {
      const asset = ctx.assets.save('ocr-capture.png', input.image.mimeType, input.image.data)
      assetId = asset.id
    }
    const model = ctx.modelStore.resolve('rapid-latex-ocr')
    return ctx.ocrRecords.save(input.latex, 'rapid-latex-ocr', model?.manifest.version ?? 'none', input.elapsedMs, assetId)
  },
}
