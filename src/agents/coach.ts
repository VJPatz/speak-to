import { HABITS, type Kind } from '../curriculum.ts'
import { agreement, countFillers, overlap, sentences, tokens } from '../text.ts'
import type { Pattern, Think, Turn, Unit } from './state.ts'

/** Mistakes that are common, clear-cut and safe to fix without a model. */
const TIME =
  '((?:one|two|three|four|five|six|seven|eight|nine|ten|\\d+|a few|many|several) (?:years?|months?|weeks?|days?|hours?))'
/** One person: he, she, or someone in the learner’s life. */
const WHO =
  '(?:he|she|(?:my|his|her|our) (?:older |younger |best |little |big )?(?:sister|brother|mother|father|mum|mom|dad|friend|boss|wife|husband|uncle|aunt|neighbou?r|cousin|teacher|manager|son|daughter))'
const RULES: [RegExp, string, Kind][] = [
  [
    new RegExp(`\\bI am (not )?(\\w+ing)\\b([^.,]*?) (?:since|from) ${TIME}(?: ago)?`, 'i'),
    'I have $1been $2$3 for $4',
    'time',
  ],
  [
    new RegExp(`\\b(is|are) (not )?(\\w+ing)\\b([^.,]*?) (?:since|from) ${TIME}(?: ago)?`, 'i'),
    '%$1 $2been $3$4 for $5',
    'time',
  ],
  [new RegExp(`\\bsince ${TIME}(?: ago)?`, 'i'), 'for $1', 'time'],
  [/\b(discuss|explain|describe|mention)(ed|ing|s)? about\b/i, '$1$2', 'links'],
  [/\bmore (better|easier|faster|bigger|cheaper|harder)\b/i, '$1', 'wording'],
  [/\b(did not|didn['’]t) (went|came|took|made|got|saw|knew|gave|told|found|did)\b/i, '$1 @$2', 'past'],
  [/\bi am (having|knowing|wanting|needing|liking)\b/i, 'I @$1', 'helpers'],
  [new RegExp(`\\b(${WHO}) (don['’]t)\\b`, 'gi'), "$1 doesn't", 'endings'],
  [
    new RegExp(
      `\\b(${WHO}) (go|like|love|want|work|live|say|know|need|make|take|come|eat|play|think|look|cook|help|study|speak|watch)\\b`,
      'gi',
    ),
    '$1 $2~',
    'endings',
  ],
  [new RegExp(`\\b(${WHO}) have\\b`, 'gi'), '$1 has', 'endings'],
  [/\b(we|they|you) was\b/i, '$1 were', 'helpers'],
  [/\bpeoples\b/i, 'people', 'endings'],
  [/\binformations\b/i, 'information', 'endings'],
  [/\badvices\b/i, 'advice', 'endings'],
  [/\brevert back\b/i, 'reply', 'wording'],
]
const PAST: Record<string, string> = {
  go: 'went',
  come: 'came',
  take: 'took',
  make: 'made',
  get: 'got',
  see: 'saw',
  know: 'knew',
  give: 'gave',
  tell: 'told',
  find: 'found',
  do: 'did',
  eat: 'ate',
  buy: 'bought',
  think: 'thought',
  feel: 'felt',
  leave: 'left',
  meet: 'met',
  say: 'said',
  have: 'had',
  is: 'was',
  am: 'was',
  are: 'were',
  run: 'ran',
  begin: 'began',
  bring: 'brought',
  forget: 'forgot',
  lose: 'lost',
  pay: 'paid',
  sit: 'sat',
  speak: 'spoke',
  spend: 'spent',
  teach: 'taught',
  wake: 'woke',
  write: 'wrote',
  break: 'broke',
  can: 'could',
  will: 'would',
  sleep: 'slept',
  drive: 'drove',
  fall: 'fell',
  keep: 'kept',
  send: 'sent',
  sing: 'sang',
  swim: 'swam',
  win: 'won',
  catch: 'caught',
}
const BASE = new Map([
  ...Object.entries(PAST).map(([a, b]) => [b, a] as const),
  ...['have', 'know', 'want', 'need', 'like'].map((w) => [`${w.replace(/e$/, '')}ing`, w] as const),
])
const plusS = (w: string) =>
  /(s|sh|ch|x|o)$/.test(w) ? `${w}es` : /[^aeiou]y$/.test(w) ? `${w.slice(0, -1)}ies` : `${w}s`

export function ruleFix(s: string): { text: string; kind: Kind | null } {
  let kind: Kind | null = null
  for (const [from, to, k] of RULES) {
    // “Does she go” and “she will go” are fine as they are.
    if (
      (to.includes('~') || to.endsWith(' has')) &&
      new RegExp(
        `\\b(does|did|do|can|could|will|would|should|might|must|may|let|make|made|see|saw|help|helped|and i|with|if)( \\w+)? ${WHO}\\b`,
        'i',
      ).test(s)
    )
      continue
    const next = s
      .replace(from, to)
      .replace(/@(\w+)/g, (_, w: string) => BASE.get(w.toLowerCase()) ?? w)
      .replace(/(\w+)~/g, (_, w: string) => plusS(w))
      .replace(/%is/i, 'has')
      .replace(/%are/i, 'have')
    if (next !== s) {
      kind ??= k
      s = next
    }
  }
  return { text: s, kind }
}

/** Everything the learner said, in pieces short enough to work on. Long run-ons are cut where one idea ends. */
export function pieces(turns: Turn[], from = 0): Unit[] {
  return turns.flatMap((t, turn) =>
    turn < from
      ? []
      : sentences(t.text)
          .flatMap((x) => cut(x))
          .map((text): Unit => ({ turn, text, attempt: 0, state: tokens(text).length < 4 ? 'fine' : 'new' })),
  )
}
function cut(s: string): string[] {
  if (tokens(s).length <= 22) return [s]
  const w = s.split(/\s+/)
  let best = 0
  for (let i = 6; i < w.length - 5; i++)
    if (
      /^(and|but|so|then|because)$/i.test(w[i]!.replace(/\W/g, '')) &&
      Math.abs(i - w.length / 2) < Math.abs(best - w.length / 2)
    )
      best = i
  if (!best) return [s]
  const tidy = (x: string) => {
    const y = x.replace(/^(and|so|then) (?=\w)/i, '').replace(/[,\s]+$/, '')
    return /[.!?]$/.test(y) ? y : `${y}.`
  }
  return [...cut(tidy(w.slice(0, best).join(' '))), ...cut(tidy(w.slice(best).join(' ')))]
}

const REWRITE =
  'You fix small mistakes in spoken English. Fix the grammar and any missing or wrong words. Change as little as possible. Keep the speaker’s words, meaning and casual style. If it is already correct, repeat it unchanged. Reply with the sentence only.'
const clean = (raw: string) => {
  const t = raw
    .replace(/<think>[\s\S]*?(<\/think>|$)/g, '')
    .replace(/^\s*(corrected|rewritten|new sentence|better|here[^:]*)\s*:\s*/i, '')
    .replace(/["“”*]/g, '')
    .replace(/[—–]/g, ',')
    .split('\n')[0]!
    .trim()
  return t && !/[.!?]$/.test(t) ? `${t}.` : t
}
export async function rewrite(think: Think, text: string, tell?: string): Promise<string | null> {
  const rule = ruleFix(text)
  const raw = await think(REWRITE, [{ role: 'user', content: rule.text + (tell ? `\n(${tell})` : '') }], {
    max: 60,
    temperature: tell ? 0.6 : 0,
    cache: true,
  })
  return raw === null ? (rule.kind ? rule.text : null) : clean(raw)
}

/** Contractions, filler words and a dropped “so” are how people talk. They are not mistakes. */
const plain = (t: string) =>
  tokens(t)
    .join(' ')
    .replace(/\bcan't\b/g, 'cannot')
    .replace(/\bwon't\b/g, 'will not')
    .replace(/n't\b/g, ' not')
    .replace(/'ll\b/g, ' will')
    .replace(/'ve\b/g, ' have')
    .replace(/'m\b/g, ' am')
    .replace(/'re\b/g, ' are')
    .replace(/\b(i|he|she|it|that|what|there|who)'s\b/g, '$1 is')
    .replace(/'d\b/g, ' would')
    .replace(/\b(gonna)\b/g, 'going to')
    .replace(/\b(um+|uh+|er+m?|hmm+|so|well|actually|basically|like|okay|yeah|just|really|oh)\b/g, '')
    .replace(/\s+/g, ' ')
    .trim()

async function yesNo(think: Think, content: string, cache = false): Promise<boolean | null> {
  const r = await think('Answer with only YES or NO.', [{ role: 'user', content }], { max: 4, temperature: 0, cache })
  return r === null ? null : /\byes\b/i.test(r) ? true : /\bno\b/i.test(r) ? false : null
}

const ARTICLES = new Set(['a', 'an', 'the'])
const LINKS = new Set(
  'to of in on at for from with by about into onto over off up down out since during until'.split(' '),
)
const HELPERS = new Set('am is are was were be been being have has had do does did not will would'.split(' '))
const WAS =
  /\b(yesterday|last (night|week|month|year|time|summer|winter|weekend|\w+day)|ago|when i was|once|one day|that (day|night|time)|in (19|20)\d\d|as a child|before)\b/i

/** Which habit is behind the difference? Null means it was taste, not a mistake, so it is left alone. */
export function kindOf(from: string, better: string, context: string): Kind | null {
  const rule = ruleFix(from).kind
  if (rule) return rule
  const a = plain(from).split(' '),
    b = plain(better).split(' ')
  const { out, add } = diff(a, b)
  if (!out.length && !add.length) return null
  const found: Kind[] = []
  let left = 0
  if (
    [...out, ...add].some((w) => w === 'since' || w === 'for') &&
    /\b(for|since)\b.*\b(year|month|week|day|hour|minute|time|long|\d{4})/i.test(better)
  )
    found.push('time')
  const adds = [...add]
  for (const w of out) {
    const i = adds.findIndex(
      (x) =>
        x !== w &&
        (PAST[w] === x ||
          x === `${w}ed` ||
          x === `${w}d` ||
          x === `${w.replace(/y$/, 'i')}ed` ||
          plusS(w) === x ||
          plusS(x) === w ||
          PAST[x] === w ||
          (w === 'have' && x === 'has')),
    )
    // Dropping “the” is nearly always taste. Missing it out is the mistake.
    if (i < 0) {
      if (ARTICLES.has(w)) left++
      else if (LINKS.has(w)) found.push('links')
      else if (HELPERS.has(w)) found.push('helpers')
      else left++
      continue
    }
    const x = adds.splice(i, 1)[0]!
    if (PAST[w] === x || (/ed$/.test(x) && !/ed$/.test(w))) found.push('past')
    else if (plusS(w) === x || plusS(x) === w || (w === 'have' && x === 'has')) found.push('endings')
    else left++
  }
  for (const w of adds) {
    if (ARTICLES.has(w)) found.push('articles')
    else if (LINKS.has(w)) found.push('links')
    else if (HELPERS.has(w)) found.push('helpers')
    else left++
  }
  // “I go there” is only wrong if they were talking about the past.
  const real = found.filter(
    (k) => k !== 'past' || WAS.test(context) || /\b(went|was|were|had|did|\w{3,}ed)\b/i.test(from),
  )
  const top = real.sort((x, y) => HABITS[y].weight - HABITS[x].weight)[0]
  // The smaller the habit, the cleaner the evidence has to be.
  if (top && left <= (top === 'time' || top === 'past' || top === 'endings' ? 1 : 0)) return top
  if (tokens(from).length >= 14 && b.length <= a.length * 0.75) return 'tighter'
  return null
}
function diff(a: string[], b: string[]) {
  const n = a.length,
    m = b.length
  const t = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0))
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      t[i]![j] = a[i] === b[j] ? t[i + 1]![j + 1]! + 1 : Math.max(t[i + 1]![j]!, t[i]![j + 1]!)
  const out: string[] = [],
    add: string[] = []
  let i = 0,
    j = 0
  while (i < n || j < m) {
    if (i < n && j < m && a[i] === b[j]) {
      i++
      j++
    } else if (j >= m || (i < n && t[i + 1]![j]! >= t[i]![j + 1]!)) out.push(a[i++]!)
    else add.push(b[j++]!)
  }
  return { out, add }
}

const numbers = (t: string) =>
  new Set(
    tokens(t).filter(
      (w) =>
        /\d/.test(w) || /^(one|two|three|four|five|six|seven|eight|nine|ten|dozen|hundred|thousand|million)$/.test(w),
    ),
  )
const names = (t: string) => new Set((t.match(/(?<=[a-z,] )[A-Z][a-z]+/g) ?? []).map((w) => w.toLowerCase()))
const negative = (t: string) => /\b(not|no|never|nobody|nothing|can['’]?t|cannot|\w+n['’]t|unable|without)\b/i.test(t)

const SUBJECT =
  /\b(i|you|he|she|it|we|they|this|that|there|who|people|(my|our|his|her|their|your|the|a) \w+)\b|['’](s|m|re|ve|ll)\b/i

export type Verdict = { ok: true; kind: Kind } | { ok: false; same?: boolean; why: string; tell: string }
/** The Critic. A correction reaches the learner only if it is true to them, easy to say, and about a real habit. */
export async function judge(think: Think, from: string, better: string, context = from): Promise<Verdict> {
  const a = tokens(from),
    b = tokens(better)
  const no = (why: string, tell: string): Verdict => ({ ok: false, why, tell })
  if (plain(from) === plain(better)) return { ok: false, same: true, why: 'It was already fine.', tell: '' }
  if (b.length < 3) return no('It lost the meaning.', 'Keep all the facts.')
  if (b.length > 24 || b.length > a.length * 1.35 + 2) return no('It was too long to say easily.', 'Make it shorter.')
  if (/\bdo you (know|see)\b/i.test(better) && !/\bdo you (know|see)\b/i.test(from))
    return { ok: false, same: true, why: '“You know?” is how people talk.', tell: '' }
  const extra: string[] = [
    ...[...numbers(better)].filter((x) => !numbers(from).has(x) && x !== 'one'),
    ...[...names(better)].filter((x) => !(a as string[]).includes(x)),
  ]
  if (extra.length) return no(`It added something you never said: “${extra[0]}”.`, 'Do not add any facts.')
  const lost = [...numbers(from)].filter((x) => x !== 'one' && !numbers(better).has(x))
  if (lost.length) return no(`It dropped your detail: “${lost[0]}”.`, 'Keep every number.')
  if (/\bi\b|\bmy\b/i.test(from) && !/\bi\b|\bi['’]|\bmy\b|\bwe\b|\bwe['’]/i.test(better))
    return no('It stopped sounding like you.', 'Keep it as “I”.')
  if (negative(from) !== negative(better)) return no('It may have flipped your meaning.', 'Keep the meaning the same.')
  if (overlap(from, better) < 0.6)
    return no('It drifted too far from your words.', 'Stay close to the speaker’s own words.')
  const kind = kindOf(from, better, context)
  if (!kind) return { ok: false, same: true, why: 'Only a matter of taste. Your way is fine.', tell: '' }
  // Half a sentence is normal in speech. Small words can't be judged in one, and guesses there are often wrong.
  if ((kind === 'links' || kind === 'articles') && !SUBJECT.test(from))
    return { ok: false, same: true, why: 'Half a sentence is fine when you talk.', tell: '' }
  if (
    ruleFix(from).kind === null &&
    (await yesNo(
      think,
      `A learner said: “${from}”\nA teacher corrected it to: “${better}”\nIs the message still the same, apart from the grammar?`,
      true,
    )) === false
  )
    return no('It changed what you meant.', 'Keep the meaning the same.')
  return { ok: true, kind }
}

/** Reads one answer ahead of time, so nothing has to wait at the end. */
export async function readAhead(think: Think, turn: Turn, free: () => boolean) {
  for (const u of pieces([turn])) {
    if (u.state !== 'new') continue
    if (!free()) return
    const say = await rewrite(think, u.text)
    if (say && free()) await judge(think, u.text, say, turn.text)
  }
}

/** Sorts all corrections into habits. Three at most: more than that and nobody remembers any. */
export function habitsIn(units: Unit[], watch: Kind | null = null): Pattern[] {
  const by = new Map<Kind, Unit[]>()
  for (const u of units) if (u.state === 'better') by.set(u.kind!, [...(by.get(u.kind!) ?? []), u])
  // The best example is one that is quick to say, with a small, clear change.
  const seen = new Set<string>()
  const ease = (u: Unit) =>
    agreement(u.text, u.say!) - Math.abs(tokens(u.say!).length - 9) / 40 - countFillers(u.text) / 10
  return (
    [...by]
      .map(([kind, list]): Pattern => ({
        kind,
        count: list.length,
        tries: 0,
        examples: [...list]
          .sort((x, y) => ease(y) - ease(x))
          .filter((u) => !seen.has(u.text) && seen.add(u.text))
          .slice(0, 4)
          .map((u) => ({ from: u.text, say: u.say!, turn: u.turn })),
      }))
      // An old habit that came back goes first.
      .sort(
        (x, y) =>
          Number(y.kind === watch) - Number(x.kind === watch) ||
          y.count * HABITS[y.kind].weight - x.count * HABITS[x.kind].weight,
      )
      .slice(0, 3)
  )
}

/** Is this sentence also in the second listener's version? */
export const heardTwice = (s: string, second: string) => {
  const a = tokens(s),
    b = new Set(tokens(second))
  return Math.max(...sentences(second).map((x) => agreement(x, s)), a.filter((w) => b.has(w)).length / a.length) >= 0.85
}

/** Did they say it? Close is good enough: the goal is to say it, not to recite it. */
export function saidIt(from: string, better: string, said: string): boolean {
  const { add } = diff(plain(from).split(' '), plain(better).split(' '))
  const got = new Set(plain(said).split(' '))
  const fresh = add.length ? add.filter((w) => got.has(w)).length / add.length : 1
  return overlap(better, said) >= 0.6 && fresh >= 0.5
}

/** The better version, word by word, with the new words marked. */
export function marks(from: string, say: string): { word: string; fresh: boolean }[] {
  const norm = (w: string) =>
    w
      .toLowerCase()
      .replace(/’/g, "'")
      .replace(/[^a-z0-9']/g, '')
  const a = from.split(/\s+/).map(norm),
    words = say.split(/\s+/),
    b = words.map(norm)
  const t = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0))
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      t[i]![j] = a[i] === b[j] ? t[i + 1]![j + 1]! + 1 : Math.max(t[i + 1]![j]!, t[i]![j + 1]!)
  const out: { word: string; fresh: boolean }[] = []
  let i = 0
  for (let j = 0; j < b.length; j++) {
    while (i < a.length && a[i] !== b[j] && t[i + 1]![j]! >= t[i]![j + 1]!) i++
    const same = i < a.length && a[i] === b[j]
    if (same) i++
    out.push({ word: words[j]!, fresh: !same })
  }
  return out
}
