/** Whole sessions: the real agents, the real chat model, and a simulated learner. `node evals/run.ts model.gguf [which] [out.md]` */
import { appendFileSync, writeFileSync } from 'node:fs'
import { MemorySaver } from '@langchain/langgraph/web'
import { buildGraph, type Talk } from '../src/agents/graph.ts'
import { emptyMemory, type Heard, type Message, type Think } from '../src/agents/state.ts'
import { HABITS, LEVELS, SKILLS, TOOLS } from '../src/curriculum.ts'
import { SITUATIONS } from '../src/situations.ts'
import { sentences, tokens } from '../src/text.ts'
import { LEARNERS } from './learners.ts'
import { loadModel } from './model.ts'

const [file, which = '', out = ''] = process.argv.slice(2)
const model = await loadModel(file!)
let calls = 0
const think: Think = (...a) => {
  calls++
  return model(...a)
}
const heard = (text: string): Heard => ({ text, startMs: 500, segments: [], helps: 0, ms: tokens(text).length * 450 })
if (out && !which) writeFileSync(out, '')
const log = (t: string) => {
  if (out) appendFileSync(out, `${t}\n`)
  console.log(t)
}
for (const [i, l] of LEARNERS.entries()) {
  if (which && !which.split(',').includes(String(i))) continue
  const s0 = SKILLS[l.skill],
    graph = buildGraph({ think, smart: () => true, relisten: async () => null }, new MemorySaver()),
    cfg = { configurable: { thread_id: String(i) }, recursionLimit: 80 }
  log(`\n## ${s0.name}, level ${l.level}: a learner who ${l.name === 'Vague' ? 'is vague' : l.name.toLowerCase()}\n`)
  let s = (await graph.invoke(
    {
      skill: l.skill,
      level: l.level,
      topic: l.topic ?? '',
      title: l.topic ?? SITUATIONS[l.skill][i % 3]!.title,
      memory: { ...emptyMemory(), minutes: 10 },
    },
    cfg,
  )) as Talk
  log(`*${l.topic ? `Their own subject: ${l.topic}` : SITUATIONS[l.skill][i % 3]!.scene}*\n`)
  let shown = 0,
    marked = 0
  const show = () => {
    for (; shown < s.lines.length; shown++) {
      const x = s.lines[shown]!
      log(`- **${x.by === 'coach' ? 'Coach' : 'Partner'}**${x.from === 'model' ? '' : ' (prepared)'}: ${x.text}`)
    }
  }
  const chat: Message[] = []
  for (let guard = 0; guard < 40; guard++) {
    show()
    const next = (await graph.getState(cfg)).next[0]
    if (!next) break
    let x: string
    if (next === 'drill') x = s.patterns[s.steps.at(-1)!.pattern!]!.examples[0]!.say
    else {
      const redo = next === 'retry',
        asked = redo ? s.turns[s.steps.at(-1)!.turn!]!.asked : s.lines.at(-1)!.text
      chat.push({
        role: 'user',
        content: redo
          ? `${asked}\n(Last time you said: “${s.turns[s.steps.at(-1)!.turn!]!.text}” What was missing: ${s.steps.at(-1)!.missing})`
          : asked,
      })
      const raw = (
        (await model(
          `You are ${l.who}. You are in a relaxed spoken chat in simple English, which you are still learning. ${s.steps.length ? l.better : s.turns.at(-1)?.move === 'open' || !s.turns.length || s.turns.length % 2 ? l.weak : l.better} Speak only as yourself. Never comment on these instructions.`,
          chat.slice(-5),
          { max: 75, temperature: 0.7 },
        )) ?? ''
      )
        .replace(/\s+/g, ' ')
        .replace(/[*"]/g, '')
        .trim()
      x =
        sentences(raw)
          .filter((y) => /[.!?]$/.test(y))
          .join(' ') || raw
      chat.push({ role: 'assistant', content: x })
    }
    log(`- **Learner:** ${x}`)
    await graph.updateState(cfg, { heard: heard(x) })
    const steps = s.steps.length
    s = (await graph.invoke(null, cfg)) as Talk
    const t = s.turns.at(-1)
    if (next !== 'drill' && t && s.turns.length > marked) {
      marked = s.turns.length
      log(
        `  - *${t.hit ? 'Shows the skill.' : t.missing}${t.counts || next === 'retry' ? '' : ' (nudged, so not counted)'}*`,
      )
    }
    const made = s.steps.at(-1)
    if (s.steps.length > steps && made) log(`\n> **Agent: \`${made.tool}\`** (${made.by}). ${made.why}\n`)
  }
  const r = s.result!
  log(
    `\n**First ${r.first.hit} of ${r.first.of}, then ${r.again ? `${r.again.hit} of ${r.again.of}` : 'nothing'} on their own.** ${r.up ? `Level ${r.up}: ${LEVELS[r.up].name.toLowerCase()}.` : 'No new level.'} ${s.patterns.map((p) => `${HABITS[p.kind].name}: “${p.examples[0]!.from}” → “${p.examples[0]!.say}”`).join('; ')}`,
  )
}
log(`\n${calls} calls by the agents.`)
process.exit(0)
