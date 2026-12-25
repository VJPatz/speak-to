import { createHash } from 'node:crypto'
import { readFileSync, statSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

const HEADERS = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' }

/** Enforced by the browser: this page can only contact itself and the model hosts. */
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval' blob:",
  "worker-src 'self' blob:",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "media-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
  "connect-src 'self' blob: data: https://huggingface.co https://*.huggingface.co https://*.hf.co https://raw.githubusercontent.com",
].join('; ')

function shell(): Plugin {
  let out = 'dist'
  return {
    name: 'speak-to-shell',
    apply: 'build',
    configResolved(c) {
      out = resolve(c.root, c.build.outDir)
    },
    transformIndexHtml: () => [
      { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' },
    ],
    // The library's copy is unused: the app loads the one in vendor/.
    generateBundle(_, bundle) {
      for (const f of Object.keys(bundle)) if (/ort-wasm.*\.wasm$/.test(f)) delete bundle[f]
    },
    writeBundle(_, bundle) {
      // Large runtime files are cached on first use instead of up front.
      const files = Object.values(bundle)
        .map((f) => f.fileName)
        .filter((f) => /\.(js|css|woff2|html)$/.test(f) && statSync(resolve(out, f)).size < 2_000_000)
      const version = createHash('sha256')
        .update(files.join())
        .update(readFileSync(resolve(out, 'index.html')))
        .digest('hex')
        .slice(0, 10)
      const sw = readFileSync('src/sw.js', 'utf8')
        .replace('__VERSION__', version)
        .replace(
          '__RUNTIME__',
          createHash('sha256').update(readFileSync('package-lock.json')).digest('hex').slice(0, 10),
        )
        .replace('/*__FILES__*/', files.map((f) => JSON.stringify(f)).join(','))
      writeFileSync(resolve(out, 'sw.js'), sw)
    },
  }
}

export default defineConfig({
  // Relative paths work at any address: user.github.io/speak-to, a custom domain, or another host.
  base: './',
  plugins: [react(), shell()],
  worker: { format: 'es' },
  build: { target: 'es2022', chunkSizeWarningLimit: 7000 },
  server: { headers: HEADERS },
  preview: { headers: {} },
})
