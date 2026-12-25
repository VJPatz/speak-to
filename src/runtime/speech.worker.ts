/// <reference lib="webworker" />
import {
  env,
  pipeline,
  WhisperFeatureExtractor,
  type AutomaticSpeechRecognitionPipeline,
  type ProgressInfo,
} from '@huggingface/transformers'
import * as ort from 'onnxruntime-web'
import type { KokoroTTS } from 'kokoro-js'
import { split } from './split.ts'
import { EARS, VOICE, type Part } from './models.ts'

export type SpeechRequest = { id: number } & (
  | { type: 'load'; part: 'ears' | 'voice'; base: string }
  | { type: 'transcribe' | 'finished'; audio: Float32Array }
  | { type: 'speak'; text: string; voice: string }
)
export type SpeechResponse =
  | { id: number; ok: true; result?: unknown }
  | { id: number; ok: false; error: string }
  | { progress: { part: Part; value: number } }

/** The library's own overloads are too large for the type checker. */
type Loader = (task: string, model: string, options: object) => Promise<AutomaticSpeechRecognitionPipeline>
const loadPipeline = pipeline as unknown as Loader
const post = (m: SpeechResponse, t: Transferable[] = []) =>
  (self as unknown as DedicatedWorkerGlobalScope).postMessage(m, t)

let ears: AutomaticSpeechRecognitionPipeline | null = null
let tts: KokoroTTS | null = null
let turn: ort.InferenceSession | null = null

/** Overall progress across a model's files, weighted by size. */
function tracker(part: Part) {
  const files = new Map<string, [number, number]>()
  let best = 0
  return (p: ProgressInfo) => {
    if (p.status !== 'progress') return
    files.set(p.file, [p.loaded, p.total])
    let a = 0,
      b = 0
    for (const [x, y] of files.values()) {
      a += x
      b += y
    }
    if (b > 5e6) {
      best = Math.max(best, a / b)
      post({ progress: { part, value: best } })
    }
  }
}

async function load(part: Part, base: string): Promise<number | undefined> {
  env.allowLocalModels = false
  // A third of the processor at most, so the rest of the computer stays responsive.
  const numThreads = self.crossOriginIsolated
    ? Math.max(1, Math.min(4, Math.floor(navigator.hardwareConcurrency / 3)))
    : 1
  for (const wasm of [env.backends.onnx.wasm!, ort.env.wasm]) {
    wasm.wasmPaths = `${base}vendor/ort/`
    wasm.numThreads = numThreads
  }
  const options = { device: 'wasm', dtype: 'q8', progress_callback: tracker(part) } as const
  if (part === 'ears') {
    turn ??= await ort.InferenceSession.create(`${base}models/smart-turn-v3.2-cpu.onnx`, {
      executionProviders: ['wasm'],
    })
    if (!ears) {
      ears = await loadPipeline('automatic-speech-recognition', EARS.id, options)
      await ears(new Float32Array(16000))
    }
  } else {
    if (!tts) {
      const { KokoroTTS: K } = await import('kokoro-js')
      tts = await K.from_pretrained(VOICE.id, options)
      await tts.generate('Hi.', { voice: VOICE.name as 'af_heart' })
    }
    const t0 = performance.now()
    const a = await tts.generate('Okay, what happened after that?', { voice: VOICE.name as 'af_heart' })
    return (performance.now() - t0) / 1000 / (a.audio.length / a.sampling_rate)
  }
  return undefined
}

const SPAN = 8 * 16000
const mel = new WhisperFeatureExtractor({
  feature_size: 80,
  sampling_rate: 16000,
  hop_length: 160,
  chunk_length: 8,
  n_fft: 400,
  n_samples: SPAN,
  nb_max_frames: 800,
})

/** Smart Turn: the chance, from the sound alone, that the speaker has finished. */
async function finished(audio: Float32Array): Promise<number> {
  const tail = audio.length > SPAN ? audio.subarray(audio.length - SPAN) : audio
  const x = new Float32Array(SPAN)
  x.set(tail, SPAN - tail.length)
  let mean = 0
  for (const v of x) mean += v / SPAN
  let variance = 0
  for (const v of x) variance += (v - mean) ** 2 / SPAN
  const sd = Math.sqrt(variance + 1e-7)
  for (let i = 0; i < SPAN; i++) x[i] = (x[i]! - mean) / sd
  const { input_features } = await mel._call(x)
  const out = await turn!.run({
    input_features: new ort.Tensor('float32', input_features.data as Float32Array, input_features.dims),
  })
  return (out.logits!.data as Float32Array)[0]!
}

async function handle(m: SpeechRequest) {
  try {
    if (m.type === 'load') {
      const result = await load(m.part, m.base)
      post({ progress: { part: m.part, value: 1 } })
      post({ id: m.id, ok: true, result })
    } else if (m.type === 'finished') post({ id: m.id, ok: true, result: await finished(m.audio) })
    else if (m.type === 'speak') {
      const a = await tts!.generate(m.text, { voice: m.voice as 'af_heart' })
      const audio = a.audio as Float32Array
      post({ id: m.id, ok: true, result: { audio, rate: a.sampling_rate } }, [audio.buffer])
    } else {
      const text: string[] = []
      for (const part of split(m.audio))
        text.push(
          (
            (await ears!(part, { max_new_tokens: Math.ceil((part.length / 16000) * 7) + 6 } as never)) as {
              text: string
            }
          ).text.trim(),
        )
      post({ id: m.id, ok: true, result: text.join(' ') })
    }
  } catch (e) {
    post({ id: m.id, ok: false, error: e instanceof Error ? e.message : String(e) })
  }
}

// One job at a time, because the models share the processor.
let queue: Promise<void> = Promise.resolve()
self.onmessage = (e: MessageEvent<SpeechRequest>) => {
  queue = queue.then(() => handle(e.data))
}
