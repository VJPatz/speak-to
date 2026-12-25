/*
 * Two jobs: make the app work offline, and add the isolation headers that
 * GitHub Pages cannot send (needed for multi-threaded speech models).
 */
const VERSION = 'speak-to-app-__VERSION__'
const RUNTIME = 'speak-to-runtime-__RUNTIME__'
const FILES = [/*__FILES__*/]

self.addEventListener('install', (e) => {
  // On the very first visit, take over at once: the page needs the headers below before anyone clicks.
  e.waitUntil(self.registration.active ? keep().then(() => self.skipWaiting()) : self.skipWaiting())
})
const keep = async () => {
  const c = await caches.open(VERSION),
    have = new Set((await c.keys()).map((r) => r.url))
  const todo = ['./', ...FILES].filter((f) => !have.has(new URL(f, self.registration.scope).href))
  if (todo.length) await c.addAll(todo)
}
self.addEventListener('message', (e) => {
  if (e.data === 'keep')
    e.waitUntil(
      keep().then(
        () => e.ports[0]?.postMessage(true),
        () => e.ports[0]?.postMessage(false),
      ),
    )
})
self.addEventListener('activate', (e) => {
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys())
        if (/^speak-to-/.test(k) && k !== VERSION && k !== RUNTIME) await caches.delete(k)
      await self.clients.claim()
    })(),
  )
})

const isolate = (r) => {
  if (!r || r.status === 0 || r.type === 'opaque') return r
  const h = new Headers(r.headers)
  h.set('Cross-Origin-Opener-Policy', 'same-origin')
  h.set('Cross-Origin-Embedder-Policy', 'require-corp')
  return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h })
}

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  // Model downloads are cached by the model libraries, not here.
  if (e.request.method !== 'GET' || url.origin !== location.origin) return
  e.respondWith(
    (async () => {
      if (e.request.mode === 'navigate') {
        try {
          const r = await fetch(e.request)
          if (r.ok) (await caches.open(VERSION)).put('./', r.clone())
          return isolate(r)
        } catch {
          return isolate(await caches.match('./'))
        }
      }
      const hit = await caches.match(e.request, { ignoreSearch: true })
      if (hit) return isolate(hit)
      const r = await fetch(e.request)
      if (r.status === 200) {
        const copy = r.clone()
        e.waitUntil(
          caches
            .open(/\/(vendor|voice|models)\//.test(url.pathname) ? RUNTIME : VERSION)
            .then((c) => c.put(e.request, copy)),
        )
      }
      return isolate(r)
    })(),
  )
})
