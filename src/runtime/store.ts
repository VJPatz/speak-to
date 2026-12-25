import type { SkillId } from '../curriculum.ts'
import type { MemorySaver } from '@langchain/langgraph/web'
import { openDB } from 'idb'
import { emptyMemory, type MemoryStore } from '../agents/state.ts'
import type { Power } from './models.ts'

export interface Settings {
  power: Power | null
  speed: number
  crashed: boolean
}
export const DEFAULTS: Settings = { power: null, speed: 1, crashed: false }

// A name of its own, because every project on one github.io address shares storage.
const db = () =>
  openDB('speak-to', 1, {
    upgrade(d) {
      d.createObjectStore('kv')
    },
  })
async function get<T>(key: string): Promise<T | undefined> {
  const d = await db()
  const v = await d.get('kv', key)
  d.close()
  return v as T | undefined
}
export async function put(key: 'memory5' | 'settings' | 'talk6', v: unknown) {
  const d = await db()
  await d.put('kv', v, key)
  d.close()
}

export interface SavedTalk {
  thread: string
  skill: SkillId
  title: string
  storage: MemorySaver['storage']
  writes: MemorySaver['writes']
}
export async function loadAll() {
  const [memory, settings, talk] = await Promise.all([
    get<MemoryStore>('memory5'),
    get<Settings>('settings'),
    get<SavedTalk | null>('talk6'),
  ])
  // Language habits from before the rebuild still count. Old talks don't fit the new shape.
  const old = memory ? null : await get<MemoryStore>('memory4')
  const kept = old ? { about: old.about, minutes: old.minutes, turnSec: old.turnSec, habits: old.habits } : {}
  return {
    memory: { ...emptyMemory(), ...kept, ...memory },
    settings: { ...DEFAULTS, ...settings },
    saved: talk ?? null,
  }
}
export async function eraseAll() {
  const d = await db()
  await d.clear('kv')
  d.close()
}

/** Deletes downloaded models. Progress is kept. */
export async function removeModels() {
  for (const k of await caches.keys()) if (/transformers|webllm|kokoro/i.test(k)) await caches.delete(k)
}
