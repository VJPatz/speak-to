/** Is the chat model's second look worth it? Rules alone against rules plus the second look. `node evals/second-look.ts model.gguf` */
import { secondLook } from '../src/agents/review.ts'
import { check } from '../src/agents/skills.ts'
import type { SkillId } from '../src/curriculum.ts'
import { FRESH, TRICKY } from './answers.ts'
import { loadModel } from './model.ts'
const think = await loadModel(process.argv[2]!)
for (const [name, set] of [
  ['Tricky', TRICKY],
  ['Ordinary', FRESH],
] as const) {
  const sum = { good: 0, weak: 0, rulesGood: 0, bothGood: 0, rulesWeak: 0, bothWeak: 0 }
  for (const [skill, { y, n }] of Object.entries(set) as [SkillId, { y: string[]; n: string[] }][])
    for (const [text, want] of [...y.map((t) => [t, true] as const), ...n.map((t) => [t, false] as const)]) {
      const rules = check(skill, text).hit,
        both = rules || (await secondLook(think, skill, text))
      if (want) {
        sum.good++
        sum.rulesGood += Number(rules)
        sum.bothGood += Number(both)
      } else {
        sum.weak++
        sum.rulesWeak += Number(rules)
        sum.bothWeak += Number(both)
      }
      if (both !== want)
        console.log(
          `  ${skill}, ${want ? 'missed a good one' : `accepted a weak one (${rules ? 'rules' : 'second look'})`}: ${text}`,
        )
    }
  console.log(
    `${name}: good answers recognised ${sum.rulesGood}/${sum.good} by rules, ${sum.bothGood}/${sum.good} with the second look. Weak answers accepted ${sum.rulesWeak}/${sum.weak} by rules, ${sum.bothWeak}/${sum.weak} with it.`,
  )
}
process.exit(0)
