/** Does the model choose sensible tools? Each case lists the tools a good coach could choose. The rules answer the same cases. */
import { allowed, byRule, choose, type Evidence } from '../src/agents/agent.ts'
import { emptyMemory, type Pattern, type Step, type Turn } from '../src/agents/state.ts'
import type { Kind, Tool } from '../src/curriculum.ts'
import { loadModel } from './model.ts'
const T = (hit: boolean, step = 0): Turn => ({
  text: hit ? 'We had twelve customers on Friday.' : 'It was very nice and good.',
  hit,
  missing: hit ? '' : 'x',
  counts: true,
  startMs: 0,
  segments: [],
  helps: 0,
  ms: 0,
  step,
  asked: '',
  move: 'follow',
})
const talk = (hits: number, of: number, step = 0) => Array.from({ length: of }, (_, i) => T(i < hits, step))
const H = (kind: Kind, count: number): Pattern => ({ kind, count, tries: 0, examples: [] })
const S = (tool: Tool, found: string, result: Step['result'] = 'worked', turn?: number): Step => ({
  tool,
  why: '',
  by: 'model',
  tries: 1,
  found,
  result,
  turn,
})
const redo = (turn: number) => S('retry_moment', 'redone well after 1 try', 'worked', turn)
const CASES: [string, Partial<Evidence>, Tool[]][] = [
  ['nearly all missed, one small slip', { turns: talk(0, 5), patterns: [H('articles', 1)] }, ['retry_moment']],
  [
    'half missed, one habit four times',
    { turns: talk(3, 6), patterns: [H('past', 4)] },
    ['retry_moment', 'fix_sentence'],
  ],
  ['one missed, habit five times', { turns: talk(4, 5), patterns: [H('time', 5)] }, ['fix_sentence', 'harder_partner']],
  ['all hit, tiny slip', { turns: talk(5, 5), patterns: [H('wording', 1)] }, ['harder_partner']],
  [
    'all hit, no slips, after a fix',
    { turns: talk(5, 5), steps: [S('fix_sentence', 'they said it well')] },
    ['harder_partner', 'go_again'],
  ],
  ['most missed, one redone well', { turns: talk(1, 6), steps: [redo(1)] }, ['go_again', 'retry_moment']],
  [
    'redone well, one habit three times',
    { turns: talk(2, 5), steps: [redo(2)], patterns: [H('endings', 3)] },
    ['fix_sentence', 'go_again'],
  ],
  ['two redone well', { turns: talk(1, 4), steps: [redo(1), redo(2)], patterns: [H('articles', 1)] }, ['go_again']],
  [
    'redo failed twice',
    { turns: talk(0, 5), steps: [S('retry_moment', 'still hard after two tries', 'not yet', 0)] },
    ['retry_moment', 'go_again'],
  ],
  [
    'went again, still missing it',
    {
      turns: [...talk(1, 5), ...talk(1, 3, 2)],
      steps: [redo(1), S('go_again', '1 of 3 answers showed the skill, without help', 'not yet')],
      maxSteps: 7,
      patterns: [H('links', 1)],
    },
    ['retry_moment'],
  ],
  [
    'went again, all three hit',
    {
      turns: [...talk(1, 5), ...talk(3, 3, 2)],
      steps: [redo(1), S('go_again', '3 of 3 answers showed the skill, without help')],
      maxSteps: 7,
    },
    ['finish', 'harder_partner'],
  ],
  [
    'level 3, one redone, slip once',
    { level: 3, turns: talk(2, 5), steps: [redo(2)], patterns: [H('helpers', 1)] },
    ['go_again', 'retry_moment'],
  ],
]
const think = process.argv[2] === 'none' ? async () => null : await loadModel(process.argv[2]!)
let right = 0,
  rules = 0,
  open = 0,
  agreed = 0,
  sensible = 0
for (const [name, o, good] of CASES) {
  const s: Evidence = {
      skill: 'detail',
      level: 1,
      turns: [],
      patterns: [],
      steps: [],
      memory: emptyMemory(),
      maxSteps: 6,
      ...o,
    },
    options = allowed(s)
  if (options.length < 2) {
    console.log(`  only one option: ${name}`)
    continue
  }
  const c = await choose(think, s)
  open++
  if (good.includes(c.tool)) right++
  if (good.includes(byRule(s, options))) rules++
  if (c.by === 'model') {
    agreed++
    if (good.includes(c.tool)) sensible++
  }
  console.log(
    `  ${good.includes(c.tool) ? 'ok ' : 'BAD'} ${name}: ${c.tool} by ${c.by}; ${c.call}  [${options.join(', ')}]`,
  )
}
console.log(
  `${open} real choices. The model was steady in ${agreed}, sensible in ${sensible} of those. With the rules behind it ${right}/${open}. Rules alone ${rules}/${open}.`,
)
process.exit(0)
