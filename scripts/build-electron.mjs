import { build } from 'esbuild'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const watch = process.argv.includes('--watch')

const common = {
  absWorkingDir: root,
  bundle: true,
  platform: 'node',
  target: 'node24',
  format: 'cjs',
  sourcemap: watch ? 'inline' : false,
  minify: !watch,
  logLevel: 'info',
}

const targets = [
  {
    entryPoints: ['electron/main.ts'],
    outfile: 'dist-electron/main.cjs',
    external: ['electron'],
  },
  {
    entryPoints: ['electron/preload.ts'],
    outfile: 'dist-electron/preload.cjs',
    external: ['electron'],
  },
  {
    entryPoints: ['electron/ocr/worker.ts'],
    outfile: 'dist-electron/ocr-worker.cjs',
    external: ['onnxruntime-node', 'onnxruntime-node/*'],
  },
]

for (const target of targets) {
  await build({ ...common, ...target })
}
