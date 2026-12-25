import { HABITS, SKILLS, TOOLS, type Level, type SkillId, type Tool } from '../curriculum.ts'
import { tokens } from '../text.ts'
import type { MemoryStore, Pattern, Score, Step, Think, Turn } from './state.ts'

/** Everything the agent knows when it chooses. */
export interface Evidence {
  skill: SkillId
  level: Level
  turns: Turn[]
  patterns: Pattern[]
  steps: Step[]
  memory: MemoryStore
  maxSteps: number
}
export interface Choice {
  tool: Tool
  by: Step['by']
  call: string
}

export const isTalk = (t: Tool) => t === 'go_again' || t === 'harder_partner'
export const score = (turns: Turn[], step: number): Score => {
  const t = turns.filter((x) => x.step === step && x.counts)
  return { hit: t.filter((x) => x.hit).length, of: t.length }
}
export const good = (skill: SkillId, s: Score) => s.of > 0 && s.hit / s.of >= SKILLS[skill].need
/** The number of the last conversation: 0, or the last time they went again. */
const lastTalk = (steps: Step[]) => steps.map((s) => isTalk(s.tool)).lastIndexOf(true) + 1

/** The answer with the most to gain: missed, not yet redone, with something in it to work with. */
export function weakest(s: Pick<Evidence, 'turns' | 'steps'>): number {
  const at = lastTalk(s.steps),
    done = s.steps.map((x) => x.turn)
  return (
    s.turns
      .map((t, i) => ({ t, i }))
      .filter(
        ({ t, i }) => t.step === at && !t.hit && t.move !== 'more' && tokens(t.text).length >= 3 && !done.includes(i),
      )
      // If a nudge already got it out of them, it's no longer the weakest.
      .sort(
        (a, b) =>
          Number(!!s.turns[a.i + 1]?.hit) - Number(!!s.turns[b.i + 1]?.hit) ||
          Number(b.t.counts) - Number(a.t.counts) ||
          b.t.text.length - a.t.text.length,
      )[0]?.i ?? -1
  )
}

/** What is worth telling the agent, as short plain facts. */
export function facts(s: Evidence): string[] {
  const at = lastTalk(s.steps),
    now = score(s.turns, at),
    out = [`${now.hit} of ${now.of} answers showed the skill${at ? ' in the last conversation, without help' : ''}.`]
  const missed = s.turns.filter((t) => t.step === at && t.counts && !t.hit).length
  if (missed) out.push(`${missed} missed it.`)
  for (const p of s.patterns)
    if (!p.said)
      out.push(
        `Language mistake: ${HABITS[p.kind].name.toLowerCase()}, ${p.count} ${p.count === 1 ? 'time' : 'times'}.`,
      )
  return out
}

/** Which tools make sense now. The model may only choose from this list, so it can't repeat itself, skip the test or go on forever. */
export function allowed(s: Evidence): Tool[] {
  const last = s.steps.at(-1),
    talks = s.steps.filter((x) => isTalk(x.tool)),
    left = s.maxSteps - s.steps.length
  if (left <= 0) return ['finish']
  if (last && isTalk(last.tool) && last.result === 'worked')
    return left >= 2 && s.level < 3 && last.tool !== 'harder_partner' ? ['finish', 'harder_partner'] : ['finish']
  // Nobody leaves without having tried it on their own.
  if (left === 1) return last && isTalk(last.tool) ? ['finish'] : ['go_again']
  const out: Tool[] = [],
    since = s.steps.slice(lastTalk(s.steps))
  if (weakest(s) >= 0 && since.filter((x) => x.tool === 'retry_moment').length < 2) out.push('retry_moment')
  // The skill comes first. Grammar has its turn once they have worked on it, or already have it.
  const now = score(s.turns, lastTalk(s.steps))
  if (
    (since.length || good(s.skill, now)) &&
    s.patterns.some((p) => !p.said) &&
    s.steps.filter((x) => x.tool === 'fix_sentence').length < 2
  )
    out.push('fix_sentence')
  if (since.length) out.push('go_again')
  if (!talks.length && s.level < 3 && now.of >= 3 && now.hit / now.of >= 0.75) out.push('harder_partner')
  return out.length ? out : [talks.length ? 'finish' : 'go_again']
}

/** What the rules would do. Used when there is no model, or its choice can't be used. */
export function byRule(s: Evidence, options: Tool[]): Tool {
  const now = score(s.turns, lastTalk(s.steps)),
    since = s.steps.slice(lastTalk(s.steps)),
    worst = s.patterns.find((p) => !p.said)
  const order: Tool[] = good(s.skill, now)
    ? ['harder_partner', 'fix_sentence', 'go_again', 'retry_moment', 'finish']
    : !since.some((x) => x.tool === 'retry_moment')
      ? ['retry_moment', 'fix_sentence', 'go_again', 'finish']
      : worst && worst.count >= 2
        ? ['fix_sentence', 'go_again', 'retry_moment', 'finish']
        : ['go_again', 'fix_sentence', 'retry_moment', 'finish']
  if (options.includes('finish')) return 'finish'
  return order.find((t) => options.includes(t)) ?? options[0]!
}

const SYSTEM =
  'You are a speaking coach. Your goal: this person shows one speaking skill on their own, without help. Work in this order: first the skill, then at most one language mistake that keeps coming back, then a try without help, then a harder partner. Look at what happened and what is done, then choose the one tool that comes next. Reply only with JSON: {"why": "...", "tool": "..."}.'
function brief(s: Evidence, options: Tool[]): string {
  const known = Object.entries(s.memory.tools)
    .filter(([, v]) => v!.used > 0)
    .map(([k, v]) => `${k} worked ${v!.worked} of ${v!.used} times`)
  return [
    `The skill: ${SKILLS[s.skill].name}. ${SKILLS[s.skill].move}`,
    `What happened: ${facts(s).join(' ')}`,
    `Done so far: ${s.steps.length ? s.steps.map((x) => `${x.tool}: ${x.found ?? 'done'}`).join('; ') : 'nothing yet'}.`,
    ...(known.length ? [`In earlier talks: ${known.join(', ')}.`] : []),
    `Tools you can choose:\n${options.map((t) => `- ${t}: ${TOOLS[t].use}`).join('\n')}`,
  ].join('\n')
}
export const schemaFor = (options: Tool[]) => ({
  type: 'object',
  properties: { why: { type: 'string', maxLength: 120 }, tool: { type: 'string', enum: options } },
  required: ['why', 'tool'],
})

/** Reads a tool call. Small models wrap JSON in all sorts of things, so only the object counts. */
export function parseCall(raw: string): { tool: string } | null {
  const m = raw.match(/\{[\s\S]*?\}/)
  if (!m) return null
  try {
    const o = JSON.parse(m[0]) as { tool?: unknown }
    return typeof o.tool === 'string' ? { tool: o.tool } : null
  } catch {
    return null
  }
}

/**
 * One decision. Small models lean towards whatever is first in a list, so the
 * model chooses twice, with the tools in opposite orders. Only the same answer
 * both times counts as a choice. Otherwise the rules decide.
 */
export async function choose(think: Think, s: Evidence): Promise<Choice> {
  const options = allowed(s)
  if (options.length === 1) return { tool: options[0]!, by: 'only choice', call: `${options[0]}()` }
  const rules = (call: string): Choice => ({ tool: byRule(s, options), by: 'rules', call })
  const ask = async (order: Tool[]) => {
    const raw = await think(SYSTEM, [{ role: 'user', content: brief(s, order) }], {
      max: 70,
      temperature: 0,
      schema: schemaFor(order),
    })
    return raw === null ? null : parseCall(raw)
  }
  const a = await ask(options)
  if (!a) return rules('no usable answer from the model')
  if (!options.includes(a.tool as Tool)) return rules(`${a.tool}() was not allowed now`)
  const b = await ask([...options].reverse())
  if (a.tool !== b?.tool) return rules(`the model was unsure: ${a.tool}() or ${b?.tool ?? 'nothing'}()`)
  return { tool: a.tool as Tool, by: 'model', call: `${a.tool}()` }
}
