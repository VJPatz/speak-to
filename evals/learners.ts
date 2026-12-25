import type { Level, SkillId } from '../src/curriculum.ts'
/** Simulated learners. The chat model plays them too, so they answer whatever comes. They start weak and improve when asked, like people do. */
export interface Learner {
  name: string
  skill: SkillId
  level: Level
  topic?: string
  who: string
  weak: string
  better: string
}
export const LEARNERS: Learner[] = [
  {
    name: 'Vague',
    skill: 'detail',
    level: 1,
    who: 'Arun, 27, who repairs washing machines in a small workshop in Pune',
    weak: 'You answer in one or two short, vague sentences with words like nice, good, many things, some problems.',
    better: 'You answer in two short sentences with one concrete detail: a number, a name or an object.',
  },
  {
    name: 'Agrees with everything',
    skill: 'push',
    level: 2,
    who: 'Linh, 24, a nurse in Hanoi, polite and a bit shy',
    weak: 'You politely agree with them in one short sentence, even if you have doubts.',
    better: 'You say “I see that, but” and then give your own reason from the hospital, in two sentences.',
  },
  {
    name: 'Takes forever',
    skill: 'point',
    level: 1,
    topic: 'I want to change my shift at work',
    who: 'Mateus, 28, who works at a hotel desk in Recife and wants to stop working nights because he studies in the morning',
    weak: 'You start with background and small details, and never quite say what you want.',
    better: 'Your first sentence says what you want. Your second sentence says why. Then you stop.',
  },
]
