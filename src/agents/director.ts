import type { SkillId } from '../curriculum.ts'
import { asksQuestion, tokens } from '../text.ts'
import { isVague, vagueWord } from './skills.ts'
import type { Move, Note, Plan, Turn } from './state.ts'

/** The question that makes each skill necessary, when it didn't come by itself. */
const NUDGE: Record<SkillId, Move> = {
  detail: 'probe',
  reason: 'why',
  story: 'story',
  point: 'lost',
  askback: 'share',
  push: 'push',
}
const ASKING: Move[] = ['probe', 'why', 'story', 'lost', 'follow', 'push']

/** Was this a fair, un-nudged chance to show the skill? A detail given only after “like what?” is not yet a skill. */
export function fairChance(skill: SkillId, move: Move): boolean {
  if (move === 'more' || move === 'change' || move === 'answer') return skill === 'askback' && move === 'answer'
  if (skill === 'push') return move === 'open' || move === 'push'
  if (skill === 'story') return move === 'open' || move === 'story'
  return move !== NUDGE[skill] || skill === 'askback'
}

export interface Scene {
  plan: Plan
  /** True in a second conversation, without help. */ again: boolean
  turns: Turn[]
  moves: Move[]
  unsafe: boolean
  wrap: boolean
}
export interface Decision {
  move: Move
  note: Note
}

/**
 * Runs the conversation. It has one aim: give the learner a real reason to use the
 * skill, again and again, while it still feels like talking to someone. It never
 * lets a vague answer pass. Rules, so it is instant.
 */
export function direct({ plan, again, turns, moves, unsafe, wrap }: Scene): Decision {
  const { skill } = plan,
    last = turns.at(-1),
    prev = moves.at(-1),
    count = (m: Move) => moves.filter((x) => x === m).length
  const vague = last ? isVague(last.text) : false,
    word = last ? vagueWord(last.text)?.word : undefined
  const saw = !last
    ? 'Nothing yet'
    : last.hit
      ? 'That answer showed the skill'
      : vague
        ? `A vague answer${word ? `: “${word}”` : ''}`
        : last.missing
  const go = (move: Move, did: string, why: string): Decision => ({ move, note: { agent: 'Director', saw, did, why } })
  if (wrap || !last) return go('pause', 'Ended the conversation', 'You asked to move on.')
  if (unsafe) return go('change', 'Changed the subject', 'That is not something for this space.')
  const spoken = turns.reduce((n, t) => n + t.ms, 0),
    fair = turns.filter((t) => t.counts).length
  if (
    again
      ? fair >= plan.again || turns.length >= plan.again + 2
      : turns.length >= plan.maxTurns || (turns.length >= plan.minTurns && spoken >= plan.goalMs)
  )
    return go('pause', 'Ended the conversation', 'Enough to work with.')
  if (asksQuestion(last.text) && prev !== 'answer')
    return go('answer', 'Answered you', 'You asked something, and it is a conversation.')
  if (tokens(last.text).length < 5 && prev !== 'more')
    return go('more', 'Made room for more', 'There is usually more behind a short answer.')
  // Never agree with something that says nothing. (Someone who came to disagree gets a counter-argument instead.)
  if (vague && skill !== 'askback' && skill !== 'push' && prev !== 'probe')
    return go('probe', 'Asked what you mean', 'It could mean anything, and a real person would ask.')
  // Under pressure means from the first answer, not after a warm-up.
  if (plan.level === 3 && skill !== 'askback' && !count('push'))
    return go('push', 'Doubted you straight away', 'At this level the partner is hard to convince.')
  if (!last.hit && prev !== NUDGE[skill] && !(skill === 'story' && count('story') >= 3))
    return go(
      NUDGE[skill],
      {
        probe: 'Asked for a detail',
        why: 'Asked why',
        story: 'Asked for the story',
        lost: 'Said they were lost',
        share: 'Said something, and left it to you',
        push: 'Disagreed with you',
      }[NUDGE[skill] as 'probe'],
      'It gives you a reason to use the skill.',
    )
  if (skill === 'askback')
    return prev === 'share' && !last.hit
      ? go('follow', 'Asked you something', 'Leaving it open twice would get awkward.')
      : go('share', 'Said something, and left it to you', 'Now it’s your move.')
  if (skill === 'push')
    return prev === 'push' && moves.at(-2) === 'push'
      ? go('follow', 'Gave you a rest', 'A talk, not a trial.')
      : go('push', 'Disagreed with you', 'You need someone to disagree with.')
  // Question after question is an interview.
  if (moves.slice(-2).every((m) => ASKING.includes(m)) && moves.length >= 2)
    return go('share', 'Shared something of their own', 'Only asking would be an interview.')
  if (skill === 'story' && last.hit && count('story') < 3)
    return go('story', 'Asked for another story', 'Once can be luck.')
  if (plan.level >= 2 && prev !== 'push' && (plan.level === 3 || !count('push')))
    return go(
      'push',
      'Took the other side',
      plan.level === 3 ? 'This partner is hard to convince.' : 'This partner has opinions.',
    )
  return go('follow', 'Followed what you said', 'You choose the direction.')
}
