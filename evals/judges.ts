/** Scores the Coach and the Critic: mistakes found, and good sentences left alone. `none` runs the rules only. */
import { judge, rewrite } from '../src/agents/coach.ts'
import type { Think } from '../src/agents/state.ts'
import { GOOD, WRONG } from './corrections.ts'
import { loadModel } from './model.ts'

const think: Think = process.argv[2] === 'none' ? async () => null : await loadModel(process.argv[2]!)
async function fix(s: string) {
  let tell: string | undefined
  for (let i = 0; i < 2; i++) {
    const say = await rewrite(think, s, tell)
    if (!say) return null
    const v = await judge(think, s, say)
    if (v.ok) return { say, kind: v.kind }
    if (v.same) return null
    tell = v.tell
  }
  return null
}
let found = 0,
  named = 0,
  spoiled = 0
for (const [s, kind] of WRONG) {
  const r = await fix(s)
  if (r) {
    found++
    if (r.kind === kind) named++
    else console.log(`${kind} named ${r.kind}: ${s} → ${r.say}`)
  } else console.log('missed:', s)
}
for (const s of GOOD) {
  const r = await fix(s)
  if (r) {
    spoiled++
    console.log(`spoiled (${r.kind}): ${s} → ${r.say}`)
  }
}
console.log(
  `Found ${found} of ${WRONG.length} mistakes, ${named} with the right habit. Changed ${spoiled} of ${GOOD.length} good sentences.`,
)
process.exit(0)
