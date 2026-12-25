import { allLines, isRecorded, lineId, VOICES, type Speaker } from '../curriculum.ts'
import { sentences, tokens } from '../text.ts'
import { pace, speechReady, synthesize } from './speech.ts'

/*
 * Two people, two voices, always the same ones. Known lines are recordings, so they
 * start at once. New lines are made here by the same voices. The computer's own
 * voices are never used: a partner who changes voice halfway is not a person.
 */
let player: HTMLAudioElement | null = null
let halt: (() => void) | null = null
/** Goes up whenever speech is stopped, so late clips stay silent. */
let run = 0

/** Call from a click, so browsers allow sound later. */
export function unlockAudio() {
  player ??= new Audio()
  if (!player.src) {
    player.src = URL.createObjectURL(wav(new Float32Array(240), 24000))
    void player.play().catch(() => {})
  }
}

export function wav(audio: Float32Array, rate: number) {
  const v = new DataView(new ArrayBuffer(44 + audio.length * 2))
  const text = (o: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i))
  }
  text(0, 'RIFF')
  v.setUint32(4, 36 + audio.length * 2, true)
  text(8, 'WAVEfmt ')
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true)
  v.setUint16(22, 1, true)
  v.setUint32(24, rate, true)
  v.setUint32(28, rate * 2, true)
  v.setUint16(32, 2, true)
  v.setUint16(34, 16, true)
  text(36, 'data')
  v.setUint32(40, audio.length * 2, true)
  for (let i = 0; i < audio.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, audio[i]!)) * 32767, true)
  return new Blob([v], { type: 'audio/wav' })
}

export const recording = (by: string, text: string) => `${import.meta.env.BASE_URL}voice/${lineId({ by, text })}.mp3`

/** Saves every recording for offline use: a few at a time, with retries. Returns how many are safe. */
export async function keepRecordings(progress: (done: number, all: number) => void): Promise<boolean> {
  const all = allLines()
  let todo = [...all],
    done = 0
  for (let pass = 0; pass < 3 && todo.length; pass++) {
    const failed: typeof all = []
    const next = async () => {
      for (let t = todo.shift(); t; t = todo.shift()) {
        const ok = await fetch(recording(t.by, t.text))
          .then(async (r) => r.ok && !!(await r.arrayBuffer()))
          .catch(() => false)
        if (ok) progress(++done, all.length)
        else failed.push(t)
      }
    }
    await Promise.all([next(), next(), next(), next()])
    todo = failed
    if (todo.length) await new Promise((r) => setTimeout(r, 1500 * (pass + 1)))
  }
  return !todo.length
}

/** A piece takes about this many seconds to say. */
const lasts = (text: string) => 0.35 + tokens(text).length * 0.36

/** Cuts a reply into pieces, so the first can play while the rest is prepared. Long sentences are cut at a comma, where a voice pauses anyway. */
export function pieces(by: Speaker, text: string): string[] {
  if (isRecorded(by, text)) return [text]
  const out: string[] = []
  for (const s of sentences(text)) {
    // The first piece is what they wait for, so it is kept shorter.
    const parts =
      tokens(s).length > (out.length ? 13 : 9) ? (s.match(/[^,;:]+[,;:]*\s*/g)?.map((x) => x.trim()) ?? [s]) : [s]
    let first = true
    for (const p of parts) {
      const joins = out.length && (tokens(out.at(-1)!).length < 4 || (!first && tokens(p).length < 4))
      if (joins) out[out.length - 1] += ` ${p}`
      else out.push(p)
      first = false
    }
  }
  return out
}

/** People stop for this long between two thoughts, so a gap here sounds natural. In seconds. */
const BREAK = 0.5
/** On a slow computer the words appear before the voice does. In milliseconds. */
const PATIENCE = 1500

/** Can the voice start now without running dry later? `ready` pieces are done, the rest still has to be made while these play. */
export function canStart(all: string[], ready: number, rate: number, speed = 1): boolean {
  let made = 0,
    played = all.slice(0, ready).reduce((n, p) => n + lasts(p) / speed, 0)
  if (!ready) return false
  for (const p of all.slice(ready)) {
    made += lasts(p) * rate
    if (made > played + BREAK) return false
    played += lasts(p) / speed
  }
  return true
}

/** Pieces that are already being made, because they will probably be needed. */
const early = new Map<string, Promise<Blob | null>>()
/** Starts on a line before its turn to be spoken. */
export function prepare(by: Speaker, text: string, onlyFirst = false) {
  for (const p of onlyFirst ? pieces(by, text).slice(0, 1) : pieces(by, text)) {
    const key = `${by}|${p}`
    if (early.has(key) || (!isRecorded(by, p) && !speechReady('voice'))) continue
    if (early.size > 5) early.delete(early.keys().next().value!)
    early.set(key, make(by, p))
  }
}
function clip(by: Speaker, text: string): Promise<Blob | null> {
  const key = `${by}|${text}`,
    ready = early.get(key)
  early.delete(key)
  return ready ?? make(by, text)
}
async function make(by: Speaker, text: string): Promise<Blob | null> {
  try {
    if (isRecorded(by, text)) {
      const r = await fetch(recording(by, text))
      if (r.ok) return await r.blob()
    }
    if (speechReady('voice')) {
      const a = await synthesize(text, VOICES[by])
      return wav(a.audio, a.rate)
    }
  } catch {
    /* the caption still shows it */
  }
  return null
}

function playBlob(b: Blob, speed: number, onStart?: () => void): Promise<void> {
  const src = URL.createObjectURL(b)
  return new Promise<void>((done) => {
    const p = (player ??= new Audio())
    const end = () => {
      URL.revokeObjectURL(src)
      halt = null
      done()
    }
    halt = () => {
      p.pause()
      end()
    }
    p.onended = end
    p.onerror = end
    p.src = src
    p.playbackRate = speed
    p.play().then(onStart).catch(end)
  })
}

/** Says a line. Resolves true if it reached the end. Never rejects. `onWords` hears how much of the text has been reached. */
export async function say(
  by: Speaker,
  text: string,
  speed: number,
  o: { onStart?: () => void; onWords?: (text: string) => void } = {},
): Promise<boolean> {
  hush()
  const mine = ++run,
    parts = pieces(by, text)
  // Everything is asked for at once and made in order, so there is always more on the way.
  let ready = 0,
    wake = () => {}
  const clips = parts.map((p) =>
    clip(by, p).then((b) => {
      ready++
      wake()
      return b
    }),
  )
  let ahead = false
  const peek = setTimeout(() => {
    if (mine !== run) return
    ahead = true
    o.onWords?.(text)
  }, PATIENCE)
  while (ready < parts.length && !canStart(parts, ready, pace(), speed)) {
    await new Promise<void>((r) => {
      wake = r
    })
    if (mine !== run) {
      clearTimeout(peek)
      return false
    }
  }
  let started = false,
    shown = ''
  for (const [i, p] of parts.entries()) {
    const b = await clips[i]!
    if (mine !== run) return false
    const start = () => {
      clearTimeout(peek)
      shown += (shown ? ' ' : '') + p
      if (!ahead) o.onWords?.(shown)
      if (!started) {
        started = true
        o.onStart?.()
      }
    }
    if (b) await playBlob(b, speed, start)
    else {
      start()
      // Without a voice, leave time to read.
      await new Promise<void>((r) => {
        const t = setTimeout(r, Math.min(3500, 500 + p.length * 30))
        halt = () => {
          clearTimeout(t)
          r()
        }
      })
    }
    if (mine !== run) return false
  }
  return true
}
/** Plays the learner's own recording, or part of the sample talk. */
export async function playSound(b: Blob, speed = 1) {
  hush()
  const mine = ++run
  await playBlob(b, speed)
  return mine === run
}
export function hush() {
  run++
  halt?.()
  halt = null
}
