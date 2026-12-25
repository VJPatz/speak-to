/** Scores the skill checks against labelled answers. `node evals/skills.ts [tune|fresh]` */
import { check } from '../src/agents/skills.ts'
import type { SkillId } from '../src/curriculum.ts'
import { FRESH, TUNE } from './answers.ts'
const set = process.argv[2] === 'fresh' ? FRESH : TUNE
let right = 0,
  all = 0,
  soft = 0,
  weak = 0
for (const [skill, { y, n }] of Object.entries(set) as [SkillId, { y: string[]; n: string[] }][]) {
  let r = 0
  for (const [text, want] of [...y.map((t) => [t, true] as const), ...n.map((t) => [t, false] as const)]) {
    const v = check(skill, text)
    if (!want) {
      weak++
      if (v.hit) soft++
    }
    if (v.hit === want) r++
    else
      console.log(
        `  ${skill}: ${want ? 'missed a good one' : 'accepted a weak one'}: ${text}${v.missing ? `  [${v.missing}]` : ''}`,
      )
  }
  console.log(`${skill}: ${r} of ${y.length + n.length}`)
  right += r
  all += y.length + n.length
}
console.log(`${right} of ${all} right. Accepted ${soft} of ${weak} weak answers.`)
