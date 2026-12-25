import type { WebWorkerMLCEngine } from '@mlc-ai/web-llm'
import type { Think } from '../agents/state.ts'
import { BRAIN, OLD_BRAINS } from './models.ts'

let engine: WebWorkerMLCEngine | null = null
let worker: Worker | null = null
let slow = 0
let noShapes = false
let onCrash: () => void = () => {}

export const brainReady = () => !!engine
export const whenBrainCrashes = (f: () => void) => {
  onCrash = f
}
/** Hears an `aloud` answer while it is being written, so the voice can start early. */
let onWriting: (soFar: string) => void = () => {}
export const whileWriting = (f: (soFar: string) => void) => {
  onWriting = f
}

/** Frees the space of models this app no longer uses. Looks only at what is stored here, so it works offline. */
async function dropOldBrains() {
  for (const name of await caches.keys())
    if (/webllm/i.test(name)) {
      const c = await caches.open(name)
      for (const r of await c.keys()) if (OLD_BRAINS.some((id) => r.url.includes(`/${id}/`))) await c.delete(r)
    }
}

export async function loadBrain(f16: boolean, progress: (v: number, settling: boolean) => void) {
  if (engine) {
    progress(1, false)
    return
  }
  const { CreateWebWorkerMLCEngine, prebuiltAppConfig } = await import('@mlc-ai/web-llm')
  const id = f16 ? BRAIN.f16 : BRAIN.f32
  await dropOldBrains().catch(() => {})
  worker = new Worker(new URL('./brain.worker.ts', import.meta.url), { type: 'module' })
  const died = new Promise<never>((_, no) => {
    worker!.onerror = (e) => no(new Error(e.message || 'The chat model could not start.'))
  })
  // Talks are short. A small context window saves graphics memory on every device.
  const appConfig = {
    ...prebuiltAppConfig,
    model_list: prebuiltAppConfig.model_list
      .filter((m) => m.model_id === id)
      .map((m) => ({ ...m, overrides: { ...m.overrides, context_window_size: 2048 } })),
  }
  try {
    const next = await Promise.race([
      CreateWebWorkerMLCEngine(worker, id, {
        appConfig,
        initProgressCallback: (p) =>
          progress(p.progress, p.progress > 0.97 || /shader|loading model from cache/i.test(p.text)),
      }),
      died,
    ])
    // One real answer proves the graphics chip can do it, and warms it up.
    await limit(
      next.chat.completions.create({ messages: [{ role: 'user', content: 'Say yes.' }], max_tokens: 2 }),
      60000,
    )
    engine = next
    slow = 0
  } catch (e) {
    unloadBrain()
    throw e
  }
}

/** Ending the worker returns its graphics memory at once. */
export function unloadBrain() {
  worker?.terminate()
  worker = null
  engine = null
}

class TooSlow extends Error {}
const limit = <T>(p: Promise<T>, ms: number) =>
  Promise.race([p, new Promise<never>((_, no) => setTimeout(() => no(new TooSlow('Too slow')), ms))])

/**
 * One request to the chat model. Never throws and never hangs: null tells the
 * agents to use their own rules. A lost graphics device ends the model for good.
 */
export const think: Think = async (system, messages, o = {}) => {
  const e = engine
  if (!e) return null
  const shape =
    o.schema && !noShapes ? { response_format: { type: 'json_object' as const, schema: JSON.stringify(o.schema) } } : {}
  try {
    const request = {
      messages: [{ role: 'system' as const, content: system }, ...messages],
      max_tokens: o.max ?? 60,
      temperature: o.temperature ?? 0.4,
      ...shape,
    }
    const write = async () => {
      if (!o.aloud)
        return (await e.chat.completions.create({ ...request, stream: false })).choices[0]?.message.content ?? null
      let text = ''
      for await (const part of await e.chat.completions.create({ ...request, stream: true })) {
        text += part.choices[0]?.delta.content ?? ''
        onWriting(text)
      }
      return text
    }
    const text = await limit(write(), 12000)
    slow = 0
    return text?.trim() ?? null
  } catch (err) {
    if (engine !== e) return null
    // If forcing JSON is the problem, ask without it. The answer is checked either way.
    if ('response_format' in shape && !(err instanceof TooSlow) && !/device|lost|dispos|memory/i.test(String(err))) {
      noShapes = true
      return think(system, messages, o)
    }
    if (err instanceof TooSlow && ++slow < 2) {
      void e.interruptGenerate()
      return null
    }
    unloadBrain()
    onCrash()
    return null
  }
}
