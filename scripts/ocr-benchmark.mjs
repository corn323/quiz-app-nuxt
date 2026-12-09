import { build } from 'esbuild'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const outDir = path.join(root, '.ocr-bench')
fs.mkdirSync(outDir, { recursive: true })
const outfile = path.join(outDir, 'bench.cjs')

await build({
  absWorkingDir: root,
  entryPoints: ['scripts/ocr-bench-entry.ts'],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node24',
  outfile,
  external: ['onnxruntime-node', 'onnxruntime-node/*', 'sharp'],
  logLevel: 'warning',
})

const result = spawnSync(process.execPath, [outfile], { cwd: root, stdio: 'inherit' })
process.exit(result.status ?? 1)
