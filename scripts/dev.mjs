import { spawn } from 'node:child_process'
import http from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const DEV_URL = 'http://localhost:3000'
const isWindows = process.platform === 'win32'

const children = []
let shuttingDown = false

function run(command, args, options = {}) {
  const child = spawn(command, args, {
    cwd: root,
    stdio: 'inherit',
    shell: isWindows,
    ...options,
  })
  children.push(child)
  child.on('exit', (code) => {
    if (!shuttingDown && code !== 0) shutdown(code ?? 1)
  })
  return child
}

function shutdown(code) {
  if (shuttingDown) return
  shuttingDown = true
  for (const child of children) {
    if (!child.killed) child.kill()
  }
  process.exit(code)
}

function waitForServer(url, timeoutMs) {
  const startedAt = Date.now()
  return new Promise((resolve, reject) => {
    const attempt = () => {
      const req = http.get(url, (res) => {
        res.resume()
        resolve()
      })
      req.on('error', () => {
        if (Date.now() - startedAt > timeoutMs) {
          reject(new Error(`Dev server did not start within ${timeoutMs}ms`))
          return
        }
        setTimeout(attempt, 300)
      })
      req.setTimeout(1000, () => req.destroy())
    }
    attempt()
  })
}

process.on('SIGINT', () => shutdown(0))
process.on('SIGTERM', () => shutdown(0))

run(process.execPath, ['scripts/build-electron.mjs'])

const nuxt = run('pnpm', ['exec', 'nuxt', 'dev'])

try {
  await waitForServer(DEV_URL, 120_000)
} catch (error) {
  console.error(String(error))
  shutdown(1)
}

const electronBinary = path.join(root, 'node_modules', 'electron', 'dist', isWindows ? 'electron.exe' : 'electron')
run(electronBinary, ['.'], { env: { ...process.env, VITE_DEV_SERVER_URL: DEV_URL } })

void nuxt
