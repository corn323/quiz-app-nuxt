import fs from 'node:fs'
import path from 'node:path'
import { BrowserWindow, app, protocol, shell } from 'electron'
import type { AppPaths } from './services/app-paths'
import { API_EVENT_CHANNEL } from './ipc/register'

export function smokeLog(message: string): void {
  if (process.env.QUIZ_SMOKE !== '1') return
  try {
    fs.appendFileSync(path.join(app.getPath('userData'), 'smoke.log'), `${new Date().toISOString()} ${message}\n`)
  } catch {
    // diagnostics only
  }
}

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.wasm': 'application/wasm',
  '.webp': 'image/webp',
  '.map': 'application/json',
}

export const APP_SCHEME = 'app'
export const APP_HOST = 'quiz-app'
export const APP_ENTRY_URL = `${APP_SCHEME}://${APP_HOST}/`

export function registerAppSchemePrivileges(): void {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: APP_SCHEME,
      privileges: {
        standard: true,
        secure: true,
        supportFetchAPI: true,
        corsEnabled: true,
        stream: true,
      },
    },
  ])
}

export function registerAppProtocol(rendererDir: string): void {
  protocol.handle(APP_SCHEME, (request) => {
    const url = new URL(request.url)
    let pathname = decodeURIComponent(url.pathname)
    if (pathname === '/' || pathname === '') pathname = '/index.html'

    const resolved = path.normalize(path.join(rendererDir, pathname))
    const indexFile = path.join(rendererDir, 'index.html')

    if (!resolved.startsWith(path.normalize(rendererDir))) {
      return new Response('Forbidden', { status: 403 })
    }

    const target = fs.existsSync(resolved) && fs.statSync(resolved).isFile() ? resolved : indexFile
    if (!fs.existsSync(target)) return new Response('Not Found', { status: 404 })

    const extension = path.extname(target).toLowerCase()
    return new Response(fs.readFileSync(target), {
      headers: { 'content-type': MIME_TYPES[extension] ?? 'application/octet-stream' },
    })
  })
}

export interface WindowState {
  window: BrowserWindow
}

export function createMainWindow(paths: AppPaths, theme: 'dark' | 'light' = 'dark'): BrowserWindow {
  const isMac = process.platform === 'darwin'
  const window = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1100,
    minHeight: 720,
    title: 'quiz-app-nuxt',
    backgroundColor: theme === 'light' ? '#e9e8e1' : '#252c28',
    autoHideMenuBar: true,
    show: false,
    // The renderer draws the whole title bar (navigation + window controls).
    // macOS keeps its native traffic lights over a hidden title bar, Windows
    // and Linux use a fully frameless window.
    ...(isMac
      ? { titleBarStyle: 'hidden' as const, trafficLightPosition: { x: 14, y: 15 } }
      : { frame: false }),
    webPreferences: {
      preload: paths.preloadScript,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      spellcheck: false,
    },
  })

  window.once('ready-to-show', () => window.show())

  const sendMaximizedState = (): void => {
    if (window.isDestroyed()) return
    window.webContents.send(API_EVENT_CHANNEL, { event: 'window:maximized', payload: window.isMaximized() })
  }
  window.on('maximize', sendMaximizedState)
  window.on('unmaximize', sendMaximizedState)


  if (process.env.QUIZ_SMOKE === '1') {
    window.webContents.on('did-finish-load', () => smokeLog(`renderer loaded: ${window.webContents.getURL()}`))
    window.webContents.on('console-message', (event) => {
      smokeLog(`[renderer] ${event.message} (${event.sourceId}:${event.lineNumber})`)
    })
    window.webContents.on('did-fail-load', (_event, code, description) => {
      smokeLog(`[renderer] load failed: ${code} ${description}`)
    })
    window.webContents.on('render-process-gone', (_event, details) => {
      smokeLog(`[renderer] process gone: ${details.reason}`)
    })
  }

  window.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https:') || url.startsWith('http:')) void shell.openExternal(url)
    return { action: 'deny' }
  })

  window.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(APP_ENTRY_URL) && !url.startsWith('http://localhost')) {
      event.preventDefault()
    }
  })

  const devServerUrl = process.env.VITE_DEV_SERVER_URL
  const themeQuery = `theme=${theme}`
  if (devServerUrl) {
    void window.loadURL(`${devServerUrl}${devServerUrl.includes('?') ? '&' : '?'}${themeQuery}`)
    if (process.env.QUIZ_DEVTOOLS === '1') window.webContents.openDevTools({ mode: 'detach' })
  } else {
    void window.loadURL(`${APP_ENTRY_URL}?${themeQuery}`)
  }

  return window
}
