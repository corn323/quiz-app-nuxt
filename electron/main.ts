import path from 'node:path'
import fs from 'node:fs'
import { app, BrowserWindow } from 'electron'
import { createAppContext, disposeAppContext } from './services/context'
import type { AppContext } from './services/context'
import { resolveAppPaths } from './services/app-paths'
import { registerIpcHandlers, API_EVENT_CHANNEL } from './ipc/register'
import { createMainWindow, registerAppProtocol, registerAppSchemePrivileges, smokeLog } from './window'
import { createBuiltinTemplateRows } from '../shared/defaults'
import { findLegacyDatabase, migrateLegacyDatabase } from './db/legacy'
import { findExistingUserDataDirectory, findOldQuestionDatabases } from './services/user-data'

registerAppSchemePrivileges()

const smokeUserData =
  process.env.QUIZ_SMOKE === '1' ? fs.mkdtempSync(path.join(app.getPath('temp'), 'quiz-app-smoke-')) : null
if (smokeUserData) {
  app.setPath('userData', smokeUserData)
  console.info(`[smoke] isolated userData: ${smokeUserData}`)
} else {
  const adopted = findExistingUserDataDirectory(app.getPath('userData'), app.getPath('appData'))
  if (adopted) {
    app.setPath('userData', adopted)
    console.info(`[user-data] adopting existing data directory: ${adopted}`)
  }
}

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
  process.exit(0)
}

if (process.platform === 'win32') app.setAppUserModelId('quiz_generator')

let context: AppContext | null = null
let mainWindow: BrowserWindow | null = null
let disposed = false

function emitEvent(event: string, payload: unknown): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(API_EVENT_CHANNEL, { event, payload })
  }
}

function seedTemplates(ctx: AppContext): void {
  if (ctx.settings.get('templates_seeded') === '1') return
  if (ctx.templates.list().length === 0) {
    for (const template of createBuiltinTemplateRows()) {
      ctx.templates.create(template)
    }
  }
  ctx.settings.set('templates_seeded', '1')
}

function autoImportLegacy(ctx: AppContext): void {
  if (ctx.settings.get('legacy_migrated_at')) return
  const candidates = [
    path.join(ctx.paths.userData, 'questions.db'),
    ...findOldQuestionDatabases(app.getPath('appData')),
    path.join(path.dirname(app.getPath('exe')), 'questions.db'),
    path.join(process.cwd(), 'questions.db'),
    path.join(app.getAppPath(), 'server', 'questions.db'),
  ]
  const found = findLegacyDatabase(candidates)
  if (!found) return
  try {
    const result = migrateLegacyDatabase(ctx.database.db, found, ctx.paths.backupsDir, ctx.questions)
    ctx.settings.setJson('legacy_last_result', result)
    console.info(`[legacy] migrated ${result.migrated} questions from ${found}`)
  } catch (error) {
    console.error('[legacy] migration failed:', error)
    ctx.settings.setJson('legacy_last_error', { path: found, message: error instanceof Error ? error.message : String(error) })
  }
}

async function bootstrap(): Promise<void> {
  const paths = resolveAppPaths({
    isPackaged: app.isPackaged,
    userData: app.getPath('userData'),
    appRoot: path.join(__dirname, '..'),
    resourcesPath: process.resourcesPath,
    distElectronDir: __dirname,
  })

  context = createAppContext(paths, emitEvent)
  smokeLog(`context ready, database=${paths.databaseFile}`)
  seedTemplates(context)
  if (process.env.QUIZ_SMOKE !== '1') autoImportLegacy(context)
  registerIpcHandlers(context)
  registerAppProtocol(paths.rendererDir)
  const savedTheme = context.settings.get('app_theme') === 'light' ? 'light' : 'dark'
  mainWindow = createMainWindow(paths, savedTheme)

  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

app.whenReady().then(bootstrap).catch((error: unknown) => {
  console.error('Failed to start quiz-app-nuxt:', error)
  app.exit(1)
})

if (process.env.QUIZ_SMOKE === '1') {
  setTimeout(async () => {
    const window = mainWindow
    if (window && !window.isDestroyed()) {
      const sizes: [number, number][] = [
        [1440, 920],
        [1280, 800],
        [1100, 720],
      ]
      const themes = ['dark', 'light']
      const shots: [string, string][] = [
        ['home', '/'],
        ['questions', '/questions'],
        ['question-editor', '/questions/new'],
        ['exams', '/exams'],
        ['settings', '/settings'],
      ]
      for (const [width, height] of sizes) {
        window.setContentSize(width, height)
        await new Promise((resolve) => setTimeout(resolve, 250))
        const titlebarOverflow = await window.webContents.executeJavaScript(
          `(() => { const bar = document.querySelector('.topbar'); return bar ? bar.scrollWidth - bar.clientWidth : -1 })()`,
        )
        smokeLog(`titlebar overflow @${width}x${height}: ${String(titlebarOverflow)}`)
        for (const theme of themes) {
          await window.webContents.executeJavaScript(
            `document.documentElement.dataset.theme=${JSON.stringify(theme)}; try { localStorage.setItem('app_theme', ${JSON.stringify(theme)}) } catch (e) {}`,
          )
          await new Promise((resolve) => setTimeout(resolve, 150))
          for (const [name, route] of shots) {
            await window.webContents.executeJavaScript(
              `history.pushState(null, '', ${JSON.stringify(route)}); window.dispatchEvent(new PopStateEvent('popstate'))`,
            )
            await new Promise((resolve) => setTimeout(resolve, 550))
            const image = await window.webContents.capturePage()
            fs.writeFileSync(path.join(app.getPath('userData'), `smoke-${width}x${height}-${theme}-${name}.png`), image.toPNG())
          }
        }
      }
      await window.webContents.executeJavaScript(
        `document.documentElement.dataset.theme='dark'; try { localStorage.setItem('app_theme', 'dark') } catch (e) {}`,
      )
      window.setContentSize(1440, 920)
      smokeLog('captured UI matrix')

      const windowChecks = await window.webContents.executeJavaScript(`
        (async () => {
          const checks = {}
          checks.windowControls = document.querySelectorAll('.window-controls .window-control').length
          checks.titlebarHeight = document.querySelector('.topbar')?.getBoundingClientRect().height ?? null
          checks.scrollbarWidth = getComputedStyle(document.documentElement).scrollbarWidth
          checks.bodyOverflowX = document.documentElement.scrollWidth > document.documentElement.clientWidth
          const max = await window.api.invoke('window:toggle-maximize', undefined)
          checks.maximizedAfterToggle = max.ok ? max.data : 'ERR'
          await new Promise((r) => setTimeout(r, 350))
          checks.maxButtonLabel = document.querySelector('.window-controls .window-control:nth-child(2)')?.getAttribute('aria-label')
          const back = await window.api.invoke('window:toggle-maximize', undefined)
          checks.maximizedAfterRestore = back.ok ? back.data : 'ERR'
          const state = await window.api.invoke('window:is-maximized', undefined)
          checks.isMaximized = state.ok ? state.data : 'ERR'
          return JSON.stringify(checks)
        })()
      `)
      smokeLog(`window checks: ${String(windowChecks)}`)

      const mathUiCheck = await window.webContents.executeJavaScript(`
        (async () => {
          const created = await window.api.invoke('questions:create', {
            type: 'fill_blank',
            stem: { version: 1, blocks: [{ type: 'display_math', latex: '9999\\\\exponentialE\\\\pi' }] },
            options: [],
            answer: { kind: 'text', value: 'x' },
            explanation: null,
            tags: [],
            subjectId: null,
          })
          if (!created.ok) return 'create failed: ' + JSON.stringify(created.error)
          history.pushState(null, '', '/questions/' + created.data.id)
          window.dispatchEvent(new PopStateEvent('popstate'))
          await new Promise((r) => setTimeout(r, 900))
          const field = document.querySelector('math-field')
          field?.focus()
          await new Promise((r) => setTimeout(r, 500))
          const keyboardVisible = window.mathVirtualKeyboard?.visible ?? null
          const previewKatex = document.querySelectorAll('.math-preview .katex').length
          history.pushState(null, '', '/questions')
          window.dispatchEvent(new PopStateEvent('popstate'))
          await new Promise((r) => setTimeout(r, 800))
          document.querySelector('.question-row')?.click()
          await new Promise((r) => setTimeout(r, 600))
          const modal = document.querySelector('.modal-body')
          const result = JSON.stringify({
            mathFields: field ? 1 : 0,
            keyboardVisible,
            previewKatex,
            modalKatex: modal?.querySelectorAll('.katex').length ?? 0,
            mathErrors: modal?.querySelectorAll('.math-error-inline').length ?? 0,
            modalOpen: Boolean(modal),
          })
          document.querySelector('.modal-footer .btn')?.click()
          await window.api.invoke('questions:delete', { ids: [created.data.id] })
          await new Promise((r) => setTimeout(r, 300))
          history.pushState(null, '', '/settings')
          window.dispatchEvent(new PopStateEvent('popstate'))
          await new Promise((r) => setTimeout(r, 300))
          return result
        })()
      `)
      smokeLog(`math UI check: ${String(mathUiCheck)}`)

      await window.webContents.executeJavaScript(
        `history.pushState(null, '', '/questions/new'); window.dispatchEvent(new PopStateEvent('popstate'))`,
      )
      await new Promise((resolve) => setTimeout(resolve, 700))
      const editorImage = await window.webContents.capturePage()
      fs.writeFileSync(path.join(app.getPath('userData'), 'smoke-question-new.png'), editorImage.toPNG())
      await window.webContents.executeJavaScript(
        `history.pushState(null, '', '/settings'); window.dispatchEvent(new PopStateEvent('popstate'))`,
      )
      await new Promise((resolve) => setTimeout(resolve, 300))

      const e2e = await window.webContents.executeJavaScript(`
        (async () => {
          const created = await window.api.invoke('questions:create', {
            type: 'multiple_choice',
            stem: { version: 1, blocks: [{ type: 'text', text: 'smoke test question' }, { type: 'inline_math', latex: 'x^2+1' }] },
            options: [
              { id: 'a', content: { version: 1, blocks: [{ type: 'text', text: 'first' }] } },
              { id: 'b', content: { version: 1, blocks: [{ type: 'text', text: 'second' }] } }
            ],
            answer: { kind: 'choice', optionIds: ['b'] },
            explanation: null,
            tags: ['smoke'],
            subjectId: null
          })
          if (!created.ok) return 'create failed: ' + JSON.stringify(created.error)
          const listed = await window.api.invoke('questions:list', { search: 'smoke test' })
          const deleted = await window.api.invoke('questions:delete', { ids: [created.data.id] })
          const stats = await window.api.invoke('questions:stats', undefined)
          const width = 240, height = 90
          const pixels = new Uint8Array(width * height * 4).fill(255)
          for (let y = 20; y < 60; y += 1) {
            for (let x = 30; x < 200; x += 1) {
              const o = (y * width + x) * 4
              pixels[o] = 0; pixels[o + 1] = 0; pixels[o + 2] = 0; pixels[o + 3] = 255
            }
          }
          const ocr = await window.api.invoke('ocr:recognize', { taskId: 'smoke', width, height, pixels })
          return 'e2e ok: created=' + created.data.id + ' listed=' + (listed.ok ? listed.data.total : 'ERR') + ' deleted=' + (deleted.ok ? deleted.data.deleted : 'ERR') + ' total=' + (stats.ok ? stats.data.total : 'ERR') + ' ocr=' + (ocr.ok ? JSON.stringify(ocr.data.latex).slice(0, 80) : 'ERR ' + JSON.stringify(ocr.error).slice(0, 120))
        })()
      `)
      smokeLog(String(e2e))

      const examFlow = await window.webContents.executeJavaScript(`
        (async () => {
          const templates = await window.api.invoke('templates:list', undefined)
          const settings = templates.ok && templates.data[0] ? templates.data[0].settings : null
          if (!settings) return 'no template'
          const items = []
          for (let i = 1; i <= 3; i += 1) {
            items.push({
              questionId: null,
              points: 5,
              snapshot: {
                stem: { version: 1, blocks: [
                  { type: 'text', text: '第 ' + i + ' 題：化簡 ' },
                  { type: 'inline_math', latex: '\\\\frac{x^{2}-1}{x-1}' },
                  { type: 'text', text: ' 的值。' }
                ] },
                type: 'multiple_choice',
                options: [
                  { id: 'a', content: { version: 1, blocks: [{ type: 'text', text: 'x+1' }] } },
                  { id: 'b', content: { version: 1, blocks: [{ type: 'text', text: 'x-1' }] } },
                  { id: 'c', content: { version: 1, blocks: [{ type: 'display_math', latex: '\\\\sqrt{x+1}' }] } },
                  { id: 'd', content: { version: 1, blocks: [{ type: 'text', text: '1' }] } }
                ],
                answer: { kind: 'choice', optionIds: ['a'] }
              }
            })
          }
          const exam = await window.api.invoke('exams:create', { title: 'smoke exam', templateId: null, settings, items })
          if (!exam.ok) return 'exam create failed: ' + JSON.stringify(exam.error)
          return String(exam.data.id)
        })()
      `)
      smokeLog(`exam flow id: ${String(examFlow)}`)

      if (/^\d+$/.test(String(examFlow))) {
        await window.webContents.executeJavaScript(
          `history.pushState(null, '', '/exams/${String(examFlow)}'); window.dispatchEvent(new PopStateEvent('popstate'))`,
        )
        await new Promise((resolve) => setTimeout(resolve, 900))
        let image = await window.webContents.capturePage()
        fs.writeFileSync(path.join(app.getPath('userData'), 'smoke-exam-editor.png'), image.toPNG())

        await window.webContents.executeJavaScript(
          `[...document.querySelectorAll('button')].find((b) => b.textContent.includes('預覽與匯出'))?.click()`,
        )
        await new Promise((resolve) => setTimeout(resolve, 1400))
        image = await window.webContents.capturePage()
        fs.writeFileSync(path.join(app.getPath('userData'), 'smoke-exam-preview.png'), image.toPNG())
        const pageCount = await window.webContents.executeJavaScript(
          `document.querySelectorAll('.preview-page').length`,
        )
        smokeLog(`exam preview pages: ${String(pageCount)}`)
        await window.webContents.executeJavaScript(`window.api.invoke('exams:delete', { id: ${String(examFlow)} })`)
      }
    }
    smokeLog('smoke done, quitting')
    app.quit()
  }, Number(process.env.QUIZ_SMOKE_MS ?? 8000))
}

app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.focus()
  }
})

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0 && context) {
    const theme = context.settings.get('app_theme') === 'light' ? 'light' : 'dark'
    mainWindow = createMainWindow(context.paths, theme)
  }
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

app.on('before-quit', (event) => {
  console.log('[quit] before-quit', { disposed, hasContext: Boolean(context) })
  if (disposed || !context) return
  event.preventDefault()
  const ctx = context
  context = null
  void disposeAppContext(ctx).finally(() => {
    console.log('[quit] disposed, quitting again')
    disposed = true
    app.quit()
  })
})
