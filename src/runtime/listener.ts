import { completeness, type Segment } from '../text.ts'
import { Mic } from './mic.ts'
import { soundsFinished, transcribe } from './speech.ts'
import { TurnTaker, type TurnEvent } from './turnTaker.ts'

export interface Take {
  text: string
  startMs: number
  segments: Segment[]
  audio: Float32Array | null
}

/** Hears the learner, writes down what they say, and decides when they have finished. */
export class Listener {
  private mic = new Mic()
  private heard = { text: '', bursts: 0 }
  private checking: Promise<void> | null = null
  taker: TurnTaker | null = null
  onEvent: (e: TurnEvent) => void = () => {}
  onLevel: (level: number) => void = () => {}

  async open() {
    await this.mic.open()
    this.mic.onFrame = (voice, level) => {
      this.onLevel(level)
      const t = this.taker
      if (!t) return
      for (const e of t.feed(voice, performance.now())) {
        if (e.type === 'pause-check') this.checking = this.check(t)
        this.onEvent(e)
        if (t !== this.taker) return
      }
    }
  }
  listen(patienceMs: number) {
    this.heard = { text: '', bursts: 0 }
    this.taker = new TurnTaker(performance.now(), patienceMs)
    this.mic.start()
  }
  /** At each pause: what was said so far, and did it sound finished? */
  private async check(t: TurnTaker) {
    const audio = this.mic.audio(t.segments, t.openedAt),
      bursts = t.segments.length
    if (!audio) return
    try {
      const [text, sound] = await Promise.all([transcribe(audio), soundsFinished(audio)])
      if (t !== this.taker) return
      this.heard = { text, bursts }
      t.judge({ words: completeness(text), sound })
    } catch {
      t.judge({ words: 'complete', sound: 1 })
    }
  }
  /**
   * What was said so far. Reuses the last check when nothing new was said. The
   * microphone stays open, so the learner can still carry on until the reply starts.
   */
  async take(): Promise<Take> {
    const t = this.taker
    if (!t) return { text: '', startMs: 0, segments: [], audio: null }
    t.yield()
    await this.checking
    const audio = this.mic.audio(t.segments, t.openedAt)
    const text =
      this.heard.bursts === t.segments.length && this.heard.text
        ? this.heard.text
        : audio
          ? await transcribe(audio)
          : ''
    const segments = t.segments.map((s) => ({ start: s.start - t.openedAt, end: s.end - t.openedAt }))
    return { text, startMs: segments[0]?.start ?? 0, segments, audio }
  }
  rest() {
    this.taker?.finish()
    this.taker = null
    this.mic.stop()
  }
  async close() {
    this.rest()
    await this.mic.close()
  }
}
