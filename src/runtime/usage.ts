import { brainReady } from './brain.ts'
import { PARTS, type Part } from './models.ts'
import { speechReady } from './speech.ts'

export interface Usage {
  /** MB in the browser's storage. */ disk: number | null
  /** MB in this page and its workers. */ memory: number
  measured: boolean
  /** MB on the graphics chip. */ graphics: number
}

/**
 * What the app is using right now: an estimate at once, then the browser's own
 * measurement, which can take many seconds. Browsers don't tell pages how much
 * graphics memory they hold, so that part is the size of the model and its working space.
 */
export async function usage(show: (u: Usage) => void): Promise<void> {
  const disk =
    (await navigator.storage
      ?.estimate?.()
      .then((e) => Math.round((e.usage ?? 0) / 1e6))
      .catch(() => null)) ?? null
  const loaded = (['ears', 'voice'] as Part[]).filter(speechReady).reduce((n, p) => n + PARTS[p].mb, 0)
  const now = {
    disk,
    memory: Math.round(60 + loaded * 1.6),
    measured: false,
    graphics: brainReady() ? Math.round(PARTS.brain.mb * 1.15) : 0,
  }
  show(now)
  const measure = (performance as { measureUserAgentSpecificMemory?: () => Promise<{ bytes: number }> })
    .measureUserAgentSpecificMemory
  if (!crossOriginIsolated || !measure) return
  const exact = await measure.call(performance).catch(() => null)
  if (exact) show({ ...now, memory: Math.round(exact.bytes / 1e6), measured: true })
}
