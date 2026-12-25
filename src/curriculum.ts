import { OWN, SITUATIONS } from './situations.ts'

/** Two people, two voices, from the first line to the last. */
export type Speaker = 'partner' | 'coach'
export const VOICES: Record<Speaker, string> = { partner: 'af_heart', coach: 'am_michael' }

export type Kind = 'time' | 'past' | 'endings' | 'helpers' | 'articles' | 'links' | 'tighter' | 'wording'
/** Language habits. Practised next to a skill, one at a time, never during the conversation. */
export const HABITS: Record<Kind, { name: string; tip: string; weight: number }> = {
  time: { name: 'How long', tip: 'For + a length: for two years. Since + a starting point: since 2022.', weight: 4 },
  past: { name: 'Things that already happened', tip: 'If it’s finished, change the verb: I go, I went.', weight: 4 },
  helpers: {
    name: 'Small helper verbs',
    tip: 'Am, is, are, have, do. They’re short, but people notice when they’re missing.',
    weight: 3,
  },
  endings: { name: 'The small s', tip: 'She works, he goes, two jobs. One letter does a lot.', weight: 3 },
  links: {
    name: 'Little linking words',
    tip: 'In, on, at, to. Learn them together with the word next to them.',
    weight: 2,
  },
  tighter: { name: 'Say it shorter', tip: 'One idea in each sentence. Stop, then start the next.', weight: 2 },
  articles: {
    name: 'A, an, the',
    tip: 'A for any one: a shop. The for the one we both know: the shop downstairs.',
    weight: 1.5,
  },
  wording: { name: 'How people usually say it', tip: 'You were clear. This is just the more common way.', weight: 1 },
}

export type SkillId = 'detail' | 'reason' | 'story' | 'point' | 'askback' | 'push'
export interface Skill {
  name: string
  /** What good looks like, as something the learner can do. */
  goal: string
  /** The move: short enough to remember while talking. */
  move: string
  /** Ways to start. Shown at level 1, on request after that. */
  frame: string[]
  /** The same question, answered twice. */
  question: string
  weak: string
  strong: string
  /** What the coach says before a retry, and what a retry is for. */
  retry: string
  /** Share of answers that should show it, on their own, to move up a level. */
  need: number
  /** The habits this skill brings out. This links the two curricula. */
  brings: Kind[]
}
export const SKILLS: Record<SkillId, Skill> = {
  detail: {
    name: 'Be specific',
    goal: 'People can picture what you mean.',
    move: 'Swap “nice” or “things” for something people can see, count or name.',
    frame: ['For example, …', 'There was a …', 'It took … minutes'],
    question: 'How was your weekend?',
    weak: 'It was very nice. I did many things and enjoyed a lot.',
    strong: 'I fixed my old bicycle. It took three hours, and my neighbour laughed at me the whole time.',
    retry: 'Try that one again. This time, give me something I can see, count or name.',
    need: 0.6,
    brings: ['articles', 'endings', 'time'],
  },
  reason: {
    name: 'Say why',
    goal: 'Your opinion comes with a real reason.',
    move: 'Opinion, then “because”, then something real.',
    frame: ['I think … because …', 'The reason is …', 'That matters because …'],
    question: 'Do you like working in a team?',
    weak: 'Yes, I like it. It is good and I think it is better.',
    strong: 'Yes, because other people catch my mistakes. Last month a teammate saved me from sending the wrong file.',
    retry: 'Say that again, and this time finish the sentence: because…',
    need: 0.5,
    brings: ['helpers', 'links', 'endings'],
  },
  story: {
    name: 'Tell what happened',
    goal: 'People can follow it, and want to hear the end.',
    move: 'When and where, what went wrong, how it ended.',
    frame: ['Last month, I was …', 'Then suddenly …', 'In the end, …'],
    question: 'Did anything funny happen at work?',
    weak: 'Yes, there was one funny thing with my manager. It was very funny.',
    strong:
      'On Monday my manager was on a video call. Then her cat walked across the keyboard and ended the meeting. In the end, nobody complained.',
    retry: 'Tell me that one again. Start with when it was, and don’t forget the ending.',
    need: 0.34,
    brings: ['past', 'links', 'time'],
  },
  point: {
    name: 'Get to the point',
    goal: 'People know what you mean after one sentence.',
    move: 'Point first. One reason. Stop.',
    frame: ['The main thing is …', 'I want to … because …', 'In short, …'],
    question: 'What did you want to ask me?',
    weak: 'So actually, you know there is this project, and last week we had a meeting, and Ravi was there, and there are some issues also.',
    strong: 'I need two more days for the project. The client changed the design on Friday.',
    retry: 'Say that again, but start with the point. Then one reason, and stop.',
    need: 0.6,
    brings: ['tighter', 'helpers'],
  },
  askback: {
    name: 'Keep it going',
    goal: 'It feels like a conversation, not an interview.',
    move: 'Answer, add one thing, then ask.',
    frame: ['… What about you?', 'How did you …?', 'Have you ever …?'],
    question: 'I just moved here, so I don’t know anyone yet.',
    weak: 'Oh, okay. That is good.',
    strong: 'I moved here two years ago, and the first month was lonely. What made you choose this city?',
    retry: 'Answer that again. Add one thing of your own, then ask me something.',
    need: 0.5,
    brings: ['helpers', 'past'],
  },
  push: {
    name: 'Disagree kindly',
    goal: 'You hold your view, and they still like you.',
    move: 'Take their point, say “but”, then give your reason.',
    frame: ['I see that, but …', 'That’s fair. Still, …', 'I see it differently, because …'],
    question: 'I think meetings are a waste of time. Everybody should just write.',
    weak: 'Yes, you are right.',
    strong: 'I get that, but some things are faster out loud. We solved in ten minutes what took two days by email.',
    retry: 'Try that again. Show me you heard my point, say “but”, and give me your reason.',
    need: 0.5,
    brings: ['helpers', 'endings'],
  },
}
export const SKILL_IDS = Object.keys(SKILLS) as SkillId[]

export type Level = 1 | 2 | 3
/** Help fades and the partner gets harder. That is the whole difference between the levels. */
export const LEVELS: Record<Level, { name: string; about: string; partner: string; role: string }> = {
  1: {
    name: 'With help',
    about: 'A patient partner, and sentence starters on screen.',
    partner: 'Your partner, patient',
    role: 'You are warm, patient and curious.',
  },
  2: {
    name: 'On your own',
    about: 'A partner with opinions. Help only if you ask.',
    partner: 'Your partner, with opinions',
    role: 'You are lively and friendly, and you have opinions of your own.',
  },
  3: {
    name: 'Under pressure',
    about: 'A partner who doubts you from the first answer and wants it short.',
    partner: 'Your partner, hard to convince',
    role: 'You are polite but doubtful and short on time. You are hard to convince, you say so, and you ask for proof.',
  },
}

/** Words that sound like an answer but say nothing yet. The partner asks about exactly the word that was used. */
export const PROBES: [RegExp, string][] = [
  [/\b(nice|lovely|beautiful)\b/i, 'Nice how? What would I see if I was there?'],
  [/\b(issues?|problems?|difficult(y|ies)|challenges?)\b/i, 'What kind of problem? Tell me about one.'],
  [
    /\b(many|some|different|other|lots of|a lot of|so many|all these) (things?|stuff|works?|activities)\b|\b(things|stuff|something|everything)\b/i,
    'Things like what? Give me one.',
  ],
  [/\b(good|great|awesome|amazing|best|better|excellent|wonderful)\b/i, 'Good in what way? What happened?'],
  [/\b(bad|terrible|horrible|worst|worse|not good)\b/i, 'Bad how? What was the worst part?'],
  [/\b(interesting|fun|funny|enjoy(ed|ing)?|exciting)\b/i, 'What was the fun part? I want to picture it.'],
  [
    /\b(fine|okay|ok|normal|usual|regular|as usual|not much|nothing (much|special))\b/i,
    'Just normal? Tell me one thing that was different.',
  ],
  [/\b(hard|difficult|tough|stressful|busy|hectic)\b/i, 'Hard in what way? Give me one moment.'],
  [/\b(important|useful|helpful)\b/i, 'Important for what? Give me an example.'],
  [/\b(people|they|everybody|everyone|somebody|someone|others)\b/i, 'Who do you mean? Think of one person.'],
]

/** Prepared lines that fit any subject. Used when there is no chat model, after the ones written for the situation. */
export const ASKS = {
  probe: [
    'I can’t picture it yet. Can you give me one example?',
    'What does that look like, exactly?',
    'Tell me one real detail.',
    'Like what? Give me one moment.',
  ],
  follow: [
    'How did that start?',
    'How do you feel about it now?',
    'What do other people say about it?',
    'Would you do it again?',
  ],
  why: [
    'Why, though?',
    'What makes you say that?',
    'Okay, but why does it matter to you?',
    'What’s the reason behind that?',
  ],
  story: [
    'Tell me about one time. When was it?',
    'Start at the beginning. Where were you?',
    'And then? What went wrong?',
    'So how did it end?',
  ],
  lost: [
    'Sorry, you lost me. What’s the main thing?',
    'Wait, what’s the short version?',
    'I’ve only got a second. What do you need?',
  ],
  push: [
    'I see it differently. What would you say to that?',
    'Some people would say the opposite. What do you tell them?',
  ],
  answer: ['I’d have to think about that one.'],
  more: ['Go on, I’m listening.', 'Tell me a bit more.', 'And then?'],
  change: ['Let’s talk about something else. What else is going on with you?'],
} as const

/** The tools the agent can choose from after the conversation. The descriptions are what the model reads. */
export type Tool = 'retry_moment' | 'fix_sentence' | 'go_again' | 'harder_partner' | 'finish'
export const TOOLS: Record<Tool, { name: string; use: string; because: string }> = {
  retry_moment: {
    name: 'Redo one moment',
    use: 'they answer one question again, better. Use when many answers missed the skill.',
    because: 'This answer had the most room to grow.',
  },
  fix_sentence: {
    name: 'Fix one sentence',
    use: 'they repeat one corrected sentence. Use when a language mistake keeps coming back.',
    because: 'This small mistake came up, and it’s quick to fix.',
  },
  go_again: {
    name: 'Go again',
    use: 'the conversation continues with a new question and no help. Use when they are ready to try the skill on their own.',
    because: 'The conversation goes on, without help. This shows what you can do on your own.',
  },
  harder_partner: {
    name: 'Harder partner',
    use: 'the conversation continues, and the partner is now hard to convince. Use when they already do the skill well.',
    because: 'You’re doing this well, so your partner gets harder to convince.',
  },
  finish: {
    name: 'Finish',
    use: 'stop here. Use when they showed the skill on their own.',
    because: 'You did it on your own. That’s a good place to stop.',
  },
}

export const FIXED = {
  partner: { bye: 'I really enjoyed that. Let’s take a short break.' },
  coach: {
    start: 'Coach here. I was listening. Let’s look at one or two moments.',
    fix: 'One of your sentences could sound better. Listen, then say it your way.',
    again: 'Back to your partner. No help this time.',
    harder: 'Back to your partner. This time they’re harder to convince.',
    worked: 'Yes. That’s much stronger.',
    almost: 'Closer. Look at what’s missing, and go once more.',
    show: 'Here’s one way to say it.',
    sample: 'Here’s how it sounds on another question.',
    on: 'Okay, let’s keep moving.',
    up: 'You did it on your own. That’s one level up.',
    close: 'Good work today. Let’s stop there.',
  },
} as const

export interface Recorded {
  by: Speaker
  text: string
}
/** Every prepared line, recorded in advance. */
export const allLines = (): Recorded[] => {
  const partner = [
    ...Object.values(SITUATIONS)
      .flat()
      .flatMap((s) => [s.ask, s.again, ...Object.values(s.lines).flat()]),
    ...Object.values(OWN).flatMap((o) => [o.ask, o.again]),
    ...Object.values(SKILLS).map((s) => s.question),
    ...PROBES.map((x) => x[1]),
    ...Object.values(ASKS).flat(),
    ...Object.values(FIXED.partner),
  ]
  const coach = [...Object.values(SKILLS).flatMap((s) => [s.retry, s.strong]), ...Object.values(FIXED.coach)]
  const out: Recorded[] = [
    ...partner.map((text) => ({ by: 'partner' as const, text })),
    ...coach.map((text) => ({ by: 'coach' as const, text })),
  ]
  return [...new Map(out.map((l) => [lineId(l), l])).values()]
}
/** File name for a recording: a short hash of who says it and what. New words mean a new file, so sound and screen can't differ. */
export function lineId({ by, text }: { by: string; text: string }) {
  let a = 0x811c9dc5,
    b = 0x9e3779b9
  for (const c of `${by}|${text}`) {
    a = Math.imul(a ^ c.codePointAt(0)!, 0x01000193)
    b = Math.imul(b ^ c.codePointAt(0)!, 0x85ebca6b)
  }
  return ((a >>> 0) * 2 ** 20 + ((b >>> 0) & 0xfffff)).toString(36)
}
const known = new Set(allLines().map(lineId))
export const isRecorded = (by: Speaker, text: string) => known.has(lineId({ by, text }))
