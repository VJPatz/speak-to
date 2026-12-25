// Copies runtime files into public/vendor, so the site never needs a CDN.
import { cpSync, mkdirSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'

const require = createRequire(import.meta.url)
const vad = dirname(require.resolve('@ricky0123/vad-web'))
const vadOrt = dirname(createRequire(join(vad, 'x.js')).resolve('onnxruntime-web/wasm'))
const tf = dirname(require.resolve('@huggingface/transformers'))
const ort = tf
const out = 'public/vendor'

rmSync(out, { recursive: true, force: true })
mkdirSync(`${out}/vad`, { recursive: true })
mkdirSync(`${out}/ort`, { recursive: true })
for (const f of ['silero_vad_v5.onnx', 'vad.worklet.bundle.min.js']) cpSync(join(vad, f), `${out}/vad/${f}`)
for (const f of ['ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm'])
  cpSync(join(vadOrt, f), `${out}/vad/${f}`)
for (const f of ['ort-wasm-simd-threaded.jsep.mjs', 'ort-wasm-simd-threaded.jsep.wasm'])
  cpSync(join(ort, f), `${out}/ort/${f}`)
console.log('Runtime files copied to', out)
