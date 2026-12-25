import { create } from 'zustand'
import { readAhead } from './agents/coach.ts'
import { buildGraph, type Graph, type Talk } from './agents/graph.ts'
import { withCache, type Heard, type Line } from './agents/state.ts'
import { dropSaved, saveMemory, useApp, type Session } from './app.ts'
import { secondLook } from './agents/review.ts'
import { enter, readAgain } from './entry.ts'
import { brainReady, think as askModel, whileWriting } from './runtime/brain.ts'
import { Listener, type Take } from './runtime/listener.ts'
import { DeviceSaver } from './runtime/saver.ts'
import { restCareful, speechReady, transcribeCarefully } from './runtime/speech.ts'
import { BREATH } from './runtime/turnTaker.ts'
import { hush, prepare, say, wav } from './runtime/voice.ts'
import { tokens } from './text.ts'

export type Phase =
  | 'idle'
  | 'starting'
  | 'theirs' // someone is talking to the learner
  | 'yours' // waiting for the learner
  | 'speaking' // the learner is talking
  | 'holding' // a pause: is there more?
  | 'thinking'
  | 'done'
  | 'paused'
  | 'serious'
export type Wait = 'hear' | 'retry' | 'drill'

interface State {
  phase: Phase
  talk: Talk | null
  /** Where the graph is waiting. */
  at: Wait | null
  help: boolean
  level: number
  error: string | null
  /** Why everything stopped: danger to the learner, or to somebody else. */
  danger: 'help' | 'harm'
  /** The line on screen, and how much of it has been said out loud. */
  line: Line | null
  reached: string
  replyMs: number | null
  /** When the learner started this answer, for the length hint. */
  since: number | null
  /** They carried on talking, so the last answer was reopened. */
  merged: number
}
const BLANK: State = {
  phase: 'idle',
  talk: null,
  at: null,
  help: false,
  level: 0,
  error: null,
  danger: 'help',
  line: null,
  reached: '',
  replyMs: null,
  since: null,
  merged: 0,
}
export const useTalk = create<State>(() => BLANK)
const set = useTalk.setState,
  get = useTalk.getState
const listening = () => ['yours', 'speaking', 'holding'].includes(get().phase)

/** Typing has no sound, so its length is what the words would take to say. */
export const typedMs = (text: string) => (tokens(text).length / 2.3) * 1000
/** Nobody can follow longer than this, and nobody should have to. */
const LONGEST = 150_000

/** Fields nobody has written yet are missing from the graph's snapshots. */
const whole = (v: object) =>
  ({
    turns: [],
    moves: [],
    lines: [],
    notes: [],
    units: [],
    patterns: [],
    steps: [],
    over: false,
    wrap: false,
    ...v,
  }) as unknown as Talk
type Config = { configurable: { thread_id: string; checkpoint_id?: string }; recursionLimit: number }

/**
 * Connects the agent graph to the microphone and the speaker. The graph decides
 * what happens. This only carries it out, and hands back what the learner said.
 */
export class Companion {
  private think = withCache(askModel)
  private graph: Graph
  private saver: DeviceSaver
  private cfg: Config
  private listener = new Listener()
  private alive = true
  /** Recordings of each answer. Kept in memory only, and gone when the talk closes. */
  private audio = new Map<number, Float32Array>()
  private spoken = 0
  private voice: Promise<unknown> = Promise.resolve()
  private stamp = 0
  private endedAt = 0
  private busy = false
  private limit = 0
  /** The saved state from just before the last answer, so it can be taken back if they carry on. */
  private before: { config: Config; at: Wait; talk: Talk; since: number | null } | null = null
  private abort = new AbortController()
  private running: Promise<unknown> = Promise.resolve()

  constructor(private o: { session: Session; typed: boolean; speed: number; resume: boolean }) {
    const saved = o.resume ? useApp.getState().saved : null
    this.saver = new DeviceSaver(saved ?? undefined)
    this.cfg = { configurable: { thread_id: saved?.thread ?? crypto.randomUUID() }, recursionLimit: 80 }
    this.graph = buildGraph({ think: this.think, smart: brainReady, relisten: (i) => this.relisten(i) }, this.saver)
  }

  async start() {
    set({ ...BLANK, phase: 'starting' })
    // As soon as the first sentence is written, its voice is made. If the reply is turned down, nobody hears it.
    whileWriting((soFar) => {
      const first = soFar.trim().match(/^[^.!?“”"*(]{8,}[.!?](?=\s)/)
      if (first) prepare('partner', first[0], true)
    })
    if (!this.o.typed) {
      this.listener.onLevel = (level) => {
        if (Math.abs(level - get().level) > 0.02) set({ level })
      }
      this.listener.onEvent = (e) => {
        if (e.type === 'speech-start' || e.type === 'resumed') {
          if (get().phase === 'thinking') {
            void this.takeBack()
            return
          }
          if (get().since === null) {
            set({ since: performance.now() })
            this.limit = window.setTimeout(() => void this.answer(), LONGEST)
          }
          set({ phase: 'speaking' })
        } else if (e.type === 'pause-check') {
          if (listening()) set({ phase: 'holding' })
        } else if (e.type === 'turn-end') void this.answer()
        else this.pause()
      }
      try {
        await this.listener.open()
      } catch (e) {
        const name = (e as Error).name
        await this.listener.close()
        set({
          ...BLANK,
          error:
            name === 'NotAllowedError'
              ? 'Your microphone is blocked. Allow it in the address bar, then try again.'
              : name === 'NotFoundError'
                ? 'No microphone found. Connect one, or type instead.'
                : 'The microphone could not start. Close other apps that use it, then try again.',
        })
        return
      }
      if (!this.alive) {
        void this.listener.close()
        return
      }
    }
    if (this.o.resume) await this.settle(true)
    else await this.advance({ ...this.o.session, memory: useApp.getState().memory })
  }

  /** Runs the graph until it needs the learner. Lines are spoken as soon as they exist, while the agents work on. */
  private async advance(input: Partial<Talk> | null) {
    const mine = ++this.stamp,
      live = () => this.alive && mine === this.stamp
    clearTimeout(this.limit)
    set({ phase: this.busy ? 'thinking' : 'starting', help: false, error: null, since: null })
    this.abort = new AbortController()
    this.voice = Promise.resolve()
    const go = async () => {
      for await (const v of await this.graph.stream(input, {
        ...this.cfg,
        streamMode: 'values',
        signal: this.abort.signal,
      })) {
        if (!live()) return
        const talk = whole(v)
        set({ talk })
        this.speakNew(talk, live)
      }
    }
    this.running = go().catch((e: Error) => {
      if (live()) throw e
    })
    await this.running
    if (live()) await this.settle(false)
  }

  private speakNew(talk: Talk, live: () => boolean) {
    for (; this.spoken < talk.lines.length; this.spoken++) {
      const line = talk.lines[this.spoken]!
      prepare(line.by, line.text)
      this.voice = this.voice.then(async () => {
        await this.breath()
        if (!live()) return
        await this.speak(line)
        if (live()) set({ phase: 'thinking' })
      })
    }
  }

  /** A reply can be ready very early. The learner still gets a moment to carry on. */
  private breath() {
    const left = this.endedAt ? this.endedAt + BREATH - performance.now() : 0
    return left > 0 ? new Promise((r) => setTimeout(r, left)) : null
  }

  /** The graph has stopped. Finish talking, save, and hand over to the learner. */
  private async settle(resuming: boolean) {
    const mine = this.stamp,
      live = () => this.alive && mine === this.stamp
    const now = await this.graph.getState(this.cfg),
      talk = whole(now.values),
      at = (now.next[0] as Wait) ?? null
    restCareful()
    if (!live()) return
    if (at) {
      const saved = this.saver.snapshot(this.cfg.configurable.thread_id, talk.skill, talk.title)
      useApp.setState({ saved })
      void this.saver.keep(saved).catch(() => {})
    }
    if (resuming) {
      this.spoken = talk.lines.length
      set({ talk, at })
      await this.speak(talk.lines.at(-1)!)
    }
    await this.voice
    if (!live()) return
    set({ talk, at })
    this.busy = false
    if (at) {
      this.before = { config: now.config as Config, at, talk, since: null }
      this.listen()
      return
    }
    saveMemory(talk.memory!)
    dropSaved()
    await this.listener.close()
    set({ phase: 'done' })
  }

  private speak(line: Line) {
    // From here on the reply has the floor, so the microphone closes.
    this.listener.rest()
    set({ phase: 'theirs', line, reached: '' })
    return say(line.by, line.text, this.o.speed, {
      onStart: () => {
        if (this.endedAt) {
          set({ replyMs: performance.now() - this.endedAt })
          this.endedAt = 0
        }
      },
      onWords: (reached) => set({ reached }),
    })
  }

  private relisten(i: number): Promise<string | null> {
    const audio = this.audio.get(i)
    return audio && speechReady('careful') ? transcribeCarefully(audio).catch(() => null) : Promise.resolve(null)
  }

  private listen() {
    this.busy = false
    clearTimeout(this.limit)
    set({ phase: 'yours', since: null })
    if (!this.o.typed) this.listener.listen(useApp.getState().memory.patienceMs)
    void this.study()
  }

  /** While the learner talks, the graphics chip is free: the Coach reads their last answer now, not at the end. */
  private async study() {
    const mine = this.stamp,
      free = () => this.alive && mine === this.stamp && listening(),
      { talk, at } = get()
    if (at !== 'hear' || !talk?.turns.length || !brainReady()) return
    const last = talk.turns.at(-1)!
    // Both answers are cached, so the agents find them ready later.
    if (free() && !last.hit) await secondLook(this.think, talk.skill, last.text)
    if (free()) await readAhead(this.think, last, free)
  }

  /**
   * They were not finished after all. The reply that was on its way is thrown
   * out, the graph goes back to the checkpoint before the answer, and both parts
   * are heard as one.
   */
  private async takeBack() {
    const b = this.before
    if (!b) return
    this.stamp++
    this.abort.abort()
    this.endedAt = 0
    set((s) => ({ phase: 'speaking', talk: b.talk, at: b.at, since: b.since, merged: s.merged + 1 }))
    this.limit = window.setTimeout(() => void this.answer(), LONGEST)
    await this.running.catch(() => {})
    this.cfg = b.config
    this.busy = false
  }

  /** The learner has finished. In typing mode the text is passed in. */
  async answer(text?: string) {
    const { at, talk, help, since } = get()
    if (this.busy || !at || (!this.o.typed && !this.listener.taker?.segments.length)) return
    this.busy = true
    clearTimeout(this.limit)
    if (this.before) this.before.since = since
    const mine = this.stamp
    set({ phase: 'thinking', level: 0 })
    let take: Take = { text: (text ?? '').trim(), startMs: 0, segments: [], audio: null }
    if (!this.o.typed) {
      // Counted from the last sound, because that is the silence the learner feels.
      this.endedAt = this.listener.taker!.segments.at(-1)!.end
      try {
        take = await this.listener.take()
      } catch {
        /* handled as silence */
      }
      if (!this.alive || mine !== this.stamp) return
    }
    // Speech and typing go through the same door, before any agent or model.
    const said = enter(take.text)
    if (said.verdict === 'empty') {
      this.endedAt = 0
      this.listen()
      set({ error: 'I didn’t catch that. Try again, a little closer to the microphone.' })
      return
    }
    const danger = said.unsure && brainReady() ? await readAgain(this.think, said.text) : said.verdict
    if (!this.alive || mine !== this.stamp) return
    if (danger === 'help' || danger === 'harm') {
      this.halt(danger)
      return
    }
    if (take.audio) this.audio.set(talk!.turns.length, take.audio)
    const ms = this.o.typed ? typedMs(said.text) : (take.segments.at(-1)?.end ?? 0) - (take.segments[0]?.start ?? 0)
    const heard: Heard = { text: said.text, startMs: take.startMs, segments: take.segments, helps: help ? 1 : 0, ms }
    await this.tell({ heard, unsafe: said.offLimits }, mine)
  }

  /** Writes the learner's part into the graph, at the point it was waiting, and lets it run on. */
  private async tell(update: Partial<Talk>, mine = this.stamp) {
    await this.graph.updateState(this.cfg, update)
    this.cfg = { configurable: { thread_id: this.cfg.configurable.thread_id }, recursionLimit: 80 }
    if (this.alive && mine === this.stamp) await this.advance(null)
  }

  /** Everything stops: microphone, voice, agents. Only the learner can start it again. */
  private halt(danger: 'help' | 'harm') {
    this.stamp++
    clearTimeout(this.limit)
    hush()
    restCareful()
    this.busy = false
    this.endedAt = 0
    void this.listener.close()
    set({ phase: 'serious', danger, level: 0, since: null })
  }
  async resumeAfterHalt() {
    if (!this.o.typed) {
      try {
        await this.listener.open()
      } catch {
        set({ phase: 'paused', error: 'The microphone could not start again.' })
        return
      }
    }
    this.listen()
  }

  /** Everything the learner can decide for themselves. Each is only valid where the graph is waiting for it. */
  private async choose(where: Wait[], update: Partial<Talk>) {
    const { at } = get()
    if (!at || !where.includes(at) || this.busy || !listening()) return
    this.busy = true
    hush()
    this.listener.rest()
    await this.tell({ heard: null, ...update })
  }
  /** “That's enough”: in the first conversation it goes on to the practice, later it ends the session. */
  wrapUp() {
    return this.choose(['hear', 'retry', 'drill'], { wrap: true })
  }
  /** “Not this one”: the agent has to choose something else. */
  skipStep() {
    return this.choose(['retry', 'drill'], { skip: true })
  }
  /** “That's not what I said”: the learner overrules the microphone and the Coach. */
  reject() {
    return this.choose(['drill'], { reject: true })
  }

  helpNow() {
    set((s) => ({ help: !s.help }))
  }
  /** Stops their voice. The words stay on screen. */
  skip() {
    hush()
  }
  replay() {
    const { talk, phase } = get()
    if (phase !== 'yours' || !talk) return
    const mine = ++this.stamp
    void (async () => {
      await this.speak(talk.lines.at(-1)!)
      if (this.alive && mine === this.stamp) this.listen()
    })()
  }
  pause() {
    this.stamp++
    clearTimeout(this.limit)
    hush()
    this.listener.rest()
    this.busy = false
    set({ phase: 'paused' })
  }
  resume() {
    this.listen()
  }

  /** Bytes of the learner's recordings, all in memory. */
  held() {
    let n = 0
    for (const a of this.audio.values()) n += a.byteLength
    return n
  }
  recording(turn: number): Blob | null {
    const a = this.audio.get(turn)
    return a ? wav(a, 16000) : null
  }
  close() {
    this.alive = false
    this.stamp++
    this.abort.abort()
    clearTimeout(this.limit)
    hush()
    restCareful()
    void this.listener.close()
    set(BLANK)
  }
}
