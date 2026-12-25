import { unloop } from '../text.ts'
import type { Part } from './models.ts'
import type { SpeechRequest, SpeechResponse } from './speech.worker.ts'

type Body = SpeechRequest extends infer R ? (R extends unknown ? Omit<R, 'id'> : never) : never
let worker: Worker | null = null
let seq = 0
const pending = new Map<number, { ok: (v: unknown) => void; no: (e: Error) => void }>()
let onProgress: (part: Part, v: number) => void = () => {}
const loaded = new Set<Part>()
/** Seconds of work for one second of speech on this computer. Measured, and kept up to date. */
let speed = 0.7
export const pace = () => speed

function stop(message: string) {
  pending.forEach((p) => p.no(new Error(message)))
  pending.clear()
  loaded.clear()
  worker?.terminate()
  worker = null
}
function ask<T>(body: Body): Promise<T> {
  if (!worker) {
    worker = new Worker(new URL('./speech.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (e: MessageEvent<SpeechResponse>) => {
      const m = e.data
      if ('progress' in m) {
        onProgress(m.progress.part, m.progress.value)
        return
      }
      const p = pending.get(m.id)
      pending.delete(m.id)
      if (m.ok) p?.ok(m.result)
      else p?.no(new Error(m.error))
    }
    worker.onerror = (e) => stop(e.message || 'The speech tools could not start.')
  }
  const id = ++seq
  return new Promise<T>((ok, no) => {
    pending.set(id, { ok: ok as (v: unknown) => void, no })
    worker!.postMessage({ ...body, id })
  })
}

export const speechReady = (p: Part) => loaded.has(p)
export async function loadSpeech(part: 'ears' | 'voice' | 'careful', progress: typeof onProgress) {
  onProgress = progress
  if (loaded.has(part)) {
    progress(part, 1)
    return
  }
  // Download it now, then let go of the memory until a correction is due.
  if (part === 'careful') {
    await careful(undefined)
    restCareful()
    loaded.add(part)
    return
  }
  const pace = await ask<number | undefined>({
    type: 'load',
    part,
    base: new URL(import.meta.env.BASE_URL, location.href).href,
  })
  if (part === 'voice' && pace) speed = pace
  loaded.add(part)
}
export const transcribe = (audio: Float32Array) => ask<string>({ type: 'transcribe', audio }).then(unloop)

let second: Worker | null = null
const waiting = new Map<number, { ok: (t: string) => void; no: (e: Error) => void }>()
function careful(audio: Float32Array | undefined): Promise<string> {
  if (!second) {
    second = new Worker(new URL('./careful.worker.ts', import.meta.url), { type: 'module' })
    second.onmessage = (e: MessageEvent<{ progress?: number; id: number; text?: string; error?: string }>) => {
      const m = e.data
      if (m.progress !== undefined) {
        onProgress('careful', m.progress)
        return
      }
      const p = waiting.get(m.id)
      waiting.delete(m.id)
      if (m.error) p?.no(new Error(m.error))
      else p?.ok(m.text ?? '')
    }
    second.onerror = () => restCareful()
  }
  const id = ++seq
  return new Promise((ok, no) => {
    waiting.set(id, { ok, no })
    second!.postMessage({ id, audio, base: new URL(import.meta.env.BASE_URL, location.href).href })
  })
}
export const transcribeCarefully = (audio: Float32Array) => careful(audio).then(unloop)
/** Ends the careful listener and frees its memory. It reloads from disk when needed. */
export function restCareful() {
  second?.terminate()
  second = null
  waiting.forEach((p) => p.no(new Error('Stopped')))
  waiting.clear()
}
export const soundsFinished = (audio: Float32Array) => ask<number>({ type: 'finished', audio })
export async function synthesize(text: string, voice: string) {
  const t0 = performance.now(),
    a = await ask<{ audio: Float32Array; rate: number }>({ type: 'speak', text, voice })
  speed = speed * 0.7 + ((performance.now() - t0) / 1000 / (a.audio.length / a.rate)) * 0.3
  return a
}
export const unloadSpeech = () => {
  restCareful()
  stop('Stopped')
}
