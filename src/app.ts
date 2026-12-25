import { create } from 'zustand'
import type { Level, SkillId } from './curriculum.ts'
import { emptyMemory, type MemoryStore } from './agents/state.ts'
import { brainReady, loadBrain, unloadBrain, whenBrainCrashes } from './runtime/brain.ts'
import { PARTS_FOR, type Part, type Power } from './runtime/models.ts'
import { loadSpeech, speechReady, unloadSpeech } from './runtime/speech.ts'
import { DEFAULTS, eraseAll, loadAll, put, type SavedTalk, type Settings } from './runtime/store.ts'
import { keepRecordings } from './runtime/voice.ts'

export type View = 'home' | 'ready' | 'talk' | 'how' | 'progress'
/** What the next talk is: a skill, a level, and a situation (by title) or their own subject. */
export interface Session {
  skill: SkillId
  level: Level
  topic: string
  title: string
}
export interface Device {
  webgpu: boolean
  f16: boolean
  suggested: Power
  firefox: boolean
}
interface App {
  view: View
  booted: boolean
  memory: MemoryStore
  settings: Settings
  saved: SavedTalk | null
  device: Device | null
  session: Session | null
  /** Counts up, so a new talk really starts fresh. */ round: number
  typed: boolean
  resume: boolean
  loading: boolean
  /** The big model is moving to the graphics chip, which can freeze the screen for a moment. */ settling: boolean
  parts: Partial<Record<Part, number>>
  error: string | null
  notice: string | null
  offline: { done: number; all: number } | null
}
export const useApp = create<App>(() => ({
  view: 'home',
  booted: false,
  memory: emptyMemory(),
  settings: DEFAULTS,
  saved: null,
  device: null,
  session: null,
  round: 0,
  typed: false,
  resume: false,
  loading: false,
  settling: false,
  parts: {},
  error: null,
  notice: null,
  offline: null,
}))
const set = useApp.setState,
  get = useApp.getState

export async function boot() {
  const [data, device] = await Promise.all([loadAll().catch(() => null), checkDevice()])
  set({ ...(data ?? {}), device, booted: true })
  const back = sessionStorage.getItem('back')
  if (!back) return
  sessionStorage.removeItem('back')
  const { load, ...where } = JSON.parse(back) as Pick<App, 'view' | 'session'> & { load: boolean }
  set(where)
  if (load) void loadParts()
}

/** One silent reload, coming back to exactly the same place. */
function reload(load: boolean) {
  const { view, session } = get()
  sessionStorage.setItem('isolated', '1')
  sessionStorage.setItem('back', JSON.stringify({ view, session, load }))
  location.reload()
}
/** Asks the offline helper to save the app. Resolves when it has. */
function keepApp(): Promise<boolean> {
  const sw = navigator.serviceWorker?.controller
  if (!sw) return Promise.resolve(false)
  return new Promise((ok) => {
    const c = new MessageChannel()
    c.port1.onmessage = (e) => ok(!!e.data)
    sw.postMessage('keep', [c.port2])
  })
}
/** Called the moment the offline helper takes over, normally well within a second of the first visit. */
export function onControlled() {
  if (!crossOriginIsolated && !get().loading && get().view !== 'talk' && !sessionStorage.getItem('isolated'))
    reload(false)
}

/**
 * Speech needs an isolated page to use more than one processor thread, and the first
 * visit isn't isolated yet. Normally that is settled before anyone clicks anything.
 * This is the fallback for a slow first visit: one reload, then the download starts by itself.
 */
async function isolate(): Promise<boolean> {
  if (
    crossOriginIsolated ||
    !import.meta.env.PROD ||
    !('serviceWorker' in navigator) ||
    sessionStorage.getItem('isolated')
  )
    return false
  const ready = await Promise.race([
    navigator.serviceWorker.ready.then(() => true),
    new Promise<boolean>((r) => setTimeout(() => r(false), 15000)),
  ])
  if (!ready) return false
  reload(true)
  return true
}
export function go(view: View) {
  set({ view })
  window.scrollTo(0, 0)
}

async function checkDevice(): Promise<Device> {
  const n = navigator as { deviceMemory?: number }
  const mobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent),
    firefox = /Firefox/i.test(navigator.userAgent)
  let a: GPUAdapter | null = null
  try {
    a = (await navigator.gpu?.requestAdapter()) ?? null
  } catch {
    /* unsupported */
  }
  // Tested: Firefox loses the graphics device in the middle of a talk.
  const able = !!a && !mobile && !firefox && (n.deviceMemory ?? 8) >= 8 && a.limits.maxBufferSize >= 2 ** 30
  return { webgpu: !!a, f16: a?.features.has('shader-f16') ?? false, suggested: able ? 'full' : 'light', firefox }
}

export const power = (): Power => {
  const { settings, device } = get()
  return settings.power ?? (settings.crashed ? 'light' : (device?.suggested ?? 'light'))
}
export function saveSettings(s: Partial<Settings>) {
  set((a) => ({ settings: { ...a.settings, ...s } }))
  void put('settings', get().settings).catch(() => {})
}
export function saveMemory(m: MemoryStore) {
  set({ memory: m })
  void put('memory5', m).catch(() => {})
}
export function dropSaved() {
  set({ saved: null })
  void put('talk6', null).catch(() => {})
}
export async function eraseEverything() {
  await eraseAll()
  set({ memory: emptyMemory(), settings: DEFAULTS, saved: null })
}

/** It can hear, so a talk is possible. */
export const canTalk = () => speechReady('ears')
/** Starting early would mean the big model freezing the screen in the middle of a talk. */
export const allReady = () => canTalk() && (power() === 'light' || brainReady() || !get().loading)

let loadId = 0
/** Loads one model at a time, so memory never peaks. */
export async function loadParts() {
  if (get().loading) return
  const mine = ++loadId
  const want = PARTS_FOR[power()]
  set({
    loading: true,
    error: null,
    parts: Object.fromEntries(want.map((p) => [p, speechReady(p) || (p === 'brain' && brainReady()) ? 1 : 0])),
  })
  if (await isolate()) return
  void navigator.storage?.persist?.()
  // “Ready to use offline” is only true once the app itself is saved too.
  void keepApp().then((ok) =>
    keepRecordings((done, all) => set({ offline: { done: ok ? done : Math.min(done, all - 1), all } })),
  )
  const step = (p: Part, v: number) => {
    if (mine === loadId) set((a) => ({ parts: { ...a.parts, [p]: v } }))
  }
  try {
    for (const p of want) {
      if (p === 'brain') {
        try {
          await loadBrain(get().device?.f16 ?? false, (v, settling) => {
            step('brain', Math.min(v, 0.99))
            if (settling !== get().settling && mine === loadId) set({ settling })
          })
        } catch (e) {
          if (mine !== loadId) return
          if (!navigator.onLine || /fetch|network/i.test(String(e))) throw e
          saveSettings({ crashed: true })
          set({
            notice:
              'This computer could not start the conversation model, so the light coach is on. Closing other tabs can help.',
          })
          continue
        }
      } else await loadSpeech(p, step)
      if (mine !== loadId) return
      step(p, 1)
    }
    if (want.includes('brain') && brainReady()) saveSettings({ crashed: false })
  } catch (e) {
    if (mine !== loadId) return
    const raw = e instanceof Error ? e.message : String(e)
    set({
      error:
        !navigator.onLine || /fetch|network|load failed/i.test(raw)
          ? 'The download stopped. Check your connection and try again. Finished parts are kept.'
          : /quota/i.test(raw)
            ? 'There is not enough free disk space.'
            : /memory|allocation/i.test(raw)
              ? 'Your computer ran out of memory. Close other tabs, or choose the light coach.'
              : raw,
    })
  } finally {
    if (mine === loadId) set({ loading: false, settling: false })
  }
}
export function unloadParts() {
  loadId++
  unloadBrain()
  unloadSpeech()
  set({ loading: false, parts: {}, error: null })
}

whenBrainCrashes(() => {
  saveSettings({ crashed: true })
  set((a) => ({
    parts: { ...a.parts, brain: 0 },
    notice:
      'The full coach stopped, probably because the graphics chip ran out of memory. The light coach has taken over, and nothing is lost.',
  }))
})
// Give graphics memory back when the tab has been hidden for a while.
let hidden = 0
if (typeof document !== 'undefined')
  document.addEventListener('visibilitychange', () => {
    clearTimeout(hidden)
    if (document.hidden)
      hidden = window.setTimeout(() => {
        if (get().view !== 'talk' && !get().loading) {
          unloadBrain()
          set({ parts: {} })
        }
      }, 5 * 60000)
  })
