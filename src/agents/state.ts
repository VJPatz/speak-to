import type { Kind, Level, SkillId, Speaker, Tool } from '../curriculum.ts'
import type { Segment } from '../text.ts'

export interface Message {
  role: 'user' | 'assistant'
  content: string
}
export interface ThinkOptions {
  /** This answer will be spoken, so the voice may start preparing before it is finished. */
  aloud?: boolean
  max?: number
  temperature?: number
  /** The same question later may reuse this answer. */
  cache?: boolean
  /** The answer must be JSON of this shape. This is how a tool is called. */
  schema?: object
}
/** Asks the chat model one thing. Resolves to null when there is no model or it failed. */
export type Think = (system: string, messages: Message[], o?: ThinkOptions) => Promise<string | null>

/**
 * Remembers answers to review questions. The Coach reads each answer while the
 * learner is busy giving the next one, so the look-back is nearly instant.
 */
export function withCache(think: Think): Think {
  const seen = new Map<string, Promise<string | null>>()
  return (system, messages, o = {}) => {
    if (!o.cache) return think(system, messages, o)
    const key = JSON.stringify([system, messages, o.temperature])
    let p = seen.get(key)
    if (!p) {
      p = think(system, messages, o).then((r) => {
        if (r === null) seen.delete(key)
        return r
      })
      seen.set(key, p)
    }
    return p
  }
}

export type AgentName =
  'Planner' | 'Partner' | 'Observer' | 'Director' | 'Agent' | 'Coach' | 'Critic' | 'Listener' | 'Memory'
/** One decision, in plain words. */
export interface Note {
  agent: AgentName
  saw: string
  did: string
  why: string
  /** For a tool call: what was asked for, exactly. */ call?: string
}

/** One line somebody says out loud. */
export interface Line {
  by: Speaker
  text: string
  from: 'model' | 'prepared'
}
export type Move =
  'open' | 'follow' | 'probe' | 'why' | 'story' | 'lost' | 'push' | 'share' | 'answer' | 'more' | 'change' | 'pause'

export interface Heard {
  text: string
  startMs: number
  segments: Segment[]
  helps: number
  ms: number
}
export interface Turn extends Heard {
  /** 0 is the conversation. After that, the number of the step it belongs to. */
  step: number
  asked: string
  move: Move
  /** Did it show the skill, and if not, what was missing? */
  hit: boolean
  missing: string
  /** Was this a fair chance to show the skill, without being nudged? Only these count. */
  counts: boolean
}
export interface Score {
  hit: number
  of: number
}

export interface Unit {
  turn: number
  text: string
  say?: string
  kind?: Kind
  attempt: number
  tell?: string
  state: 'new' | 'drafted' | 'fine' | 'better'
}
export interface Pattern {
  kind: Kind
  count: number
  examples: { from: string; say: string; turn: number }[]
  tries: number
  said?: 'said' | 'tried' | 'skipped'
}

/** One turn of the agent loop: the tool it chose, why, and what came of it. */
export interface Step {
  tool: Tool
  why: string
  /** Who decided. “rules” means the model's choice was missing, unsteady or not allowed. */
  by: 'model' | 'rules' | 'only choice'
  /** Which answer is being redone, or which sentence is being fixed. */
  turn?: number
  pattern?: number
  level?: Level
  tries: number
  /** What is still missing after a try. */
  missing?: string
  /** One way to say it, built from their own answer after two tries. */
  shown?: string
  result?: 'worked' | 'not yet' | 'skipped'
  /** What came of it, in plain words. The agent reads this before choosing again. */
  found?: string
}

export interface Plan {
  skill: SkillId
  level: Level
  minutes: number
  goalMs: number
  minTurns: number
  maxTurns: number
  again: number
  turn: [number, number]
  watch: Kind | null
  maxSteps: number
}
export interface Carried {
  kind: Kind
  outcome: 'held' | 'slipped' | 'not tested'
}
export interface Result {
  skill: SkillId
  level: Level
  /** The level they showed on their own today, if it is a new one. */
  up: Level | null
  first: Score
  again: Score | null
  best: { asked: string; text: string } | null
  redo: { from: string; to: string } | null
  spokenMs: number
  words: number
  pieces: number
  fine: number
  tip: string
  carried: Carried | null
}

/**
 * One habit over time. “Slipped” and “not tested” are different things: only a
 * talk that really needed the habit, and got it, may move it forward.
 */
export interface Habit {
  slips: number
  clean: number
  firstSeen: number
  lastSlip: number
  lastTested: number
  lastClean: number | null
  due: number
}
export interface MemoryStore {
  about: string
  minutes: number
  patienceMs: number
  turnSec: number
  /** The highest level shown without help, and when. */
  skills: Partial<Record<SkillId, { level: 0 | Level; last: number; times: number }>>
  /** How often a skill shows up by itself, whatever was being practised. */
  seen: Partial<Record<SkillId, Score>>
  habits: Partial<Record<Kind, Habit>>
  /** Which tools have helped this person. The agent sees it. */
  tools: Partial<Record<Tool, { used: number; worked: number }>>
  history: {
    skill: SkillId
    title: string
    date: number
    level: Level
    up: boolean
    first: Score
    again: Score | null
    spokenMs: number
    words: number
  }[]
}
export const emptyMemory = (): MemoryStore => ({
  about: '',
  minutes: 10,
  patienceMs: 2400,
  turnSec: 0,
  skills: {},
  seen: {},
  habits: {},
  tools: {},
  history: [],
})
