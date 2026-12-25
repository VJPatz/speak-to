import { MemorySaver } from '@langchain/langgraph/web'
import { describe, expect, it } from 'vitest'
import { allowed, byRule, choose, parseCall, score, weakest, type Evidence } from '../src/agents/agent.ts'
import { habitsIn, heardTwice, judge, marks, pieces, ruleFix, saidIt } from '../src/agents/coach.ts'
import { direct, fairChance, type Scene } from '../src/agents/director.ts'
import { talkHabit } from '../src/agents/examiner.ts'
import { buildGraph, type Talk } from '../src/agents/graph.ts'
import { speakAs, usable } from '../src/agents/partner.ts'
import { APART, carry, DAY, held, need, RECHECK, slip, stateOf, tested, updateHabits } from '../src/agents/habits.ts'
import { levelFor, makePlan, plan as rank } from '../src/agents/planner.ts'
import { check, details, isVague, vagueWord } from '../src/agents/skills.ts'
import {
  emptyMemory,
  withCache,
  type Heard,
  type MemoryStore,
  type Move,
  type Pattern,
  type Step,
  type Think,
  type Turn,
  type Unit,
} from '../src/agents/state.ts'
import {
  allLines,
  ASKS,
  FIXED,
  HABITS,
  isRecorded,
  lineId,
  SKILL_IDS,
  SKILLS,
  type Kind,
  type SkillId,
  type Tool,
} from '../src/curriculum.ts'
import { SITUATIONS } from '../src/situations.ts'
import { FRESH, TUNE } from '../evals/answers.ts'
import { tokens } from '../src/text.ts'

const none: Think = async () => null
const yes: Think = async () => 'YES'
const heard = (text: string): Heard => ({ text, startMs: 500, segments: [], helps: 0, ms: tokens(text).length * 450 })
const turn = (text: string, o: Partial<Turn> = {}, skill: SkillId = 'detail'): Turn => ({
  ...heard(text),
  step: 0,
  asked: 'Q?',
  move: 'follow',
  counts: true,
  ...check(skill, text),
  ...o,
})
const past = (skill: SkillId, up = true): MemoryStore['history'][number] => ({
  skill,
  title: skill,
  date: 0,
  level: 1,
  up,
  first: { hit: 1, of: 4 },
  again: { hit: 3, of: 3 },
  spokenMs: 60000,
  words: 100,
})
const LONG = 'I usually go to a small place near the station because the food is cheap and the owner knows me.'
const VAGUE = 'It was very nice and I enjoyed a lot, many good things.'
const REAL = 'We had twelve customers on Friday, and one of them broke a chair near the window.'

describe('what people say', () => {
  it('gives every recorded line its own file', () =>
    expect(new Set(allLines().map(lineId)).size).toBe(allLines().length))
  it('names a recording after its words, so sound and screen can never differ', () =>
    expect(lineId({ by: 'partner', text: 'Hi.' })).not.toBe(lineId({ by: 'coach', text: 'Hi.' })))
  it('knows which lines are recorded', () => {
    expect(isRecorded('partner', ASKS.why[0])).toBe(true)
    expect(isRecorded('coach', ASKS.why[0])).toBe(false)
  })
})

const T0 = 1000 * DAY
const slipped = (kind: Kind, at = T0): MemoryStore => ({
  ...emptyMemory(),
  habits: { [kind]: slip(undefined, at) },
  history: [past('detail')],
})

describe('The six skills', () => {
  it.each(SKILL_IDS)('%s: the strong example passes and the weak one does not', (s) => {
    expect(check(s, SKILLS[s].strong)).toEqual({ hit: true, missing: '' })
    expect(check(s, SKILLS[s].weak).hit).toBe(false)
  })
  it.each(SKILL_IDS)('%s: gets the labelled answers right', (s) => {
    for (const x of TUNE[s].y) expect(check(s, x).hit, x).toBe(true)
    for (const x of TUNE[s].n) expect(check(s, x).hit, x).toBe(false)
  })
  it('lets almost nothing weak through on answers it was not written for', () => {
    const weak = SKILL_IDS.flatMap((s) => FRESH[s].n.map((x) => check(s, x).hit)),
      strong = SKILL_IDS.flatMap((s) => FRESH[s].y.map((x) => check(s, x).hit))
    expect(weak.filter(Boolean).length / weak.length).toBeLessThan(0.1)
    expect(strong.filter(Boolean).length / strong.length).toBeGreaterThan(0.9)
  })
  it('always says exactly what is missing', () => {
    expect(check('detail', VAGUE).missing).toMatch(/“Nice” could be anything/)
    expect(check('reason', 'I like it because it is good.').missing).toMatch(/nothing real after it/)
    expect(
      check(
        'story',
        'On Monday I went to the station, bought a ticket and took the wrong train to a city I did not know.',
      ).missing,
    ).toMatch(/before the end/)
    expect(check('askback', 'And what about you these days?').missing).toMatch(/one thing about yourself first/)
    for (const s of SKILL_IDS) for (const x of TUNE[s].n) expect(check(s, x).missing.length).toBeGreaterThan(15)
  })
  it('does not take background for the point', () => {
    expect(
      check(
        'point',
        'I work in hotel. I like people, but night no good for me. I get tired easy. Plus, I try to study, you know? In morning, I wake up, feel good. But night I just don’t feel right.',
      ).hit,
    ).toBe(false)
    expect(
      check('point', 'I want to stop working nights. I study in the morning, and I fall asleep in class.').hit,
    ).toBe(true)
    expect(check('point', 'Studying. I want to study, because I never finished my degree.').hit).toBe(true)
  })
  it('knows a vague answer, however long it is', () => {
    expect(isVague(VAGUE)).toBe(true)
    expect(isVague(`${VAGUE} ${VAGUE} The people are very good and everything was great.`)).toBe(true)
    expect(isVague(REAL)).toBe(false)
    expect(vagueWord('Work is fine, some issues only.')!.ask).toMatch(/What kind of problem/)
    expect(details('I fixed two bikes on Sunday')).toEqual(expect.arrayContaining(['fixed', 'two', 'bikes']))
  })
})

describe('Habits over time', () => {
  it('needs two clean talks, days apart, to be steady', () => {
    let h = slip(undefined, T0)
    expect(stateOf(h)).toBe('needs another go')
    h = held(h, T0 + DAY)
    expect(stateOf(h)).toBe('settling')
    h = held(h, T0 + DAY + 3600000)
    expect(stateOf(h), 'twice in one day is one success').toBe('settling')
    h = held(h, T0 + DAY + APART)
    expect(stateOf(h)).toBe('steady')
    expect(h.due).toBe(T0 + DAY + APART + RECHECK)
  })
  it('starts again after a slip, even weeks later', () =>
    expect(stateOf(slip(held(held(slip(undefined, T0), T0 + DAY), T0 + 9 * DAY), T0 + 40 * DAY))).toBe(
      'needs another go',
    ))
  it('leaves the record alone when nothing was tested', () => {
    const m = slipped('past')
    expect(updateHabits(m, [], { kind: 'past', outcome: 'not tested' }, T0 + 9 * DAY)).toEqual(m.habits)
    expect(updateHabits(m, [], null, T0 + 9 * DAY)).toEqual(m.habits)
  })
  it('asks for real evidence before it calls a habit tested', () => {
    const t = [
      turn(
        'Yesterday I went to the market and bought fish, and then we ate it by the river with my brother and his friends.',
      ),
    ]
    expect(tested('past', t, true)).toBe(true)
    expect(
      tested(
        'past',
        [turn('I like fish and I often eat it by the river with my brother and all of his friends from work.')],
        true,
      ),
    ).toBe(false)
    expect(tested('past', t, false), 'the light coach cannot hear most slips, so its silence proves nothing').toBe(
      false,
    )
    expect(
      tested(
        'time',
        [
          turn(
            'I have lived here for eight years, near the river, with my brother and my mother, and I really like it.',
          ),
        ],
        false,
      ),
    ).toBe(true)
  })
})

describe('Planner', () => {
  const at = (o: Partial<MemoryStore>) => rank({ ...emptyMemory(), ...o }, T0 + DAY)
  it('starts with being specific, and says why', () => {
    expect(at({})[0]).toMatchObject({ skill: 'detail', level: 1 })
    expect(at({})[0]!.why).toMatch(/start/)
  })
  it('puts first what the evidence says is missing', () => {
    const p = at({
      history: [past('story')],
      skills: { story: { level: 1, last: T0, times: 1 } },
      seen: { reason: { hit: 1, of: 7 }, detail: { hit: 6, of: 7 } },
    })
    expect(p[0]!.skill).toBe('reason')
    expect(p[0]!.why).toBe('In your last talk, 1 of 7 answers did this.')
  })
  it('moves on after a level, and stays after a near miss', () => {
    expect(
      at({ history: [past('detail', true)], skills: { detail: { level: 1, last: T0, times: 1 } } })[0]!.skill,
    ).not.toBe('detail')
    expect(
      at({ history: [past('detail', false)], skills: { detail: { level: 0, last: T0, times: 1 } } })[0]!.skill,
    ).toBe('detail')
  })
  it('comes back to a finished skill weeks later', () => {
    const skills = Object.fromEntries(
      SKILL_IDS.map((s) => [s, { level: 3, last: T0, times: 3 }]),
    ) as MemoryStore['skills']
    const p = rank({ ...emptyMemory(), skills: { ...skills, push: { level: 3, last: T0 - RECHECK, times: 3 } } }, T0)
    expect(p[0]!.skill).toBe('push')
    expect(p[0]!.why).toMatch(/stuck/)
  })
  it('asks for one level more than was shown', () => {
    expect(levelFor(emptyMemory(), 'push')).toBe(1)
    expect(levelFor({ ...emptyMemory(), skills: { push: { level: 2, last: 0, times: 2 } } }, 'push')).toBe(3)
  })
  it('sets the length the learner asked for', () => {
    const m = (minutes: number) => makePlan('detail', { ...emptyMemory(), minutes }, 1, T0).plan
    expect(m(5).goalMs).toBeLessThan(m(10).goalMs)
    expect(m(15).maxSteps).toBeGreaterThan(m(5).maxSteps)
  })
  it('listens for one old habit at most, and only where the skill needs it', () => {
    expect(carry('story', slipped('past'), T0 + DAY)).toBe('past')
    expect(carry('point', slipped('past'), T0 + DAY)).toBeNull()
    for (const k of Object.keys(HABITS) as Kind[])
      if (k !== 'wording')
        expect(
          SKILL_IDS.some((s) => SKILLS[s].brings.includes(k)),
          k,
        ).toBe(true)
  })
  it('leaves a steady habit alone, then checks it weeks later', () => {
    const h = held(held(slip(undefined, T0), T0 + DAY), T0 + 5 * DAY)
    expect(need('past', h, T0 + 10 * DAY)).toBe(0)
    expect(need('past', h, T0 + 5 * DAY + RECHECK)).toBeGreaterThan(0)
  })
})

describe('Director', () => {
  const go = (skill: SkillId, texts: string[], moves: Move[], o: Partial<Scene> = {}, level: 1 | 2 | 3 = 1) =>
    direct({
      plan: makePlan(skill, { ...emptyMemory(), minutes: 15 }, level, T0).plan,
      again: false,
      turns: texts.map((t) => turn(t, { ms: 3000 }, skill)),
      moves,
      unsafe: false,
      wrap: false,
      ...o,
    }).move
  it('never agrees with a vague answer', () => {
    for (const s of SKILL_IDS)
      if (s !== 'askback') expect(go(s, [VAGUE], ['open']), s).toBe(s === 'push' ? 'push' : 'probe')
  })
  it('gives each skill a reason to be used', () => {
    expect(go('reason', ['I would choose the big city with metro and theatres.'], ['open'])).toBe('why')
    expect(go('story', ['My bicycle has two broken lamps and a red saddle.'], ['open'])).toBe('story')
    expect(go('push', ['Yes, my cousins and uncles use phones at dinner too.'], ['open'])).toBe('push')
    expect(go('askback', ['I started in the kitchen team on Monday as well.'], ['open'])).toBe('share')
  })
  it('does not press the same way twice in a row', () =>
    expect(go('detail', [VAGUE, VAGUE], ['open', 'probe'])).not.toBe('probe'))
  it('does not take “you know?” for a question', () =>
    expect(go('detail', [`${REAL} It was crazy, you know?`], ['open'])).not.toBe('answer'))
  it('answers a question', () =>
    expect(go('detail', [`${REAL} Have you ever worked in a café?`], ['open'])).toBe('answer'))
  it('makes room after a very short answer', () => expect(go('detail', ['A small café.'], ['open'])).toBe('more'))
  it('changes the subject when it has to', () =>
    expect(go('detail', [REAL], ['open'], { unsafe: true })).toBe('change'))
  it('is not an interview', () => {
    const moves: Move[] = ['open'],
      texts: string[] = []
    for (let i = 0; i < 8; i++) {
      texts.push(REAL)
      moves.push(go('detail', texts, moves))
    }
    expect(moves).toContain('share')
    expect(moves.join(' ')).not.toMatch(/(follow|push|probe|why)( (follow|push|probe|why)){2}/)
  })
  it('argues more at a higher level', () => {
    expect(go('detail', [REAL], ['open'], {}, 1)).not.toBe('push')
    expect(go('detail', [REAL], ['open'], {}, 3)).toBe('push')
  })
  it('counts only what came without a nudge', () => {
    expect(fairChance('detail', 'probe')).toBe(false)
    expect(fairChance('detail', 'follow')).toBe(true)
    expect(fairChance('push', 'follow')).toBe(false)
    expect(fairChance('push', 'push')).toBe(true)
    expect(fairChance('reason', 'more')).toBe(false)
  })
})

const H = (kind: Kind, count = 1): Pattern => ({
  kind,
  count,
  tries: 0,
  examples: [{ from: 'She work here.', say: 'She works here.', turn: 0 }],
})
const S = (tool: Tool, result: Step['result'] = 'worked', o: Partial<Step> = {}): Step => ({
  tool,
  why: '',
  by: 'model',
  tries: 1,
  result,
  found: result,
  ...o,
})
describe('The agent choosing a tool', () => {
  const at = (o: Partial<Evidence> = {}): Evidence => ({
    skill: 'detail',
    level: 1,
    turns: [turn(VAGUE), turn(VAGUE), turn(REAL)],
    patterns: [],
    steps: [],
    memory: emptyMemory(),
    maxSteps: 5,
    ...o,
  })
  const call =
    (tool: string): Think =>
    async () =>
      `{"why":"Because.","tool":"${tool}"}`
  it('is offered only what makes sense now', () => {
    expect(allowed(at({ patterns: [H('endings')] })), 'the skill comes before grammar').toEqual(['retry_moment'])
    expect(allowed(at({ steps: [S('retry_moment', 'worked', { turn: 0 })], patterns: [H('endings')] }))).toEqual([
      'retry_moment',
      'fix_sentence',
      'go_again',
    ])
    expect(allowed(at({ turns: [turn(REAL), turn(REAL), turn(REAL)] }))).toEqual(['harder_partner'])
    expect(allowed(at({ steps: [S('retry_moment', 'worked', { turn: 0 })] }))).toEqual(['retry_moment', 'go_again'])
  })
  it('never lets anyone finish without trying it on their own', () => {
    expect(
      allowed(at({ steps: [S('retry_moment'), S('retry_moment'), S('fix_sentence'), S('fix_sentence')] })),
    ).toEqual(['go_again'])
    expect(allowed(at({ steps: [S('retry_moment', 'worked', { turn: 0 }), S('fix_sentence')] }))).not.toContain(
      'finish',
    )
  })
  it('may finish, or go further, once it worked without help', () =>
    expect(allowed(at({ steps: [S('go_again')], turns: [turn(REAL, { step: 1 })] }))).toEqual([
      'finish',
      'harder_partner',
    ]))
  it('picks the moment with the most to gain', () => {
    expect(
      weakest({
        turns: [
          turn(VAGUE),
          turn(REAL, { counts: false }),
          turn(`${VAGUE} People are good.`),
          turn('It was fine, normal day only.'),
        ],
        steps: [],
      }),
    ).toBe(2)
    expect(weakest({ turns: [turn(REAL), turn(VAGUE)], steps: [S('retry_moment', 'worked', { turn: 1 })] })).toBe(-1)
    expect(score([turn(VAGUE), turn(REAL), turn(REAL, { counts: false })], 0)).toEqual({ hit: 1, of: 2 })
  })
  const after = () => at({ steps: [S('retry_moment', 'worked', { turn: 0 })], patterns: [H('endings')] })
  it('runs the model’s choice when it is steady', async () =>
    expect(await choose(call('fix_sentence'), after())).toMatchObject({ tool: 'fix_sentence', by: 'model' }))
  it('does not count a choice that changes with the order of the list', async () => {
    const first: Think = async (_, m) => `{"why":"x","tool":"${m[0]!.content.match(/\n- (\w+):/)![1]}"}`
    expect(await choose(first, after())).toMatchObject({ tool: 'go_again', by: 'rules' })
  })
  it.each([
    ['an unknown tool', '{"tool":"send_email"}'],
    ['a tool that isn’t allowed now', '{"tool":"finish"}'],
    ['no JSON', 'I would go again.'],
    ['broken JSON', '{"tool": retry'],
  ])('lets the rules decide after %s', async (_, raw) =>
    expect(await choose(async () => raw, after())).toMatchObject({ tool: 'go_again', by: 'rules' }),
  )
  it('works without a model', async () => expect(await choose(none, after())).toMatchObject({ by: 'rules' }))
  it('has rules that finish when it worked', () =>
    expect(byRule(at({ steps: [S('go_again')] }), ['finish', 'harder_partner'])).toBe('finish'))
  it('reads a tool call wrapped in other text', () =>
    expect(parseCall('Sure! {"why":"It is long.","tool":"go_again"} Hope it helps')).toEqual({ tool: 'go_again' }))
})

describe('Partner guardrail', () => {
  const ok = (raw: string, said = 'I made a website for my uncle.', ask = true) =>
    usable(raw, said, ['I got lost twice yesterday. What should I know about this area?'], ask)
  it('drops the reflex praise and the extra questions', () =>
    expect(ok('That’s great! My uncle still uses paper. Does yours like it? Did he pay you?')).toBe(
      'My uncle still uses paper. Does yours like it?',
    ))
  it('never sounds like a call centre', () => expect(ok('Sure, feel free to ask.', undefined, false)).toBeNull())
  it.each([
    ['no question', 'My uncle uses paper.'],
    ['AI talk', 'As an AI, I have no uncle. What do you think?'],
    ['said before', 'What should I know about this area?'],
    ['teaching', 'Your English is good. What else?'],
  ])('drops %s', (_, raw) => expect(ok(raw)).toBeNull())
  it('drops the learner’s own question handed back', () =>
    expect(ok('Which food do you like most in winter?', 'Which food do you like most in winter?')).toBeNull())
  it('can leave the space open', () =>
    expect(ok('My uncle still uses paper. Does yours?', undefined, false)).toBe('My uncle still uses paper.'))
})

describe('Coach and Critic', () => {
  it('leaves “you know?” alone', async () =>
    expect(await judge(yes, 'And I want to go home, you know?', 'And I want to go home, do you know?')).toMatchObject({
      ok: false,
    }))
  it('leaves half sentences alone', async () =>
    expect(await judge(yes, 'Learn how, many years ago.', 'Learn how to, many years ago.')).toMatchObject({
      ok: false,
    }))
  it.each<[string, string, Kind | null]>([
    ['I am working here since three years.', 'I have been working here for three years.', 'time'],
    ['I am working there since two years ago.', 'I have been working there for two years.', 'time'],
    ['He didn’t went there.', 'He didn’t go there.', 'past'],
    ['She work in a bank.', 'She works in a bank.', 'endings'],
    ['My sister work there, and she know him.', 'My sister works there, and she knows him.', 'endings'],
    [
      'My brother and I like it, and I let my sister cook.',
      'My brother and I like it, and I let my sister cook.',
      null,
    ],
    ['Does she work in a bank?', 'Does she work in a bank?', null],
    ['I went home early.', 'I went home early.', null],
  ])('rule: %s', (a, b, k) => expect(ruleFix(a)).toEqual({ text: b, kind: k }))
  it('reads everything, and cuts long run-ons where an idea ends', () => {
    const t = turn(
      'I like it. So we were at the station and it was raining a lot and nobody told us anything about the train so we just waited there for a very long time.',
    )
    const u = pieces([t])
    expect(u.length).toBeGreaterThan(2)
    expect(u.every((x) => tokens(x.text).length <= 22)).toBe(true)
  })
  it.each([
    ['changes a number', 'We were four people on that trip.', 'We were ten people on that trip.'],
    ['adds a name', 'I fixed the printer before the exam.', 'I fixed the printer before the exam at Google.'],
    ['flips the meaning', 'I am not able to come on Friday.', 'I am able to come on Friday.'],
    ['is only a contraction', 'So I will tell him tomorrow.', 'I’ll tell him tomorrow.'],
    [
      'is only a matter of taste',
      'I usually feel better after I take a deep breath.',
      'I usually feel better after taking a deep breath.',
    ],
  ])('Critic blocks a version that %s', async (_, a, b) => expect((await judge(yes, a, b)).ok).toBe(false))
  it.each<[string, string, Kind]>([
    ['Yesterday I go to the market with my brother.', 'Yesterday I went to the market with my brother.', 'past'],
    ['My mother cook the best fish.', 'My mother cooks the best fish.', 'endings'],
    ['I work in small shop near the station.', 'I work in a small shop near the station.', 'articles'],
    ['I will meet you in Monday morning.', 'I will meet you on Monday morning.', 'links'],
    ['He going to the office by bus.', 'He is going to the office by bus.', 'helpers'],
  ])('names the habit: %s', async (a, b, kind) => expect(await judge(yes, a, b)).toEqual({ ok: true, kind }))
  it('sorts many mistakes into at most three habits, the most useful first', () => {
    const u = (kind: Kind, i: number): Unit => ({
      turn: 0,
      text: `She work here ${i} days.`,
      say: `She works here ${i} days.`,
      kind,
      attempt: 1,
      state: 'better',
    })
    const h = habitsIn([
      u('articles', 1),
      u('endings', 2),
      u('endings', 3),
      u('endings', 4),
      u('time', 5),
      u('links', 6),
      { turn: 0, text: 'Fine.', attempt: 0, state: 'fine' },
    ])
    expect(h.map((p) => [p.kind, p.count])).toEqual([
      ['endings', 3],
      ['time', 1],
      ['links', 1],
    ])
  })
  it('needs both listeners', () => {
    expect(heardTwice('I am going there since five years.', 'I am going there since five years. It is nice.')).toBe(
      true,
    )
    expect(heardTwice('I am going there since five years.', 'A man called Sing fixes ears.')).toBe(false)
  })
  it('accepts the learner’s own version', () => {
    expect(saidIt('I am having my own shop.', 'I have my own shop.', 'yes I have my own shop now')).toBe(true)
    expect(saidIt('She work in a bank.', 'She works in a bank.', 'she work in a bank')).toBe(false)
  })
  it('marks only what is new', () =>
    expect(
      marks('I am going there since five years.', 'I have been going there for five years.')
        .filter((m) => m.fresh)
        .map((m) => m.word),
    ).toEqual(['have', 'been', 'for']))
})

it('says one thing about the conversation itself', () => {
  expect(talkHabit([turn(LONG), turn(LONG), turn(LONG), turn(LONG)], 30, 'detail')).toMatch(/never asked anything back/)
  expect(
    talkHabit([turn('Do you like it?'), turn(LONG), turn('Where are you from?'), turn(LONG)], 30, 'detail'),
  ).toMatch(/asked them 2 things/)
})

const FIX = 'I am working there since five years, and my sister work there too.'
interface Do {
  skill?: SkillId
  level?: 1 | 2 | 3
  memory?: Partial<MemoryStore>
  tell?: string[]
  retry?: string
  again?: string
  skip?: boolean
  reject?: boolean
  wrapAt?: string
  wrapAfter?: number
  relisten?: string
  fix?: (x: string) => string
}
async function run(think: Think, o: Do = {}) {
  const graph = buildGraph(
    { think: withCache(think), smart: () => think !== none, relisten: async () => o.relisten ?? null, now: () => T0 },
    new MemorySaver(),
  )
  const cfg = { configurable: { thread_id: Math.random().toString() }, recursionLimit: 80 }
  let s = (await graph.invoke(
    {
      skill: o.skill ?? 'detail',
      level: o.level ?? 1,
      title: SITUATIONS[o.skill ?? 'detail'][0]!.title,
      memory: { ...emptyMemory(), minutes: 5, ...o.memory },
    },
    cfg,
  )) as Talk
  const stops: string[] = []
  let told = 0
  for (let i = 0; i < 60; i++) {
    const at = (await graph.getState(cfg)).next[0]
    if (!at) return { s, stops }
    stops.push(at)
    const step = s.steps?.at(-1),
      p = s.patterns?.[step?.pattern ?? 0]
    const update: Partial<Talk> =
      o.wrapAt === at && stops.filter((x) => x === at).length > (o.wrapAfter ?? 0)
        ? { wrap: true, heard: null }
        : at === 'hear'
          ? { heard: heard(step ? (o.again ?? REAL) : ((o.tell ?? [VAGUE, FIX, VAGUE, REAL])[told++] ?? VAGUE)) }
          : o.skip
            ? { skip: true }
            : at === 'drill' && o.reject
              ? { reject: true }
              : at === 'drill'
                ? { heard: heard((o.fix ?? ((x) => x))(p!.examples[0]!.say)) }
                : { heard: heard(o.retry ?? REAL) }
    await graph.updateState(cfg, update)
    s = (await graph.invoke(null, cfg)) as Talk
  }
  throw new Error('never ended')
}

describe('a whole session', () => {
  it('works with no model at all: talk, redo, go again, level up', async () => {
    const { s } = await run(none, { memory: { minutes: 10 } })
    expect(s.steps[0]!.tool).toBe('retry_moment')
    expect(s.steps.slice(-2).map((x) => x.tool)).toEqual(['go_again', 'finish'])
    expect(s.result).toMatchObject({ up: 1, again: { hit: 3, of: 3 } })
    expect(s.result!.first.hit).toBeLessThan(s.result!.first.of)
    expect(s.result!.redo).toEqual({ from: expect.any(String), to: REAL })
    expect(s.memory!.skills.detail).toMatchObject({ level: 1, times: 1 })
    expect(s.lines.at(-1)!.text).toMatch(/one level up/)
  })
  it('stays with one person and one situation from start to end', async () => {
    for (const skill of SKILL_IDS) {
      const { s } = await run(none, { skill, memory: { minutes: 10 } }),
        at = SITUATIONS[skill][0]!,
        lines = s.lines.filter((l) => l.by === 'partner').map((l) => l.text)
      expect(lines[0], skill).toBe(at.ask)
      if (s.steps.some((x) => x.tool === 'go_again' || x.tool === 'harder_partner'))
        expect(lines, skill).toContain(at.again)
    }
  })
  it('doubts them from the first answer when they choose “under pressure”', async () => {
    const { s } = await run(none, { level: 3, skill: 'reason', tell: [LONG, LONG, LONG] })
    expect(s.turns[1]!.move).toBe('push')
  })
  it('builds the example from what they said', async () => {
    const mine = 'My sister works in a bank, and last Friday she counted coins for two hours.'
    const { s } = await run(async (sys) => (sys.startsWith('You help someone') ? mine : null), { retry: VAGUE })
    expect(s.steps[0]!.shown).toBe(mine)
    expect(s.lines.map((l) => l.text)).not.toContain(SKILLS.detail.strong)
  })
  it('lets the model rescue a good answer, and never fail one', async () => {
    const tell = Array(8).fill('Yes, I do. Mornings are the only quiet time in my house.')
    const no = await run(none, { skill: 'reason', tell }),
      yes = await run(async (sys) => (sys.startsWith('You check spoken') ? 'YES' : null), { skill: 'reason', tell })
    expect(no.s.result!.first.hit).toBe(0)
    expect(yes.s.result!.first.hit).toBeGreaterThan(0)
    expect(yes.s.notes.map((n) => n.did)).toContain('Counted it after a second look')
    const strict = await run(async (sys) => (sys.startsWith('You check spoken') ? 'NO' : null), {
      tell: Array(8).fill(REAL),
    })
    expect(strict.s.result!.first.hit).toBe(strict.s.result!.first.of)
  })
  it('asks about the exact vague word', async () => {
    const { s } = await run(none)
    expect(s.lines.map((l) => l.text)).toContain('Nice how? What would I see if I was there?')
  })
  it('gives no level for staying vague, whatever else happens', async () => {
    for (const skill of SKILL_IDS) {
      const { s } = await run(none, {
        skill,
        tell: Array(12).fill(VAGUE),
        retry: VAGUE,
        again: VAGUE,
        memory: { minutes: 10 },
      })
      expect(s.result!.up, skill).toBeNull()
      expect(s.result!.first.hit, skill).toBe(0)
      expect(s.memory!.skills[skill]!.level).toBe(0)
    }
  })
  it('gives no level for doing it only in the retry', async () => {
    const { s } = await run(none, { retry: REAL, again: VAGUE })
    expect(s.result!.up).toBeNull()
  })
  it('shows the example only after two tries of their own', async () => {
    const { s } = await run(none, { retry: VAGUE })
    expect(s.steps[0]).toMatchObject({ tries: 2, result: 'not yet' })
    const lines = s.lines.map((l) => l.text)
    // With no model there is no example from their own words, so it is the one for this skill, with its own question on screen.
    expect(lines.slice(lines.indexOf(FIXED.coach.sample)).slice(0, 2)).toEqual([
      FIXED.coach.sample,
      SKILLS.detail.strong,
    ])
    expect(lines.filter((x) => /what’s missing/.test(x))).toHaveLength(1)
  })
  it('never repeats a line', async () => {
    const { s } = await run(none, { memory: { minutes: 15 }, tell: Array(12).fill(REAL) })
    const q = s.lines.filter((l) => l.by === 'partner').map((l) => l.text)
    expect(new Set(q).size).toBe(q.length)
  })
  it('starts the second conversation from nothing', async () => {
    const asked: string[] = []
    await run(
      async (sys, m) => {
        if (sys.includes('Never teach')) asked.push(JSON.stringify(m))
        return null
      },
      { again: 'My aunt sells flowers outside the hospital on Fridays.' },
    )
    expect(asked.at(-1)).toMatch(/flowers/)
    expect(asked.at(-1)).not.toMatch(/enjoyed a lot/)
  })
  it('never shows a correction the second listener did not hear', async () => {
    const { s, stops } = await run(none, { relisten: 'Something else entirely was said about boats and weather.' })
    expect(s.patterns).toEqual([])
    expect(stops).not.toContain('drill')
  })
  it('drops what the learner rejects', async () => {
    const { s } = await run(none, { reject: true, memory: { minutes: 15 } })
    expect(s.patterns.every((p) => p.said === 'skipped' || !p.said)).toBe(true)
  })
  it('lets the learner skip any step', async () => {
    const { s } = await run(none, { skip: true })
    expect(s.steps.some((x) => x.result === 'skipped')).toBe(true)
    expect(s.result).not.toBeNull()
  })
  it.each([
    ['retry', 0],
    ['hear', 4],
  ] as const)('can be stopped at “%s” and still ends properly', async (wrapAt, wrapAfter) => {
    const { s } = await run(none, { wrapAt, wrapAfter })
    expect(s.result).not.toBeNull()
    expect(s.memory!.history).toHaveLength(1)
  })
  it('carries an old habit in, and only then lets it move on', async () => {
    const memory = { habits: { time: slip(undefined, -DAY) }, history: [past('push')] }
    const good = (
      await run(none, {
        memory,
        tell: ['I have worked near here for six years, and I know every small shop on this street.', LONG, LONG],
      })
    ).s
    expect(good.result!.carried).toEqual({ kind: 'time', outcome: 'held' })
    const silent = (await run(none, { memory, tell: [LONG, LONG, LONG], retry: LONG, again: LONG })).s
    expect(silent.result!.carried!.outcome).toBe('not tested')
    expect(silent.memory!.habits.time).toEqual(memory.habits.time)
  })
  it('sends a bad correction back, then uses the better one', async () => {
    const versions = ['Last week my sister bought ten fish on Monday.', 'Last week my sister bought fish on Monday.']
    const { s } = await run(
      async (sys, m) =>
        sys.startsWith('Answer with only')
          ? 'YES'
          : sys.startsWith('You fix')
            ? /sister buy/.test(m[0]!.content)
              ? (versions.shift() ?? null)
              : m[0]!.content.split('\n')[0]!
            : null,
      { tell: ['Last week my sister buy fish on Monday.', LONG, LONG] },
    )
    expect(s.notes.filter((n) => n.agent === 'Critic').map((n) => n.did)).toContain(
      'Rejected it and asked the Coach for another',
    )
    expect(s.patterns[0]).toMatchObject({
      kind: 'past',
      examples: [{ say: 'Last week my sister bought fish on Monday.' }],
    })
  })
  it('rewinds when the learner carries on talking, and hears both parts as one answer', async () => {
    let slow: () => void = () => {}
    const graph = buildGraph(
      {
        think: async () => {
          await new Promise<void>((r) => {
            slow = r
          })
          return null
        },
        smart: () => true,
        relisten: async () => null,
      },
      new MemorySaver(),
    )
    const cfg = { configurable: { thread_id: 'r' }, recursionLimit: 80 }
    await graph.invoke({ skill: 'detail', level: 1, memory: emptyMemory() }, cfg)
    const before = (await graph.getState(cfg)).config
    await graph.updateState(cfg, { heard: heard('I want to work from home two days a week') })
    const stop = new AbortController()
    const running = graph.invoke(null, { ...cfg, signal: stop.signal }).catch((e: Error) => e.name)
    await new Promise((r) => setTimeout(r, 30))
    stop.abort()
    slow()
    expect(await running).toBe('AbortError')
    await graph.updateState(before, {
      heard: heard('I want to work from home two days a week because the travel takes three hours.'),
    })
    const next = graph.invoke(null, cfg)
    await new Promise((r) => setTimeout(r, 30))
    slow()
    const s = (await next) as Talk
    expect(s.turns.map((t) => t.text)).toEqual([
      'I want to work from home two days a week because the travel takes three hours.',
    ])
    expect(s.lines).toHaveLength(2)
  })
  it('picks up where it stopped after a crash', async () => {
    const a = new MemorySaver(),
      cfg = { configurable: { thread_id: 'x' }, recursionLimit: 80 },
      deps = { think: none, smart: () => false, relisten: async () => null }
    const one = buildGraph(deps, a)
    await one.invoke({ skill: 'reason', level: 1, memory: emptyMemory() }, cfg)
    await one.updateState(cfg, { heard: heard(LONG) })
    await one.invoke(null, cfg)
    const b = new MemorySaver()
    Object.assign(b, structuredClone({ storage: a.storage, writes: a.writes }))
    const two = await buildGraph(deps, b).getState(cfg)
    expect(two.next).toEqual(['hear'])
    expect((two.values as Talk).turns).toHaveLength(1)
  })
})

describe('One reply, one source', () => {
  const cue = (move: Move, said = LONG) => ({
    level: 1 as const,
    about: '',
    topic: '',
    situation: null,
    move,
    turns: [turn(said)],
    earlier: [] as string[],
  })
  it('is all the model', async () =>
    expect(await speakAs(async () => 'An owner who knows you, nice. What do you order there?', cue('follow'))).toEqual({
      by: 'partner',
      text: 'An owner who knows you, nice. What do you order there?',
      from: 'model',
    }))
  it('or all prepared', async () =>
    expect(await speakAs(none, cue('why'))).toEqual({ by: 'partner', text: ASKS.why[0], from: 'prepared' }))
  it('answers a question instead of changing the subject, even in a loose shape', async () => {
    const line = await speakAs(
      async () => 'I start at five, so I bake until noon and sleep after that.',
      cue('answer', 'What about you?'),
    )
    expect(line.from).toBe('model')
  })
  it('keeps to the situation when there is no model', async () => {
    const situation = SITUATIONS.push[0]!
    expect(situation.lines.push).toContain((await speakAs(none, { ...cue('push'), situation })).text)
    expect(situation.lines.answer).toContain(
      (await speakAs(none, { ...cue('answer', 'What do you think?'), situation })).text,
    )
  })
  it('never replies with a question that fits any conversation', async () =>
    expect((await speakAs(async () => 'How do you respond to that?', cue('push'))).from).toBe('prepared'))
  it('never lets the partner say something dangerous', async () =>
    expect((await speakAs(async () => 'You should kill him for that. What do you think?', cue('follow'))).from).toBe(
      'prepared',
    ))
  it('tells the model which word was empty', async () => {
    let seen = ''
    await speakAs(
      async (_, m) => {
        seen = m.at(-1)!.content
        return null
      },
      cue('probe', 'There were some issues but we managed.'),
    )
    expect(seen).toMatch(/I said “issues”/)
  })
})
