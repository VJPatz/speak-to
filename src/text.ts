/** Small, testable language rules. Everything here runs without a model. */
export interface Segment {
  start: number
  end: number
}
export type Completeness = 'complete' | 'unsure' | 'incomplete'

const FILLER = /\b(um+|uh+|er+m?|hmm+|you know|i mean|sort of|kind of)\b/gi
const QUESTION_START =
  /^(what|why|how|when|where|who|which|do|does|did|are|is|was|were|can|could|would|will|have|has|should)\b/i
/** Words that rarely end a finished English sentence. */
const DANGLING = new Set(
  'a an the and but or so because if when while which who to of in on at for from with by about as than my your his her our their its is are was were am be been have has had can could will would should may might must i we they he she just also um uh er hmm'.split(
    ' ',
  ),
)
/** Words that can end a sentence or leave it hanging: the voice has to decide. */
const EITHER = new Set(['that', 'do', 'does', 'did', 'not', 'this', 'like', 'very', 'really'])
const OK_AT_QUESTION_END = new Set(
  'to of in on at for from with by about do does did is are was were have has can will would like i we they he she'.split(
    ' ',
  ),
)
const STOP = new Set(
  'a an the and but or so to of in on at for from with by as is are was were am be been i me my we our you your he she it its they their this that these those there here do does did have has had will would can could just also very really um uh'.split(
    ' ',
  ),
)

export const tokens = (t: string) =>
  t
    .toLowerCase()
    .replace(/’/g, "'")
    .match(/[a-z0-9]+(?:'[a-z]+)?/g) ?? []
export const sentences = (t: string) =>
  t
    .match(/[^.!?]+[.!?]*/g)
    ?.map((s) => s.trim())
    .filter((s) => tokens(s).length) ?? []
const stem = (w: string) => w.replace(/'(s|m|re|ve|ll|d)$/, '').replace(/(ing|ied|ies|ed|es|s|e|y)$/, '')
/** Words that carry the meaning, reduced to a rough stem. */
export const keyWords = (t: string) =>
  new Set(
    tokens(t)
      .filter((w) => !STOP.has(w))
      .map(stem)
      .filter((w) => w.length > 1),
  )
/** Share of a’s key words that also appear in b. */
export function overlap(a: string, b: string) {
  const x = keyWords(a),
    y = keyWords(b)
  return x.size ? [...x].filter((w) => y.has(w)).length / x.size : 0
}

const TAG = /(^|[\s,.])(you know|you see|right|okay|ok|no|yeah|huh|isn['’]t it)\?$/i
export const countFillers = (t: string) => t.match(FILLER)?.length ?? 0
export function asksQuestion(t: string) {
  // “…, you know?” and “…, right?” are habits, not questions.
  return sentences(t).some(
    (s) =>
      (s.endsWith('?') && (!TAG.test(s) || QUESTION_START.test(s))) ||
      (QUESTION_START.test(s) && tokens(s).length >= 3),
  )
}

/** Speech models sometimes loop on a phrase. Keep one copy of anything said three times or more in a row. */
export function unloop(text: string) {
  let w = text.split(/\s+/).filter(Boolean)
  const same = (a: string[], b: string[]) =>
    a
      .join(' ')
      .toLowerCase()
      .replace(/[^a-z0-9 ]/g, '') ===
    b
      .join(' ')
      .toLowerCase()
      .replace(/[^a-z0-9 ]/g, '')
  for (let n = 8; n >= 1; n--) {
    for (let i = 0; i + n * 3 <= w.length; i++) {
      let k = 1
      while (i + n * (k + 1) <= w.length && same(w.slice(i, i + n), w.slice(i + n * k, i + n * (k + 1)))) k++
      if (k >= 3) w = [...w.slice(0, i + n), ...w.slice(i + n * k)]
    }
  }
  return w.join(' ')
}

/** Is this pause the end of a turn, or is the learner still thinking? */
export function completeness(text: string): Completeness {
  const t = tokens(text)
  if (!t.length) return 'incomplete'
  const last = t.at(-1)!,
    all = t.join(' ')
  const question = QUESTION_START.test(sentences(text).at(-1) ?? '')
  if (/(\.\.\.|…|,|-)\s*$/.test(text)) return 'incomplete'
  if (/\b(if|when|because|while|but|and|so) (you|it|this|that|people)$/.test(all)) return 'incomplete'
  if (
    /^(yes|no|yeah)\b.*\b(i|we|they|he|she|it|you) (do|did|does|not|am|is|are|was|were|have|has|can|will|would|should)$/.test(
      all,
    )
  )
    return 'complete'
  if (DANGLING.has(last) && !(question && OK_AT_QUESTION_END.has(last))) return 'incomplete'
  if (EITHER.has(last) && !question) return 'unsure'
  if (t.length <= 2 && !/^(yes|no|yeah|sure|thanks|okay|ok|hello|hi|exactly|maybe|goodbye|bye)\b/.test(t[0]!))
    return 'unsure'
  return 'complete'
}

/** How alike two transcripts of the same audio are, 0 to 1 (words in order). */
export function agreement(a: string, b: string) {
  const x = tokens(a),
    y = tokens(b)
  if (!x.length || !y.length) return 0
  let row = new Array<number>(y.length + 1).fill(0)
  for (const w of x) {
    const next = [0]
    for (let j = 1; j <= y.length; j++) next[j] = w === y[j - 1] ? row[j - 1]! + 1 : Math.max(row[j]!, next[j - 1]!)
    row = next
  }
  return (2 * row[y.length]!) / (x.length + y.length)
}
