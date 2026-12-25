import type { Completeness, Segment } from '../text.ts'

export type TurnEvent = { type: 'speech-start' | 'pause-check' | 'resumed' | 'turn-end' | 'gone-quiet' }
/** Two independent opinions on a pause: what was said, and how it sounded (0 to 1). */
export interface Verdict {
  words: Completeness
  sound: number
}

/** When everything says “finished”, the agents start thinking this soon. */
export const QUICK = 650
/** A pause this long is worth a look: write down what was said, and hear if it sounds finished. */
const CHECK = 350
/** But nobody answers before this. Until then the learner can simply carry on, and the reply is thrown away. */
export const BREATH = 1350
/**
 * How long to stay quiet before the agents start. It is quick only when the words and
 * the voice both sound finished. When they disagree, it waits.
 */
export function waitFor(v: Verdict, patienceMs: number): number {
  const sounds = v.sound >= 0.5
  if (v.words === 'complete') return sounds ? QUICK : patienceMs
  if (v.words === 'unsure') return sounds ? patienceMs * 0.75 : patienceMs * 1.3
  return 8000
}

/** Tracks who has the floor. Pure and clock-free, so every rule can be tested. */
export class TurnTaker {
  segments: Segment[] = []
  private speaking = false
  private candidateSince: number | null = null
  private quietSince: number
  private checked = false
  private limit = Infinity
  private ended = false
  /** The turn looked finished, but the reply hasn't started yet. Until then they can still carry on. */
  private soft = false
  private lastVoice = 0

  constructor(
    readonly openedAt: number,
    readonly patienceMs: number,
    private readonly manualEnd = false,
  ) {
    this.quietSince = openedAt
  }

  get hasSpoken() {
    return this.segments.length > 0
  }
  get isSpeaking() {
    return this.speaking
  }

  /** Ignored if speech has resumed since the pause was checked. */
  judge(v: Verdict) {
    if (!this.speaking) this.limit = waitFor(v, this.patienceMs)
  }

  feed(voice: boolean, now: number): TurnEvent[] {
    if (this.ended) return this.soft ? this.after(voice, now) : []
    if (voice) {
      const out: TurnEvent[] = []
      this.candidateSince ??= now
      // 120 ms of voice filters out clicks and breaths.
      if (!this.speaking && now - this.candidateSince >= 120) {
        this.speaking = true
        this.segments.push({ start: this.candidateSince, end: now })
        out.push({ type: this.segments.length === 1 ? 'speech-start' : 'resumed' })
        this.checked = false
        this.limit = Infinity
      }
      if (this.speaking) this.segments.at(-1)!.end = now
      return out
    }
    this.candidateSince = null
    if (this.speaking) {
      // 250 ms bridges the natural gaps between words.
      if (now - this.segments.at(-1)!.end < 250) return []
      this.speaking = false
      this.quietSince = this.segments.at(-1)!.end
    }
    const quiet = now - this.quietSince
    if (quiet > 60000) {
      this.ended = true
      return [{ type: 'gone-quiet' }]
    }
    if (!this.hasSpoken || this.manualEnd) return []
    if (!this.checked && quiet >= CHECK) {
      this.checked = true
      return [{ type: 'pause-check' }]
    }
    if (quiet >= this.limit) {
      this.ended = this.soft = true
      return [{ type: 'turn-end' }]
    }
    return []
  }

  /** After the turn: only real speech counts, not a cough, because it takes the floor back. */
  private after(voice: boolean, now: number): TurnEvent[] {
    // Words have tiny holes in them, so a short gap doesn't start the count again.
    if (!voice) {
      if (now - this.lastVoice > 160) this.candidateSince = null
      return []
    }
    this.lastVoice = now
    this.candidateSince ??= now
    if (now - this.candidateSince < 280) return []
    this.ended = this.soft = false
    this.speaking = true
    this.checked = false
    this.limit = Infinity
    this.segments.push({ start: this.candidateSince, end: now })
    return [{ type: 'resumed' }]
  }

  /** The learner ended the turn with the button. They may still change their mind. */
  yield() {
    if (!this.ended) {
      this.ended = this.soft = true
      this.speaking = false
      this.candidateSince = null
    }
  }
  finish() {
    this.ended = true
    this.soft = false
    this.speaking = false
  }
}
