import { HABITS, LEVELS, SKILL_IDS, SKILLS, type Level, type SkillId } from '../curriculum.ts'
import { ago_, carry, RECHECK, stateOf } from './habits.ts'
import type { MemoryStore, Note, Plan } from './state.ts'

export interface Pick {
  skill: SkillId
  level: Level
  score: number
  why: string
}
/** The level to practise now: one above what they have shown on their own. */
export const levelFor = (m: MemoryStore, s: SkillId): Level => Math.min(3, (m.skills[s]?.level ?? 0) + 1) as Level

/** Which skill next? Every skill gets a score from the evidence so far, and the reason is kept so it can be shown. */
export function plan(m: MemoryStore, now: number): Pick[] {
  const lastSkill = m.history.at(-1)?.skill
  return SKILL_IDS.map((skill, order): Pick => {
    const have = m.skills[skill],
      seen = m.seen[skill],
      done = have?.level ?? 0,
      habit = carry(skill, m, now)
    const rate = seen && seen.of >= 3 ? seen.hit / seen.of : null,
      due = done === 3 && now - have!.last >= RECHECK
    let score =
      (due ? 2.5 : done === 3 ? 0 : 3 - done) + (rate === null ? 0 : (1 - rate) * 1.5) + (habit ? 0.4 : 0) - order / 10
    // Same skill twice in a row only while it is still new and wobbly.
    if (skill === lastSkill) score += m.history.at(-1)!.up ? -2 : have!.times >= 2 ? -0.5 : 0.2
    const why = due
      ? `You reached the top level ${ago_(now - have!.last)}. Let’s see if it stuck.`
      : rate !== null && rate < 0.5
        ? `In your last talk, ${seen!.hit} of ${seen!.of} answers did this.`
        : skill === lastSkill && !m.history.at(-1)!.up
          ? 'You worked on it last time. One more go could do it.'
          : !have
            ? m.history.length
              ? 'You haven’t tried this one yet.'
              : 'A good one to start with. Everything else builds on it.'
            : done === 3
              ? 'You’ve got this one.'
              : `Next: ${LEVELS[levelFor(m, skill)].name.toLowerCase()}.`
    return { skill, level: levelFor(m, skill), score, why }
  }).sort((a, b) => b.score - a.score)
}

const LENGTH: Record<number, { seconds: number; min: number; max: number; again: number; steps: number }> = {
  5: { seconds: 60, min: 3, max: 5, again: 2, steps: 3 },
  10: { seconds: 120, min: 4, max: 8, again: 3, steps: 5 },
  15: { seconds: 200, min: 5, max: 11, again: 3, steps: 7 },
}
/** Sets the length, the level, and the one old language habit to listen for. */
export function makePlan(skill: SkillId, m: MemoryStore, level: Level, now: number): { plan: Plan; notes: Note[] } {
  const minutes = LENGTH[m.minutes] ? m.minutes : 10,
    len = LENGTH[minutes]!,
    watch = carry(skill, m, now),
    h = watch ? m.habits[watch]! : null
  // A comfortable length grows with the learner: a bit more than their usual, within reason.
  const usual = m.turnSec ? Math.min(60, Math.max(35, m.turnSec * 1.5)) : 35
  const top = skill === 'point' ? 20 : Math.round(level === 3 ? usual * 0.7 : usual)
  const [a, b] = plan(m, now),
    notes: Note[] = [
      {
        agent: 'Planner',
        saw: m.history.length
          ? `${m.history.length} earlier ${m.history.length === 1 ? 'talk' : 'talks'}`
          : 'Your first talk',
        did: `${SKILLS[skill].name}, level ${level}: ${LEVELS[level].name.toLowerCase()}`,
        why:
          a!.skill === skill
            ? `${a!.why} (score ${a!.score.toFixed(1)}, next was “${SKILLS[b!.skill].name}” with ${b!.score.toFixed(1)})`
            : `You chose this. The Planner would have said “${SKILLS[a!.skill].name}”: ${a!.why}`,
      },
    ]
  if (watch)
    notes.push({
      agent: 'Memory',
      saw: `“${HABITS[watch].name}”: ${stateOf(h!)}, last tested ${ago_(now - h!.lastTested)}`,
      did: 'The Coach will listen for it',
      why: 'One old habit at a time. More would turn a talk into a test.',
    })
  return {
    plan: {
      skill,
      level,
      minutes,
      goalMs: len.seconds * 1000,
      minTurns: len.min,
      maxTurns: len.max,
      again: len.again,
      turn: [skill === 'point' ? 5 : 8, top],
      watch,
      maxSteps: len.steps,
    },
    notes,
  }
}
