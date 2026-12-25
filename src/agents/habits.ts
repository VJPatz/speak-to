import { HABITS, SKILLS, type Kind, type SkillId } from '../curriculum.ts'
import { tokens } from '../text.ts'
import type { Carried, Habit, MemoryStore, Turn } from './state.ts'

export const DAY = 86_400_000
/** Two clean talks only count as two if some days lie between them. */
export const APART = 3 * DAY
/** A steady habit is looked at again after this long, to see whether it really stuck. */
export const RECHECK = 21 * DAY

export type HabitState = 'needs another go' | 'settling' | 'steady'
export const stateOf = (h: Habit): HabitState =>
  h.clean >= 2 ? 'steady' : h.clean === 1 ? 'settling' : 'needs another go'

export function slip(h: Habit | undefined, now: number): Habit {
  return {
    slips: (h?.slips ?? 0) + 1,
    clean: 0,
    firstSeen: h?.firstSeen ?? now,
    lastSlip: now,
    lastTested: now,
    lastClean: h?.lastClean ?? null,
    due: now,
  }
}
export function held(h: Habit, now: number): Habit {
  // Doing it well twice in one afternoon is one success, not two.
  const counts = h.lastClean === null || h.lastClean < h.lastSlip || now - h.lastClean >= APART
  const clean = counts ? h.clean + 1 : h.clean
  return {
    ...h,
    clean,
    lastTested: now,
    lastClean: counts ? now : h.lastClean,
    due: counts ? now + (clean >= 2 ? RECHECK : APART) : h.due,
  }
}

/** What each habit leaves behind when it is used, and how often it must show up to count as tested. */
const SIGN: Partial<Record<Kind, [RegExp, number]>> = {
  time: [
    /\b(for|since) (\w+ ){0,3}(years?|months?|weeks?|days?|hours?|minutes|ages|i was|last|20\d\d|19\d\d|january|february|march|april|may|june|july|august|september|october|november|december|childhood)\b/gi,
    1,
  ],
  past: [
    /\b(went|was|were|did|had|made|got|saw|ate|met|took|came|said|told|bought|left|felt|thought|found|gave|lost|\w{3,}ed)\b/gi,
    2,
  ],
  endings: [
    /\b(he|she|it|(my|his|her) \w+) (always |never |usually |often |also |really )?(?!was|is|this|his|us\b)\w{2,}[^s\W]s\b/gi,
    1,
  ],
  helpers: [/\b(am|is|are|was|were|has|have|\w+['’](m|s|re|ve))\b/gi, 3],
  articles: [/\b(a|an|the) \w+/gi, 3],
  links: [/\b(in|on|at|to|from|with) \w+/gi, 3],
  tighter: [/[^.!?]{25,}[.!?]/g, 3],
}
/** Without a chat model, only these are caught reliably. Silence about the others proves nothing. */
const BY_RULE: Kind[] = ['time']

/** Did the learner really have to use it? A talk that never needed it says nothing either way. */
export function tested(kind: Kind, turns: Turn[], smart: boolean): boolean {
  const sign = SIGN[kind]
  if (!sign || (!smart && !BY_RULE.includes(kind))) return false
  const said = turns.map((t) => t.text).join(' ')
  return tokens(said).length >= 20 && (said.match(sign[0])?.length ?? 0) >= sign[1]
}

const known = (m: MemoryStore) => Object.entries(m.habits) as [Kind, Habit][]
/** How much a habit wants attention now. Zero means leave it alone. */
export function need(kind: Kind, h: Habit, now: number): number {
  if (h.due > now) return 0
  return (
    { 'needs another go': 3, settling: 2.5, steady: 2 }[stateOf(h)] +
    HABITS[kind].weight / 10 +
    Math.min(h.slips, 4) / 10
  )
}
/** The one habit to listen for in this talk: at most one, and only if the skill brings it out. */
export function carry(skill: SkillId, m: MemoryStore, now: number): Kind | null {
  return (
    known(m)
      .map(([k, h]) => [k, SKILLS[skill].brings.includes(k) ? need(k, h, now) : 0] as const)
      .filter(([, n]) => n > 0)
      .sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
  )
}
export const ago_ = (ms: number) => {
  const d = Math.round(ms / DAY)
  return d < 1 ? 'today' : d === 1 ? 'yesterday' : d < 14 ? `${d} days ago` : `${Math.round(d / 7)} weeks ago`
}

/** Writes down what this talk showed: slips first, then the carried habit, then nothing at all for the rest. */
export function updateHabits(
  m: MemoryStore,
  slipped: Kind[],
  carried: Carried | null,
  now: number,
): MemoryStore['habits'] {
  const habits = { ...m.habits }
  for (const k of new Set(slipped)) habits[k] = slip(habits[k], now)
  if (carried?.outcome === 'held' && habits[carried.kind] && !slipped.includes(carried.kind))
    habits[carried.kind] = held(habits[carried.kind]!, now)
  return habits
}
