import { Annotation, END, START, StateGraph, type BaseCheckpointSaver } from '@langchain/langgraph/web'
import { ASKS, FIXED, HABITS, SKILLS, TOOLS, type Level, type SkillId } from '../curriculum.ts'
import { allowed, choose, facts, good, isTalk, score, weakest, type Evidence } from './agent.ts'
import { habitsIn, heardTwice, judge, pieces, rewrite, saidIt } from './coach.ts'
import { direct, fairChance } from './director.ts'
import { carriedOutcome, examine, levelUp, remember } from './examiner.ts'
import { stateOf } from './habits.ts'
import { OWN, situationBy } from '../situations.ts'
import { speakAs } from './partner.ts'
import { makePlan } from './planner.ts'
import { example, secondLook } from './review.ts'
import { check } from './skills.ts'
import type { Heard, Line, MemoryStore, Move, Note, Pattern, Plan, Result, Step, Think, Turn, Unit } from './state.ts'

const last = <T>(d: T) => Annotation<T>({ reducer: (_, b) => b, default: () => d })
const list = <T>() => Annotation<T[]>({ reducer: (a, b) => a.concat(b), default: () => [] })

/** Shared state. Plain data only, so a talk can be saved at every step, picked up after a crash, or rewound when the learner keeps talking. */
export const TalkState = Annotation.Root({
  skill: last<SkillId>('detail'),
  level: last<Level>(1),
  /** Their own subject, or empty. */ topic: last(''),
  title: last(''),
  memory: last<MemoryStore | null>(null),
  plan: last<Plan | null>(null),
  turns: last<Turn[]>([]),
  /** What this partner has done so far, and what comes next. */
  moves: last<Move[]>([]),
  next: last<Move>('open'),
  /** Everything said to the learner, in order. The app speaks whatever is new. */
  lines: list<Line>(),
  /** Written by the app: what was said, or what the learner chose. */
  heard: last<Heard | null>(null),
  wrap: last(false),
  skip: last(false),
  reject: last(false),
  unsafe: last(false),
  units: last<Unit[]>([]),
  read: last(0),
  patterns: last<Pattern[]>([]),
  steps: last<Step[]>([]),
  over: last(false),
  result: last<Result | null>(null),
  notes: list<Note>(),
})
export type Talk = typeof TalkState.State

export interface Deps {
  think: Think
  /** True while a chat model is loaded. */
  smart: () => boolean
  /** Listens again to one answer with a second model. Null if it can't. */
  relisten: (turn: number) => Promise<string | null>
  now?: () => number
}

/** Places where the graph stops and waits for the learner. */
export const WAITS = ['hear', 'retry', 'drill'] as const

/** The situation this talk is set in. Null when they brought their own subject. */
export const setting = (s: Pick<Talk, 'skill' | 'topic' | 'title'>) => (s.topic ? null : situationBy(s.skill, s.title))

/** In a second conversation, without help? */
export const again = (s: Pick<Talk, 'steps'>) => {
  const x = s.steps.at(-1)
  return !!x && isTalk(x.tool) && !x.result
}
const here = (s: Talk) => (again(s) ? s.steps.length : 0)
const levelNow = (s: Talk): Level => (again(s) ? s.steps.at(-1)!.level! : s.plan!.level)
const partnerSays = (text: string): Line => ({ by: 'partner', text, from: 'prepared' })
const coachSays = (text: string): Line => ({ by: 'coach', text, from: 'prepared' })
const evidence = (s: Talk): Evidence => ({
  skill: s.skill,
  level: s.plan!.level,
  turns: s.turns,
  patterns: s.patterns,
  steps: s.steps,
  memory: s.memory!,
  maxSteps: s.plan!.maxSteps,
})

export function buildGraph(d: Deps, checkpointer: BaseCheckpointSaver) {
  const now = () => (d.now ?? Date.now)()
  const setStep = (s: Talk, x: Partial<Step>) => s.steps.map((y, i) => (i === s.steps.length - 1 ? { ...y, ...x } : y))
  /** The rules have one idea of what a good answer looks like. Before anything is scored, the model reads the ones they turned down. */
  const lookAgain = async (s: Talk, step: number) => {
    const turns = [...s.turns],
      notes: Note[] = []
    for (const [i, t] of turns.entries())
      if (t.step === step && !t.hit && (await secondLook(d.think, s.skill, t.text))) {
        turns[i] = { ...t, hit: true, missing: '' }
        notes.push({
          agent: 'Observer',
          saw: `“${short(t.text)}”`,
          did: 'Counted it after a second look',
          why: 'The rules missed it. The chat model read it and saw the skill.',
        })
      }
    return { turns, notes }
  }
  const wrapped = (s: Talk) => s.wrap && s.steps.length > 0

  return (
    new StateGraph(TalkState)
      .addNode('planner', (s) => makePlan(s.skill, s.memory!, s.level, now()))

      // --- The conversation --------------------------------------------------
      .addNode('partner', async (s) => {
        if (s.next === 'open')
          return { moves: ['open' as Move], lines: [partnerSays(setting(s)?.ask ?? OWN[s.skill].ask)] }
        const turns = s.turns.filter((t) => t.step === here(s))
        const line = await speakAs(d.think, {
          level: levelNow(s),
          about: s.memory!.about,
          topic: s.topic,
          situation: setting(s),
          move: s.next,
          turns,
          earlier: s.lines.filter((l) => l.by === 'partner').map((l) => l.text),
        })
        return {
          lines: [line],
          moves: [...s.moves, s.next],
          notes: [
            {
              agent: 'Partner' as const,
              saw: `“${short(turns.at(-1)?.text ?? '')}”`,
              did: line.from === 'model' ? 'Wrote a reply to what you said' : 'Used a prepared line',
              why:
                line.from === 'model'
                  ? 'The Director chose the aim. The model chose the words, and they passed the checks.'
                  : d.smart()
                    ? 'Nothing the model wrote passed the checks.'
                    : 'The light coach has no chat model.',
            },
          ],
        }
      })
      // Waits here for the learner. The app fills in `heard`, or sets `wrap`.
      .addNode('hear', (s) => {
        if (!s.heard) return {}
        const v = check(s.skill, s.heard.text),
          move = s.moves.at(-1)!,
          counts = fairChance(s.skill, move)
        const turn: Turn = {
          ...s.heard,
          step: here(s),
          asked: s.lines.filter((l) => l.by === 'partner').at(-1)!.text,
          move,
          hit: v.hit,
          missing: v.missing,
          counts,
        }
        return {
          turns: [...s.turns, turn],
          heard: null,
          notes: [
            {
              agent: 'Observer' as const,
              saw: `“${short(turn.text)}”`,
              did: v.hit ? `Showed “${SKILLS[s.skill].name}”` : v.missing,
              why: counts
                ? 'It counts, because nobody nudged you.'
                : 'It doesn’t count, because you were nudged or it wasn’t the moment for it.',
            },
          ],
        }
      })
      .addNode('director', (s) => {
        const { move, note } = direct({
          plan: { ...s.plan!, level: levelNow(s) },
          again: again(s),
          turns: s.turns.filter((t) => t.step === here(s)),
          moves: s.moves,
          unsafe: s.unsafe,
          wrap: s.wrap,
        })
        return { next: move, wrap: false, unsafe: false, notes: [note] }
      })
      .addNode('bye', () => ({ lines: [partnerSays(FIXED.partner.bye), coachSays(FIXED.coach.start)] }))
      .addNode('scored', async (s) => {
        const { turns, notes } = await lookAgain(s, s.steps.length)
        const r = score(turns, s.steps.length),
          ok = good(s.skill, r)
        return {
          turns,
          steps: setStep(s, {
            result: ok ? 'worked' : 'not yet',
            found: `${r.hit} of ${r.of} answers showed the skill, without help`,
          }),
          notes: [
            ...notes,
            {
              agent: 'Observer' as const,
              saw: `${r.hit} of ${r.of} answers, without help`,
              did: ok ? 'That’s the skill, on your own' : 'Not yet on your own',
              why: `This skill needs ${Math.round(SKILLS[s.skill].need * 100)}% of the answers. Back to the agent.`,
            },
          ],
        }
      })

      // --- Reading every sentence --------------------------------------------
      .addNode('gather', async (s) => ({
        ...(s.read ? {} : await lookAgain(s, 0)),
        units: [...s.units, ...pieces(s.turns, s.read)],
        read: s.turns.length,
      }))
      .addNode('coach', async (s) => {
        const units = [...s.units]
        for (const [i, u] of units.entries())
          if (u.state === 'new') {
            const say = await rewrite(d.think, u.text, u.tell)
            units[i] = say
              ? { ...u, say, attempt: u.attempt + 1, tell: undefined, state: 'drafted' }
              : { ...u, state: 'fine' }
          }
        return { units }
      })
      .addNode('critic', async (s) => {
        const units = [...s.units],
          notes: Note[] = []
        for (const [i, u] of units.entries())
          if (u.state === 'drafted') {
            const v = await judge(d.think, u.text, u.say!, s.turns[u.turn]!.text)
            if (v.ok) {
              units[i] = { ...u, state: 'better', kind: v.kind }
              continue
            }
            const more = !v.same && u.attempt < 2
            units[i] = more
              ? { ...u, state: 'new', tell: v.tell }
              : { turn: u.turn, text: u.text, attempt: u.attempt, state: 'fine' }
            if (!v.same)
              notes.push({
                agent: 'Critic',
                saw: `“${u.say}”`,
                did: more ? 'Rejected it and asked the Coach for another' : 'Rejected it again and dropped it',
                why: v.why,
              })
          }
        return { units, notes: notes.slice(0, 4) }
      })
      .addNode('listener', async (s) => {
        // Before anything is shown, a second model listens to the answers the examples came from.
        let units = s.units,
          dropped = 0
        const second = new Map<number, string | null>(),
          watch = s.plan!.watch
        for (let pass = 0; pass < 3; pass++) {
          let changed = false
          for (const p of habitsIn(units, watch)) {
            const { turn, from } = p.examples[0]!
            if (!second.has(turn)) second.set(turn, await d.relisten(turn))
            const other = second.get(turn)
            if (other && !heardTwice(from, other)) {
              units = units.map((u) =>
                u.turn === turn && u.text === from ? { turn, text: from, attempt: 2, state: 'fine' as const } : u,
              )
              dropped++
              changed = true
            }
          }
          if (!changed) break
        }
        const patterns = habitsIn(units, watch),
          checked = [...second.values()].filter(Boolean).length,
          better = units.filter((u) => u.state === 'better').length
        return {
          units,
          patterns,
          notes: [
            {
              agent: 'Coach' as const,
              saw: `Everything you said: ${units.length} pieces`,
              did: `${units.length - better} were fine. ${better ? `The other ${better} come down to ${patterns.length} ${patterns.length === 1 ? 'habit' : 'habits'}` : 'Nothing to fix'}`,
              why: 'Ten corrections are noise. One habit you can change.',
            },
            ...(checked
              ? [
                  {
                    agent: 'Listener' as const,
                    saw: `${checked} of your answers`,
                    did: `Listened again with a second, different model${dropped ? `, and dropped ${dropped} it could not confirm` : ''}`,
                    why: 'You should never be corrected for something you did not say.',
                  },
                ]
              : []),
          ],
        }
      })

      // --- The agent loop: choose a tool, run it, check it, choose again -----
      .addNode('agent', async (s) => {
        const at = evidence(s),
          options = allowed(at),
          c = await choose(d.think, at),
          k = SKILLS[s.skill]
        const who = {
          model: 'The chat model chose this, twice, with the tools in opposite orders.',
          rules: `The rules chose this (${c.call}).`,
          'only choice': 'It was the only step that made sense.',
        }[c.by]
        const why =
          c.tool === 'finish' &&
          !good(s.skill, score(s.turns, s.steps.map((x) => isTalk(x.tool)).lastIndexOf(true) + 1))
            ? 'Enough for one day. This skill will come up again.'
            : TOOLS[c.tool].because
        const step: Step = { tool: c.tool, why, by: c.by, tries: 0 },
          lines: Line[] = []
        if (c.tool === 'retry_moment') {
          step.turn = weakest(at)
          step.missing = s.turns[step.turn]!.missing
          lines.push(coachSays(k.retry))
        }
        if (c.tool === 'fix_sentence') {
          step.pattern = s.patterns.findIndex((p) => !p.said)
          lines.push(coachSays(FIXED.coach.fix), {
            by: 'coach',
            text: s.patterns[step.pattern]!.examples[0]!.say,
            from: 'model',
          })
        }
        if (isTalk(c.tool)) {
          step.level = c.tool === 'harder_partner' ? (Math.min(3, s.plan!.level + 1) as Level) : s.plan!.level
          // The same situation, one step further. A new subject here would feel like a new test.
          const used = s.lines.map((l) => l.text),
            next = [setting(s)?.again, OWN[s.skill].again, ...ASKS.follow].find((x) => x && !used.includes(x))
          lines.push(
            coachSays(c.tool === 'harder_partner' ? FIXED.coach.harder : FIXED.coach.again),
            partnerSays(next ?? ASKS.more[0]),
          )
        }
        return {
          steps: [...s.steps, step],
          lines,
          moves: ['open' as Move],
          notes: [
            {
              agent: 'Agent' as const,
              call: c.by === 'rules' ? `${c.tool}()` : c.call,
              saw: `${facts(at).join(' ')} Could choose: ${options.map((t) => TOOLS[t].name.toLowerCase()).join(', ')}.`,
              did: TOOLS[c.tool].name,
              why: `${why} ${who}`,
            },
          ],
        }
      })
      // Waits while they answer one question again.
      .addNode('retry', async (s) => {
        if (s.wrap) return {}
        const step = s.steps.at(-1)!
        if (s.skip)
          return { skip: false, steps: setStep(s, { result: 'skipped', found: 'they skipped it' }), notes: skipped }
        const old = s.turns[step.turn!]!,
          first = check(s.skill, s.heard!.text)
        const v = first.hit || !(await secondLook(d.think, s.skill, s.heard!.text)) ? first : { hit: true, missing: '' }
        const tries = step.tries + 1,
          more = !v.hit && tries < 2
        // They always try first. Only after two tries do they hear one way to say it, built from their own answer.
        const shown = v.hit || more ? null : await example(d.think, s.skill, old.asked, s.heard!.text)
        const turn: Turn = {
          ...s.heard!,
          step: s.steps.length,
          asked: old.asked,
          move: old.move,
          hit: v.hit,
          missing: v.missing,
          counts: false,
        }
        return {
          heard: null,
          turns: [...s.turns, turn],
          steps: setStep(s, {
            tries,
            missing: v.missing,
            ...(shown ? { shown } : {}),
            ...(more
              ? {}
              : {
                  result: v.hit ? ('worked' as const) : ('not yet' as const),
                  found: v.hit
                    ? `redone well after ${tries} ${tries === 1 ? 'try' : 'tries'}`
                    : 'still hard after two tries',
                }),
          }),
          lines: v.hit
            ? [coachSays(FIXED.coach.worked)]
            : more
              ? [coachSays(FIXED.coach.almost)]
              : shown
                ? [coachSays(FIXED.coach.show), { by: 'coach' as const, text: shown, from: 'model' as const }]
                : [coachSays(FIXED.coach.sample), coachSays(SKILLS[s.skill].strong)],
          notes: [
            {
              agent: 'Observer' as const,
              saw: `“${short(turn.text)}”`,
              did: v.hit ? 'That’s it' : v.missing,
              why: v.hit
                ? 'Checked with the same rules as your first answer.'
                : more
                  ? 'One more try, with exactly what is missing.'
                  : shown
                    ? 'Two tries, then one way to say it, built from your own answer.'
                    : 'Two tries, then the example for this skill.',
            },
          ],
        }
      })
      // Waits while they say one better sentence.
      .addNode('drill', (s) => {
        if (s.wrap) return {}
        const step = s.steps.at(-1)!,
          at = step.pattern!,
          p = s.patterns[at]!,
          x = p.examples[0]!
        const put = (q: Pattern) => s.patterns.map((y, i) => (i === at ? q : y))
        if (s.skip)
          return {
            skip: false,
            patterns: put({ ...p, said: 'skipped' }),
            steps: setStep(s, { result: 'skipped', found: 'they skipped it' }),
            notes: skipped,
          }
        if (s.reject) {
          const examples = p.examples.slice(1),
            units = s.units.map((u) =>
              u.text === x.from ? { turn: u.turn, text: u.text, attempt: 2, state: 'fine' as const } : u,
            )
          const notes: Note[] = [
            {
              agent: 'Coach',
              saw: 'You said that was not what you said',
              did: examples.length ? 'Dropped it and used another example' : 'Dropped it',
              why: 'You know what you said better than the microphone does.',
            },
          ]
          return examples.length
            ? {
                reject: false,
                heard: null,
                units,
                notes,
                patterns: put({ ...p, examples, count: p.count - 1 }),
                lines: [{ by: 'coach' as const, text: examples[0]!.say, from: 'model' as const }],
              }
            : {
                reject: false,
                heard: null,
                units,
                notes,
                patterns: put({ ...p, count: 0, said: 'skipped' }),
                steps: setStep(s, { result: 'skipped', found: 'it was misheard' }),
              }
        }
        const said = s.heard?.text ?? '',
          ok = saidIt(x.from, x.say, said),
          tries = p.tries + 1,
          more = !ok && tries < 2
        return {
          heard: null,
          patterns: put({ ...p, tries, ...(more ? {} : { said: ok ? ('said' as const) : ('tried' as const) }) }),
          steps: setStep(s, {
            tries,
            ...(more
              ? {}
              : {
                  result: ok ? ('worked' as const) : ('not yet' as const),
                  found: ok ? 'they said it well' : 'not quite there yet',
                }),
          }),
          lines: more
            ? [coachSays(FIXED.coach.almost), { by: 'coach' as const, text: x.say, from: 'model' as const }]
            : [coachSays(ok ? FIXED.coach.worked : FIXED.coach.on)],
          notes: [
            {
              agent: 'Coach' as const,
              saw: `“${short(said)}”`,
              did: ok ? 'Moved on' : more ? 'Asked for one more try' : 'Moved on anyway',
              why: ok
                ? 'You said it in your own voice.'
                : more
                  ? 'The new part was not there yet.'
                  : 'Two tries is enough. Using it for real works better.',
            },
          ],
        }
      })

      // --- The end -----------------------------------------------------------
      .addNode('close', (s) => {
        const steps = s.steps.map((x) =>
          x.result || x.tool === 'finish' ? x : { ...x, result: 'skipped' as const, found: 'they stopped here' },
        )
        return {
          over: true,
          wrap: false,
          steps,
          lines: [coachSays(levelUp(s.plan!, s.turns, steps, s.memory!) ? FIXED.coach.up : FIXED.coach.close)],
        }
      })
      .addNode('examiner', (s) => ({
        result: examine({
          plan: s.plan!,
          turns: s.turns,
          units: s.units,
          steps: s.steps,
          memory: s.memory!,
          carried: carriedOutcome(s.plan!.watch, s.turns, s.units, d.smart()),
        }),
      }))
      .addNode('remember', (s) => {
        const memory = remember(
            s.memory!,
            s.title || s.topic || SKILLS[s.skill].name,
            s.turns,
            s.units,
            s.steps,
            s.result!,
            now(),
          ),
          r = s.result!
        const c = r.carried,
          h = c ? memory.habits[c.kind]! : null
        const verdict: Note[] = c
          ? [
              {
                agent: 'Memory',
                saw: `${HABITS[c.kind].name}, from an earlier talk`,
                did:
                  c.outcome === 'not tested'
                    ? 'Not tested. Its record stays as it was'
                    : c.outcome === 'held'
                      ? `Held. It is now ${stateOf(h!)}`
                      : 'Slipped. It needs another go',
                why:
                  c.outcome === 'not tested'
                    ? 'The talk never really needed it, and silence proves nothing.'
                    : c.outcome === 'held'
                      ? 'Two clean talks, days apart, make it steady.'
                      : 'It will come back.',
              },
            ]
          : []
        return {
          memory,
          notes: [
            ...verdict,
            {
              agent: 'Memory' as const,
              saw: `${SKILLS[s.skill].name}: ${r.first.hit} of ${r.first.of} at first${r.again ? `, ${r.again.hit} of ${r.again.of} on your own` : ''}`,
              did: r.up ? `Saved: level ${r.up} reached` : 'Saved. Same level next time',
              why: 'Only what you did without help moves a level.',
            },
          ],
        }
      })

      .addEdge(START, 'planner')
      .addEdge('planner', 'partner')
      .addEdge('partner', 'hear')
      .addConditionalEdges('hear', (s) => (wrapped(s) ? 'close' : 'director'), ['close', 'director'])
      .addConditionalEdges('director', (s) => (s.next !== 'pause' ? 'partner' : again(s) ? 'scored' : 'bye'), [
        'partner',
        'scored',
        'bye',
      ])
      .addEdge('bye', 'gather')
      .addEdge('scored', 'agent')
      .addEdge('gather', 'coach')
      .addEdge('coach', 'critic')
      .addConditionalEdges(
        'critic',
        (s) => (s.units.some((u) => u.state === 'new') ? 'coach' : s.over ? 'examiner' : 'listener'),
        ['coach', 'examiner', 'listener'],
      )
      .addEdge('listener', 'agent')
      .addConditionalEdges(
        'agent',
        (s) =>
          (
            ({
              finish: 'close',
              go_again: 'hear',
              harder_partner: 'hear',
              fix_sentence: 'drill',
              retry_moment: 'retry',
            }) as const
          )[s.steps.at(-1)!.tool],
        ['close', 'hear', 'drill', 'retry'],
      )
      .addConditionalEdges('retry', (s) => (s.wrap ? 'close' : s.steps.at(-1)!.result ? 'agent' : 'retry'), [
        'close',
        'agent',
        'retry',
      ])
      .addConditionalEdges('drill', (s) => (s.wrap ? 'close' : s.steps.at(-1)!.result ? 'agent' : 'drill'), [
        'close',
        'agent',
        'drill',
      ])
      .addEdge('close', 'gather')
      .addEdge('examiner', 'remember')
      .addEdge('remember', END)
      .compile({ checkpointer, interruptBefore: [...WAITS] })
  )
}
export type Graph = ReturnType<typeof buildGraph>

const skipped: Note[] = [{ agent: 'Agent', saw: 'You skipped it', did: 'Chose again', why: 'You are in charge.' }]
const short = (t: string) => {
  const w = t.split(/\s+/)
  return w.length > 12 ? `${w.slice(0, 12).join(' ')}…` : t
}
