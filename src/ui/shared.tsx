import { marks } from '../agents/coach.ts'
import { canTalk, go, useApp, type Session } from '../app.ts'
import type { SkillId } from '../curriculum.ts'
import { unlockAudio } from '../runtime/voice.ts'
import { SITUATIONS } from '../situations.ts'

export function open(session: Session, o: { typed?: boolean; resume?: boolean } = {}) {
  unlockAudio()
  const typed = o.typed ?? false
  useApp.setState((a) => ({ session, typed, resume: o.resume ?? false, round: a.round + 1 }))
  go(typed || canTalk() ? 'talk' : 'ready')
}

/** Three dots: the levels shown without help. */
export function Dots({ level }: { level: number }) {
  return (
    <span className="dots" role="img" aria-label={level ? `Level ${level} of 3` : 'Not started'}>
      {[1, 2, 3].map((n) => (
        <i key={n} className={n <= level ? 'on' : ''} />
      ))}
    </span>
  )
}

/** The next situation for a skill, so nobody gets the same one twice in a row. */
export const nextSituation = (skill: SkillId, times: number) => SITUATIONS[skill][times % SITUATIONS[skill].length]!

/** The better version, with only the new words marked. */
export function Better({ from, say }: { from: string; say: string }) {
  return (
    <span>
      {marks(from, say).map((m, i) => (
        <span key={i}>
          {i > 0 && ' '}
          {m.fresh ? <mark>{m.word}</mark> : m.word}
        </span>
      ))}
    </span>
  )
}
