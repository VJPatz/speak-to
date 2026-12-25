import { describe, expect, it } from 'vitest'
import { TurnTaker, waitFor, type TurnEvent, type Verdict } from '../src/runtime/turnTaker.ts'
import { agreement, completeness, unloop } from '../src/text.ts'
import { split } from '../src/runtime/split.ts'
import { canStart, pieces as voicePieces } from '../src/runtime/voice.ts'
import pauses from './pauses.json'

describe('long answers', () => {
  it('leaves short ones whole', () => expect(split(new Float32Array(20 * 16000))).toHaveLength(1))
  it('cuts at the quiet moment, loses nothing, and stays under 30 seconds', () => {
    const a = new Float32Array(70 * 16000).fill(0.2)
    a.fill(0, 21 * 16000, 22 * 16000)
    const parts = split(a)
    expect(parts.reduce((n, p) => n + p.length, 0)).toBe(a.length)
    expect(parts.every((p) => p.length <= 28 * 16000)).toBe(true)
    expect(parts[0]!.length / 16000).toBeGreaterThan(21)
    expect(parts[0]!.length / 16000).toBeLessThan(22)
  })
})

describe('text rules', () => {
  it.each(['I work on the', 'I like it because', 'I went to', 'My job is, um', 'I want to say...', 'My brother and I'])(
    'keeps listening after “%s”',
    (t) => expect(completeness(t)).toBe('incomplete'),
  )
  it.each(['I work in a bank.', 'Yes.', 'Yes, I do.', 'It was fun', 'Where are you from?', 'We ate dinner.'])(
    'accepts “%s”',
    (t) => expect(completeness(t)).toBe('complete'),
  )
  it('removes loops the speech model invents, and keeps normal repeats', () => {
    expect(unloop('I work in the I work in the I work in the shop')).toBe('I work in the shop')
    expect(unloop('no no no no')).toBe('no')
    expect(unloop('It was very very good')).toBe('It was very very good')
  })
  it('scores how alike two transcripts are', () => {
    expect(agreement('I work in a shop', 'I work in a shop.')).toBe(1)
    expect(agreement('I work in a shop', 'We flew to Rome')).toBe(0)
  })
})

const YES: Verdict = { words: 'complete', sound: 0.9 },
  NO: Verdict = { words: 'incomplete', sound: 0.9 }

/** Plays [voiced?, milliseconds] pairs through the turn taker in 32 ms frames. */
function play(script: [boolean, number][], verdict: Verdict, manual = false) {
  const t = new TurnTaker(0, 2200, manual)
  const log: (TurnEvent & { at: number })[] = []
  let now = 0
  for (const [v, ms] of script)
    for (const end = now + ms; now < end; now += 32)
      for (const e of t.feed(v, now)) {
        log.push({ ...e, at: now })
        if (e.type === 'pause-check') t.judge(verdict)
      }
  return { t, log, types: log.map((e) => e.type) }
}

describe('turn taking', () => {
  it('answers quickly when words and voice agree', () => {
    const { log } = play(
      [
        [true, 2000],
        [false, 3000],
      ],
      YES,
    )
    expect(log.at(-1)!.type).toBe('turn-end')
    expect(log.at(-1)!.at).toBeLessThan(3500)
  })
  it('does not take the turn from someone who is still thinking', () => {
    const { types, t } = play(
      [
        [true, 2000],
        [false, 5000],
        [true, 2000],
      ],
      NO,
    )
    expect(types).toEqual(['speech-start', 'pause-check', 'resumed'])
    expect(t.segments).toHaveLength(2)
  })
  it('waits longer when words and voice disagree', () => {
    expect(
      play(
        [
          [true, 2000],
          [false, 2000],
        ],
        { words: 'complete', sound: 0.1 },
      ).types,
    ).not.toContain('turn-end')
    expect(
      play(
        [
          [true, 2000],
          [false, 3000],
        ],
        { words: 'complete', sound: 0.1 },
      ).types,
    ).toContain('turn-end')
  })
  it('never leaves the learner hanging', () =>
    expect(
      play(
        [
          [true, 2000],
          [false, 9000],
        ],
        NO,
      ).types,
    ).toContain('turn-end'))
  it('gives the turn back when they carry on before the reply starts', () => {
    const { types, t } = play(
      [
        [true, 2000],
        [false, 1700],
        [true, 1500],
        [false, 3000],
      ],
      YES,
    )
    expect(types).toEqual(['speech-start', 'pause-check', 'turn-end', 'resumed', 'pause-check', 'turn-end'])
    expect(t.segments).toHaveLength(2)
  })
  it('is not fooled by the tiny gaps inside words', () =>
    expect(
      play(
        [
          [true, 2000],
          [false, 1700],
          [true, 160],
          [false, 64],
          [true, 200],
          [false, 100],
        ],
        YES,
      ).types.at(-1),
    ).toBe('resumed'))
  it('does not give it back for a cough', () =>
    expect(
      play(
        [
          [true, 2000],
          [false, 1700],
          [true, 200],
          [false, 500],
        ],
        YES,
      ).types.at(-1),
    ).toBe('turn-end'))
  it('is really over once the reply starts', () => {
    const { t } = play(
      [
        [true, 2000],
        [false, 1700],
      ],
      YES,
    )
    t.finish()
    expect(t.feed(true, 9000).concat(t.feed(true, 9500))).toEqual([])
  })
  it('ignores clicks shorter than speech', () =>
    expect(
      play(
        [
          [true, 64],
          [false, 500],
        ],
        YES,
      ).types,
    ).toEqual([]))
  it('says nothing while the learner prepares to start', () => expect(play([[false, 50000]], YES).types).toEqual([]))
  it('never ends a turn by itself when the learner controls it', () =>
    expect(
      play(
        [
          [true, 1000],
          [false, 12000],
        ],
        YES,
        true,
      ).types,
    ).not.toContain('turn-end'))
  it('pauses when nobody is there', () => expect(play([[false, 62000]], YES).types.at(-1)).toBe('gone-quiet'))
})

describe('benchmark: 56 pauses scored by the real Smart Turn and Moonshine models', () => {
  const quick = (p: (typeof pauses)[number]) => waitFor({ words: completeness(p.heard), sound: p.sound }, 2200) < 1500
  const unfinished = pauses.filter((p) => !p.finished),
    finished = pauses.filter((p) => p.finished)
  it('rarely cuts in on an unfinished sentence', () => {
    const both = unfinished.filter(quick).length,
      soundOnly = unfinished.filter((p) => p.sound >= 0.5).length
    expect(soundOnly).toBeGreaterThan(15)
    expect(both).toBeLessThanOrEqual(1)
  })
  it('still answers most finished sentences quickly', () =>
    expect(finished.filter(quick).length).toBeGreaterThanOrEqual(24))
})

describe('a voice without gaps', () => {
  const LONG =
    'I see, so the bus stops at ten, and after that everyone who works late has to pay for a taxi, which costs more than dinner. What happened next?'
  it('cuts long sentences at commas and loses nothing', () => {
    const p = voicePieces('partner', LONG)
    expect(p.join(' ')).toBe(LONG)
    expect(p.length).toBeGreaterThan(3)
  })
  it('leaves short sentences whole', () =>
    expect(voicePieces('partner', 'I know what you mean. That sounds hard to me.')).toEqual([
      'I know what you mean.',
      'That sounds hard to me.',
    ]))
  it('starts at once on a fast computer, and waits on a slow one', () => {
    const p = voicePieces('partner', LONG)
    expect(canStart(p, 1, 0.2)).toBe(true)
    expect(canStart(p, 1, 1.5)).toBe(false)
    expect(canStart(p, p.length, 1.5)).toBe(true)
  })
})
