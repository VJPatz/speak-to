import type { Kind, Level, SkillId, Tool } from '../curriculum.ts'
import { asksQuestion, countFillers, tokens } from '../text.ts'
import { good, isTalk, score } from './agent.ts'
import { tested, updateHabits } from './habits.ts'
import { details, showing } from './skills.ts'
import type { Carried, MemoryStore, Plan, Result, Score, Step, Turn, Unit } from './state.ts'

/** One thing about how they converse. Language is only half of being good to talk to. */
export function talkHabit(turns: Turn[], long: number, skill: SkillId): string {
  const asked = turns.filter((t) => asksQuestion(t.text)).length
  const short = turns.filter((t) => tokens(t.text).length < 8).length
  const over = turns.filter((t) => t.ms > long * 1500).length
  const words = turns.flatMap((t) => tokens(t.text))
  const fillers = turns.reduce((n, t) => n + countFillers(t.text), 0)
  const pet = ['actually', 'basically', 'very', 'really', 'like', 'so']
    .map((w) => [w, words.filter((x) => x === w).length] as const)
    .sort((a, b) => b[1] - a[1])[0]!
  if (turns.length >= 4 && !asked && skill !== 'push')
    return 'You answered everything, but never asked anything back. Next time, try “What about you?” once.'
  if (short > turns.length / 2) return 'Most of your answers were one line. Add “because…” and see what comes out.'
  if (over >= 2) return 'A few answers ran long. Say the main thing, stop, and let them ask for more.'
  if (pet[1] >= 6 && pet[1] / words.length > 0.03)
    return `You said “${pet[0]}” ${pet[1]} times. Try a short pause there instead.`
  if (fillers >= 6) return 'There were a lot of “um”s. A silent pause sounds more confident, and nobody minds it.'
  return asked >= 2
    ? `You asked them ${asked} things. That’s what makes it a conversation.`
    : 'Steady pace and clear sentences.'
}

/** The highest level shown without help today, if that is new. Only a second conversation counts, never the practice in between. */
export function levelUp(plan: Plan, turns: Turn[], steps: Step[], m: MemoryStore): Level | null {
  const done = m.skills[plan.skill]?.level ?? 0
  const shown = steps.flatMap((s, i) =>
    isTalk(s.tool) && s.level && good(plan.skill, score(turns, i + 1)) ? [s.level] : [],
  )
  const top = Math.max(0, ...shown)
  return top > done ? (top as Level) : null
}

export function examine(o: {
  plan: Plan
  turns: Turn[]
  units: Unit[]
  steps: Step[]
  memory: MemoryStore
  carried: Carried | null
}): Result {
  const { plan, turns, units, steps } = o,
    talk = steps.map((s) => isTalk(s.tool)).lastIndexOf(true) + 1
  const hits = turns
    .filter((t) => t.hit)
    .sort(
      (a, b) =>
        details(b.text).length / tokens(b.text).length ** 0.5 - details(a.text).length / tokens(a.text).length ** 0.5,
    )
  // Their own words, before and after. Only if the second one really was better.
  const redo = steps
    .map((s, i) => ({ s, n: i + 1 }))
    .filter(({ s }) => s.tool === 'retry_moment' && s.result === 'worked')
    .at(-1)
  return {
    skill: plan.skill,
    level: plan.level,
    up: levelUp(plan, turns, steps, o.memory),
    first: score(turns, 0),
    again: talk ? score(turns, talk) : null,
    best: hits[0] ? { asked: hits[0].asked, text: hits[0].text } : null,
    redo: redo ? { from: turns[redo.s.turn!]!.text, to: turns.filter((t) => t.step === redo.n).at(-1)!.text } : null,
    spokenMs: turns.reduce((n, t) => n + t.ms, 0),
    words: turns.reduce((n, t) => n + tokens(t.text).length, 0),
    pieces: units.length,
    fine: units.filter((u) => u.state !== 'better').length,
    tip: talkHabit(
      turns.filter((t) => t.step === 0),
      plan.turn[1],
      plan.skill,
    ),
    carried: o.carried,
  }
}

/** The verdict on the one habit carried into this talk. “Not tested” is an answer too. */
export function carriedOutcome(watch: Kind | null, turns: Turn[], units: Unit[], smart: boolean): Carried | null {
  if (!watch) return null
  if (units.some((u) => u.state === 'better' && u.kind === watch)) return { kind: watch, outcome: 'slipped' }
  return { kind: watch, outcome: tested(watch, turns, smart) ? 'held' : 'not tested' }
}

export function remember(
  m: MemoryStore,
  title: string,
  turns: Turn[],
  units: Unit[],
  steps: Step[],
  r: Result,
  now: number,
): MemoryStore {
  const habits = updateHabits(
    m,
    units.filter((u) => u.state === 'better' && u.kind !== 'wording').map((u) => u.kind!),
    r.carried,
    now,
  )
  const pause = Math.max(0, ...turns.flatMap((t) => t.segments.slice(1).map((x, i) => x.start - t.segments[i]!.end)))
  const avg = turns.length ? r.spokenMs / turns.length / 1000 : 0
  const tools = { ...m.tools }
  for (const s of steps)
    if (s.tool !== 'finish' && s.result && s.result !== 'skipped') {
      const t: { used: number; worked: number } = tools[s.tool as Tool] ?? { used: 0, worked: 0 }
      tools[s.tool] = { used: t.used + 1, worked: t.worked + Number(s.result === 'worked') }
    }
  // Two skills can be needed in any answer, so every conversation says something about them. The others depend on the occasion.
  const free = turns.filter(
      (t) => t.step === 0 && tokens(t.text).length >= 4 && t.move !== 'probe' && t.move !== 'why',
    ),
    seen = { ...m.seen }
  for (const s of ['detail', 'reason'] as const)
    if (free.length >= 3) seen[s] = { hit: free.filter((t) => showing(t.text).includes(s)).length, of: free.length }
  const old = m.skills[r.skill]
  return {
    ...m,
    habits,
    tools,
    seen,
    skills: { ...m.skills, [r.skill]: { level: r.up ?? old?.level ?? 0, last: now, times: (old?.times ?? 0) + 1 } },
    patienceMs:
      pause > 700 ? Math.round(Math.min(4500, Math.max(2000, m.patienceMs * 0.7 + (pause + 700) * 0.3))) : m.patienceMs,
    turnSec: avg ? Math.round((m.turnSec ? m.turnSec * 0.6 + avg * 0.4 : avg) * 10) / 10 : m.turnSec,
    history: [
      ...m.history,
      {
        skill: r.skill,
        title,
        date: now,
        level: r.level,
        up: !!r.up,
        first: r.first,
        again: r.again as Score | null,
        spokenMs: r.spokenMs,
        words: r.words,
      },
    ],
  }
}
