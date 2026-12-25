import { SKILLS, type SkillId } from '../curriculum.ts'
import { sentences, tokens } from '../text.ts'
import { check, isVague } from './skills.ts'
import type { Think } from './state.ts'

/*
 * Two jobs where rules are too rigid and the chat model reads better. In both,
 * the rules still have a say: they decide what is worth asking about, and they
 * check what comes back.
 */

const QUESTION: Partial<Record<SkillId, string>> = {
  reason: 'Is there at least one concrete fact or experience in the answer that explains the opinion?',
  story: 'Does the answer tell one particular event, with a beginning, something that happened, and an end?',
  point: 'Does the first sentence already say what the speaker wants or thinks? Background first is a no.',
  push: 'Does the speaker politely disagree and give a reason? Agreeing is a no. No reason is a no.',
}

/** Examples that teach the model where the line is. The strong one does it without the usual signal word. */
const SHOTS: Partial<Record<SkillId, [string, string]>> = {
  reason: [
    'It is important because it is very important for people.',
    'I prefer tea. Coffee keeps me awake until three.',
  ],
  story: [
    'One day there was a problem, and then it was solved.',
    'I got on the wrong bus and slept until the last stop. The driver gave me half his sandwich.',
  ],
  point: [
    'There are many things to say about the kitchen.',
    'A new fridge for the kitchen. The old one ate my lunch twice.',
  ],
  push: ['I see that, but everybody is different.', 'You laugh, but I was the one who had to clean it up.'],
}

/** The chat model's own verdict on one answer. Null when there is no model, or this skill is better left to rules. */
export async function verdict(think: Think, skill: SkillId, said: string): Promise<boolean | null> {
  const question = QUESTION[skill]
  if (!question) return null
  const k = SKILLS[skill],
    [weak, strong] = SHOTS[skill] ?? [k.weak, k.strong]
  const shots = [
    [k.weak, 'NO'],
    [strong, 'YES'],
    [weak, 'NO'],
    [k.strong, 'YES'],
  ] as const
  const raw = await think(
    `You check spoken answers. ${question} Ignore grammar mistakes. Reply only YES or NO.`,
    [
      ...shots.flatMap(([text, answer]) => [
        { role: 'user' as const, content: `Answer: “${text}”` },
        { role: 'assistant' as const, content: answer },
      ]),
      { role: 'user', content: `Answer: “${said}”` },
    ],
    { max: 3, temperature: 0, cache: true },
  )
  return raw === null ? null : /^\W*yes/i.test(raw) ? true : /^\W*no/i.test(raw) ? false : null
}

/**
 * A second look at an answer the rules turned down. People make good points in
 * shapes no rule expects. It can only rescue an answer, never fail one, and it
 * is not asked about vague or tiny ones.
 */
export async function secondLook(think: Think, skill: SkillId, said: string): Promise<boolean> {
  if (tokens(said).length < 7 || isVague(said) || check(skill, said).hit) return false
  return (await verdict(think, skill, said)) === true
}

/**
 * After two tries of their own, the learner hears one way to say it: their
 * answer, rebuilt with the move. It is only used if it passes the same check
 * that their answers have to pass.
 */
export async function example(think: Think, skill: SkillId, asked: string, said: string): Promise<string | null> {
  const k = SKILLS[skill]
  for (const temperature of [0.3, 0.7]) {
    const raw = await think(
      `You help someone answer better in a spoken conversation. The skill is “${k.name}”: ${k.move} Rewrite their answer so it shows this. Keep what they were trying to say. You may invent one small, ordinary detail. Use two or three short spoken sentences and at most 35 words. Say it as “I”. Reply with the answer only.`,
      [
        { role: 'user', content: `They were asked: “${k.question}”\nThey said: “${k.weak}”` },
        { role: 'assistant', content: k.strong },
        { role: 'user', content: `They were asked: “${asked}”\nThey said: “${said}”` },
      ],
      { max: 70, temperature, cache: true },
    )
    if (raw === null) return null
    const text = sentences(
      raw
        .replace(/["“”*]/g, '')
        .replace(/[—–]/g, ',')
        .replace(/\s+/g, ' ')
        .trim(),
    )
      .filter((x) => /[.!?]$/.test(x))
      .slice(0, 3)
      .join(' ')
    if (tokens(text).length <= 45 && !/\b(they|the speaker) (said|were asked)\b/i.test(text) && check(skill, text).hit)
      return text
  }
  return null
}
