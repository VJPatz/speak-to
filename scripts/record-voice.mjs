// Records every prepared line and the examples, with the voices the app uses live.
// Files are named after who speaks and the exact words, so an old recording can never play for new text.
// Run it after changing any line. Needs ffmpeg and internet.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs'
import { allLines, lineId, SKILLS, VOICES } from '../src/curriculum.ts'

const { env } = await import('../node_modules/@huggingface/transformers/dist/transformers.node.mjs')
if (process.env.MODELS) {
  env.localModelPath = process.env.MODELS
  env.allowRemoteModels = false
}
const { KokoroTTS } = await import('../node_modules/kokoro-js/dist/kokoro.js')
const out = 'public/voice'
mkdirSync(out, { recursive: true })
const wanted = new Map(allLines().map((l) => [`${lineId(l)}.mp3`, { text: l.text, voice: VOICES[l.by] }]))
if (wanted.size !== allLines().length) throw new Error('Two lines share a file name')
// The learner in the examples has a voice of their own.
for (const k of Object.values(SKILLS))
  for (const text of [k.weak, k.strong]) wanted.set(`${lineId({ by: 'you', text })}.mp3`, { text, voice: 'am_puck' })
for (const f of readdirSync(out)) if (!wanted.has(f)) rmSync(`${out}/${f}`)
const todo = [...wanted].filter(([f]) => !existsSync(`${out}/${f}`))
if (todo.length) {
  const tts = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', {
    dtype: process.env.MODELS ? 'q8' : 'fp32',
    device: 'cpu',
  })
  for (const [f, l] of todo) {
    const a = await tts.generate(l.text, { voice: l.voice })
    execFileSync(
      'ffmpeg',
      [
        '-v',
        'error',
        '-y',
        '-f',
        'f32le',
        '-ar',
        String(a.sampling_rate),
        '-ac',
        '1',
        '-i',
        '-',
        '-b:a',
        '48k',
        `${out}/${f}`,
      ],
      { input: Buffer.from(a.audio.buffer, a.audio.byteOffset, a.audio.byteLength) },
    )
  }
}
console.log(`${wanted.size} recordings, ${todo.length} new`)
process.exit(0)
