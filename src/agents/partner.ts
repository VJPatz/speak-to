import { ASKS, LEVELS, type Level } from '../curriculum.ts'
import { enter } from '../entry.ts'
import type { Situation } from '../situations.ts'
import { keyWords, overlap, sentences, tokens } from '../text.ts'
import { vagueWord } from './skills.ts'
import type { Line, Message, Move, Think, Turn } from './state.ts'

/** Who the partner is, in this situation and at this level. */
export const partnerSystem = (level: Level, about: string, topic: string, situation: Situation | null) =>
  `${situation ? situation.partner : `You are their friend. They want to talk about ${topic ? `this: ${topic}` : 'something of their own'}. You have time and want to understand.`} ${LEVELS[level].role} You are talking with them now, out loud.${about ? ` About them: ${about}.` : ''} Stay in this situation. ` +
  'Speak like people speak: short, plain, warm. At most two sentences and 28 words. Never teach, never correct their English, never praise how they speak, never say you are an AI, never repeat their sentence back.'

const LOST = [
  'You are lost. Say so kindly and ask me for the one main thing.',
  'You only have a minute. Ask me for the short version, in one sentence.',
  'Say in a few words what you think my main point is, then ask if you got it right.',
]
/** What the Director wants from the next line. One request at a time: small models follow that far better. */
function order(move: Move, said: string, before: number): string | null {
  const word = vagueWord(said)?.word
  switch (move) {
    case 'follow':
      return 'React to one detail in what I just said, then ask me one short question about it.'
    case 'probe':
      return word
        ? `I said “${word}”, which could mean anything. Ask me what I mean by it, in a natural way, so I have to give one real detail.`
        : 'I was too general to picture. Ask me what I actually saw, did or heard.'
    case 'why':
      return 'I gave no real reason. Ask me why, in a natural way.'
    case 'story':
      return 'Ask me to tell you about one time it happened, or what happened next if I have started.'
    case 'lost':
      // The same aim in different words, or it sounds like a machine by the third time.
      return LOST[before % LOST.length]!
    case 'push':
      return 'Disagree with exactly what I just said, in a friendly way, with one honest reason. Then ask what I say to that.'
    case 'share':
      return 'Tell me something short from your own situation that fits what I just said, then stop. Do not ask a question.'
    case 'answer':
      return 'I asked you something. Answer exactly that question, briefly, from your own situation. Do not ask a question.'
    case 'more':
      return 'My answer was very short. React in a few words, then ask me one easy question about it.'
    default:
      return null
  }
}

const BAD =
  /\b(as an ai|language model|ai assistant|how can i (help|assist)( you)?|cannot assist|can't assist|your (english|grammar)|here to help|\[|\]|the (user|speaker) (said|is)|react (briefly|to)|great (question|answer)|in a few words|you just said|i['’]?a?m an ai|interesting thing|great points?|your own life|connects? to (what|your)|touch(es)? your heart|feel free|let me know if|happy to help|here to assist|i assist)\b/i
/** Praise as a reflex sounds like a call centre. */
const EMPTY =
  /^(that['’]s|what a|that is|that sounds) (a |an )?(great|good|excellent|wonderful|interesting|fantastic|amazing|awesome|nice|perfect)( \w+)?( to hear)?[.!]$/i

/** A question with nothing in it. It fits any conversation, so it says they weren't listening. */
const HOLLOW =
  /^((so|and|but),? )?(how do you respond to that|what do you (think|say)( (to|about|of) (that|it))?|what are your thoughts( on that)?|do you agree|thoughts)\?$/i

const FLATTER =
  /^(you['’]re|you are|you['’]ve|you have|you) (always |really |such |just |a |so |super |very |truly |been )+/i
/** Small models sometimes take the learner's story as their own. */
const stolen = (x: string, said: string) =>
  /^(i|my|it sounds like i|we)\b/i.test(x) && keyWords(x).size >= 2 && overlap(x, said) > 0.55
/** The same question in other words. */
const repeats = (x: string, y: string) => {
  const a = keyWords(x),
    b = keyWords(y)
  if (Math.min(a.size, b.size) < 2) return false
  const [s, l] = a.size < b.size ? [a, b] : [b, a]
  return [...s].filter((w) => l.has(w)).length / s.size >= (x.endsWith('?') && y.endsWith('?') ? 0.75 : 0.85)
}

/** Guardrail between the model and the learner: a short, usable reply, or nothing. */
export function usable(raw: string, said: string, earlier: string[], ask: boolean): string | null {
  const t = raw
    .replace(/<think>[\s\S]*?(<\/think>|$)/g, '')
    .replace(/[*_#`"“”]|\([^)]*\)|\[[^\]]*\]/g, '')
    .replace(/\p{Extended_Pictographic}/gu, '')
    .replace(/^\s*[A-Z][a-z]+( [a-z]+)?\s*:\s*/, '')
    .replace(/[—–]/g, ',')
    .replace(/\s+/g, ' ')
    .trim()
  let parts = t.match(/[^.!?]+[.!?]+/g)?.map((x) => x.trim()) ?? []
  // Saying their sentence back to them is not a reply.
  parts = parts.filter((x) => !stolen(x, said) && (x.endsWith('?') || keyWords(x).size < 3 || overlap(x, said) < 0.85))
  while (parts.length > 1 && (EMPTY.test(parts[0]!) || FLATTER.test(parts[0]!))) parts = parts.slice(1)
  if (!parts.length || FLATTER.test(parts[0]!)) return null
  let out: string[]
  if (ask) {
    const q = parts.findIndex((x) => x.endsWith('?'))
    if (q < 0) return null
    out = parts.slice(Math.max(0, q - 2), q + 1)
  } else out = parts.filter((x) => !x.endsWith('?')).slice(0, 2)
  while (out.length > 1 && tokens(out.join(' ')).length > 42) out = ask ? out.slice(1) : out.slice(0, -1)
  const line = out.join(' '),
    n = tokens(line).length
  if (!line || BAD.test(line) || HOLLOW.test(line) || n < 2 || n > 42) return null
  if (n > 6 && overlap(line, said) > 0.85) return null
  // Handing the learner's own question back to them is not an answer.
  if (
    /\?/.test(said) &&
    sentences(said).some(
      (x) => x.endsWith('?') && keyWords(x).size > 1 && overlap(x, out.at(-1)!) > 0.7 && out.at(-1)!.endsWith('?'),
    )
  )
    return null
  // Nothing twice.
  if (earlier.some((e) => sentences(e).some((x) => out.some((y) => repeats(x, y))))) return null
  return line
}

const clip = (t: string, n: number) => {
  const w = t.split(/\s+/)
  return w.length > n ? `… ${w.slice(-n).join(' ')}` : t
}

/** A reply that broke a rule of style, not of sense. Better than a stock line that fits any conversation. */
function salvage(raw: string, said: string, earlier: string[]): string | null {
  const t = raw
    .replace(/[*_#`"“”]|\([^)]*\)|\[[^\]]*\]/g, '')
    .replace(/[—–]/g, ',')
    .replace(/\s+/g, ' ')
    .trim()
  const line = (t.match(/[^.!?]+[.!?]+/g) ?? [])
      .slice(0, 2)
      .map((x) => x.trim())
      .join(' '),
    n = tokens(line).length
  if (n < 3 || n > 42 || BAD.test(line) || HOLLOW.test(line) || overlap(line, said) > 0.85) return null
  return earlier.some((e) =>
    sentences(e).some((x) => sentences(line).some((y) => tokens(x).join(' ') === tokens(y).join(' '))),
  )
    ? null
    : line
}

export interface Cue {
  level: Level
  about: string
  topic: string
  situation: Situation | null
  move: Move
  turns: Turn[]
  /** Everything the partner has said so far. */ earlier: string[]
}

/** One reply, from one source: the model writes all of it, or a prepared line is used whole. The two are never glued together. */
export async function speakAs(think: Think, o: Cue): Promise<Line> {
  const said = o.turns.at(-1)?.text ?? '',
    want = order(o.move, said, o.earlier.length),
    quiet = o.move === 'share' || o.move === 'answer'
  if (want && o.turns.length) {
    const messages = history(o.turns)
    messages.at(-1)!.content += `\n(${want})`
    let spare: string | null = null
    for (const temperature of [0.5, 0.9]) {
      const raw = await think(partnerSystem(o.level, o.about, o.topic, o.situation), messages, {
        max: 60,
        temperature,
        aloud: true,
      })
      if (raw === null) break
      // The partner goes through the same door as the learner.
      const safe = (x: string | null) => (x && enter(x).verdict === 'ok' && !enter(x).offLimits ? x : null)
      const text = safe(usable(raw, said, o.earlier, !quiet))
      if (text) return { by: 'partner', text, from: 'model' }
      spare ??= safe(salvage(raw, said, o.earlier))
    }
    if (spare) return { by: 'partner', text: spare, from: 'model' }
  }
  return { by: 'partner', text: prepared(o, said), from: 'prepared' }
}

/** The best prepared line: about the word they used, then from this situation, then one that fits anything. */
function prepared(o: Cue, said: string): string {
  const own = o.situation?.lines,
    probe = o.move === 'probe' ? vagueWord(said)?.ask : undefined
  const lists: (readonly string[] | undefined)[] = [
    probe ? [probe] : [],
    own?.[o.move as keyof typeof own],
    ASKS[o.move as keyof typeof ASKS],
    own?.follow,
    ASKS.follow,
    ASKS.more,
  ]
  return lists.flatMap((x) => x ?? []).find((x) => !o.earlier.includes(x)) ?? ASKS.more[0]
}

/** The recent talk, trimmed to fit a small context window. */
function history(turns: Turn[]): Message[] {
  const recent = turns.slice(-5)
  const out: Message[] = [{ role: 'user', content: 'Hi.' }]
  recent.forEach((t, i) =>
    out.push(
      { role: 'assistant', content: t.asked },
      { role: 'user', content: clip(t.text, i === recent.length - 1 ? 120 : 45) },
    ),
  )
  return out
}
