/// <reference lib="webworker" />
import { env, pipeline, type AutomaticSpeechRecognitionPipeline, type ProgressInfo } from '@huggingface/transformers'
import { CAREFUL } from './models.ts'
import { split } from './split.ts'

/** The careful listener lives in its own worker, so ending the worker gives all of its memory back. */
type Loader = (task: string, model: string, options: object) => Promise<AutomaticSpeechRecognitionPipeline>
let model: AutomaticSpeechRecognitionPipeline | null = null
let queue = Promise.resolve()
self.onmessage = (e: MessageEvent<{ id: number; base: string; audio?: Float32Array }>) => {
  queue = queue.then(async () => {
    const { id, base, audio } = e.data
    try {
      if (!model) {
        env.allowLocalModels = false
        env.backends.onnx.wasm!.wasmPaths = `${base}vendor/ort/`
        env.backends.onnx.wasm!.numThreads = self.crossOriginIsolated
          ? Math.max(1, Math.min(4, Math.floor(navigator.hardwareConcurrency / 3)))
          : 1
        let best = 0
        const sizes = new Map<string, [number, number]>()
        model = await (pipeline as unknown as Loader)('automatic-speech-recognition', CAREFUL.id, {
          device: 'wasm',
          dtype: 'q8',
          progress_callback: (p: ProgressInfo) => {
            if (p.status !== 'progress') return
            sizes.set(p.file, [p.loaded, p.total])
            let a = 0,
              b = 0
            for (const [x, y] of sizes.values()) {
              a += x
              b += y
            }
            if (b > 5e6) {
              best = Math.max(best, a / b)
              self.postMessage({ progress: best })
            }
          },
        })
      }
      const text: string[] = []
      for (const part of audio ? split(audio) : []) text.push(((await model(part)) as { text: string }).text.trim())
      self.postMessage({ id, text: text.join(' ') })
    } catch (err) {
      self.postMessage({ id, error: String(err) })
    }
  })
}
