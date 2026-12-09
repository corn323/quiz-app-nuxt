import { build } from 'esbuild'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const outDir = path.join(root, '.ocr-bench')
fs.mkdirSync(outDir, { recursive: true })
const outfile = path.join(outDir, 'worker-smoke.cjs')

await build({
  absWorkingDir: root,
  entryPoints: ['scripts/ocr-worker-smoke.ts'],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node24',
  outfile,
  external: ['electron', 'onnxruntime-node', 'onnxruntime-node/*'],
  logLevel: 'warning',
})

const electronBinary = path.join(root, 'node_modules', 'electron', 'dist', process.platform === 'win32' ? 'electron.exe' : 'electron')
const result = spawnSync(electronBinary, [outfile], { cwd: root, stdio: 'inherit' })
process.exit(result.status ?? 1)
