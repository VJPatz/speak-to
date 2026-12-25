import { PROBES, type SkillId } from '../curriculum.ts'
import { asksQuestion, keyWords, sentences, tokens } from '../text.ts'

/*
 * Does an answer show the skill? Plain rules, for three reasons: the learner gets
 * the same verdict every time, the verdict can say exactly what is missing, and
 * a small chat model is far too polite to be trusted with it.
 */

/** Everyday words that carry no picture. An answer made only of these is vague, however long it is. */
const EMPTY = new Set(
  `good nice great bad fine okay ok best better well worst worse awesome amazing wonderful excellent perfect beautiful lovely cool interesting interested interest fun funny boring happy sad important useful helpful special normal usual usually regular different difference same similar big small new old lot lots many much more most less few some any every all several various enough
thing things stuff something anything everything nothing someone somebody anyone anybody everyone everybody people person others other others' one ones kind kinds type types sort way ways part parts place places time times day days life world today now then always never often sometimes again still already yet soon later
go going goes went gone come coming came get getting gets got make making makes made do doing does did done have having has had take taking took give giving gave know knowing knew think thinking thought feel feeling feels felt see seeing saw say saying said tell telling told want wanting wanted need needing needed like liked likes liking love loved enjoy enjoyed enjoying try trying tried use using used work working works worked start started help helped helping happen happened happens learn learning learned talk talking talked look looking looked keep kept put let become became manage managing managed solve solved handle handled experience experiences
problem problems issue issues difficult difficulty difficulties hard easy challenge challenges activity activities situation situations matter matters reason reasons example examples idea ideas opinion point points question answer main actually basically really very quite just only even also too maybe perhaps probably definitely honestly literally simply totally completely generally mostly overall able sure right wrong true yes no yeah yep nope oh hmm etc such than then there here if because so but and or while though although however since until about around over under after before between during without within into onto them him us whatever whichever whoever however somehow somewhere anywhere everywhere
should would could might must may shall cannot dont doesnt didnt isnt wasnt wont cant im ive id ill youre theyre thats its lets bit little long short high low first second last next own whole real full free busy ready`.split(
    /\s+/,
  ),
)
const NUMBER =
  /^(\d[\d,.]*|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|sixty|hundred|thousand|half)$/
const WHEN =
  /\b(yesterday|this morning|last (night|week|month|year|summer|winter|\w+day)|on (mon|tues|wednes|thurs|fri|satur|sun)days?|every (mon|tues|wednes|thurs|fri|satur|sun)day|in (january|february|march|april|may|june|july|august|september|october|november|december|(19|20)\d\d)|\w+ (years?|months?|weeks?|days?|hours?|minutes?) (ago|later|late)|at (night|noon|midnight|\w+ o['’]?clock)|when i was \w+)\b/gi

/** Everything in an answer that someone could see, count or name. */
export function details(text: string): string[] {
  const words = tokens(text).map((w) => w.replace(/'s$/, ''))
  const seen = new Set<string>()
  for (const w of words)
    if (NUMBER.test(w) || (w.length > 2 && !w.includes("'") && !EMPTY.has(w) && keyWords(w).size)) seen.add(w)
  return [...seen, ...(text.match(WHEN) ?? []).slice(0, 2)]
}
/** The first empty word in an answer that a listener would naturally ask about. */
export function vagueWord(text: string): { word: string; ask: string } | null {
  for (const [re, ask] of PROBES) {
    const m = text.match(re)
    if (m) return { word: m[0].toLowerCase(), ask }
  }
  return null
}
/** Enough to picture it? Longer answers need more, or five vague sentences with two nouns would count. */
export const pictured = (text: string) => {
  const d = details(text).length,
    n = tokens(text).length
  return d >= 3 && d >= n * 0.13
}
export const isVague = (text: string) => tokens(text).length >= 4 && !pictured(text) && !asksQuestion(text)

const CLAIM =
  /\b(that['’]?s the (problem|point|thing|reason)|i (really |just |also )?(want|wanna|need|think|believe|feel|would|wish|prefer|disagree|agree|have to|had to|decided|suggest|recommend|do|run|build|make|fix|teach|work|help|sell|design|write|can['’]?t|don['’]?t|won['’]?t|like|love|hate)|i['’](d|m|ve)|can (you|we|i)|could (you|we|i)|we (should|need|have to|must|can)|people should|should|the (main |only |biggest |real )?(thing|problem|point|idea|reason|answer) is|my (main |biggest )?(problem|idea|point|job|plan|question) is|it['’]?s (about|too|not)|there (is|are) (too|not|no)|please)\b/i
/** In a long answer, “I work in a hotel” is background, not the point. */
const STRONG =
  /\b(i (really |just |also )?(want|wanna|need|think|believe|would|wish|prefer|disagree|have to|decided|suggest|recommend)|i['’]d|can (you|we|i)|could (you|we|i)|we (should|need|have to|must)|should|(problem|point|idea|reason|answer|question) is|that['’]?s the (problem|point|thing|reason)|please)\b/i
const BECAUSE =
  /\b(because|since (?!\d|last|then|childhood|i was|january|february|march|april|may|june|july|august|september|october|november|december)|so that|so (?=i|we|they|he|she|you|people|it|my|everyone)|otherwise|that['’]?s why|the reason (is|was|being)|which means|that means|as (?=(i|we|they|it|he|she) (was|were|am|is|are|have|had|need|can))|if (?=(you|we|i|they|people|it)))\b(.*)/i
/** The part after “because”, if it says something real. “Because it is good” does not. */
export function reasonIn(text: string): { said: boolean; real: boolean } {
  let said = false
  for (const s of sentences(text)) {
    const m = s.match(BECAUSE)
    if (!m) continue
    said = true
    const [before, after] = [s.slice(0, m.index), s.slice(m.index! + m[1]!.length)],
      had = keyWords(before)
    const fresh = details(after).filter((w) => ![...keyWords(w)].every((k) => had.has(k)))
    if (tokens(after).length >= 3 && fresh.length >= 1) return { said, real: true }
  }
  return { said, real: false }
}

const HAPPENED =
  /\b(went|was|were|did|had|made|got|saw|ate|met|took|came|said|told|bought|left|felt|thought|found|gave|lost|broke|began|ran|fell|forgot|called|sat|stood|woke|drove|paid|sent|won|knew|heard|kept|couldn['’]?t|didn['’]?t|wasn['’]?t|(?!need|bed|red|hundred|speed|feed|indeed|used)\w{3,}ed)\b/gi
const TURN =
  /\b(but|then|suddenly|until|when (i|we|he|she|they|it|my|the)|unfortunately|luckily|instead|by mistake|realis?ed|noticed|forgot|broke|lost|wrong|missed|fell|stopped)\b/i
const END =
  /\b(in the end|until (i|we|he|she|they|it|a|an|the|my|someone|somebody)|finally|at last|after that|since then|so (i|we|he|she|they) (\w+ed|had|went|took|got|made|called|bought|ran|left|told|gave|slept|sat|walked)|now (i|we|he|she|they|it)|i learn(ed|t)|we (all )?laughed|everyone laughed|still (laugh|talk|have|remember)|never again|and that was)\b/i
const START =
  /\b(last|yesterday|once|one (day|time|night|morning|evening)|when i was|ago|this morning|on (mon|tues|wednes|thurs|fri|satur|sun)day|in (19|20)\d\d|my first|the first time|the other day|a few \w+ back|at (school|college|work|home|the))\b/i
export function storyParts(text: string) {
  return {
    start: START.test(text),
    happened: new Set((text.match(HAPPENED) ?? []).map((x) => x.toLowerCase())).size >= 3,
    turn: TURN.test(text),
    end: END.test(text),
  }
}

const HEARD =
  /\b(i (see|get|understand|hear) (that|it|you|your|what|why|the)|i (see|get it|understand)\b|that['’]?s (true|fair|a (fair|good) point)|fair (point|enough)|you['’]?re right|you are right|(that|this|it) is (true|fair)|good point|you have a point|true|maybe|i (partly |kind of |mostly )?agree|i know (that|it|what|people|many|you)|sure|yes|yeah|okay|of course|it['’]?s true)\b/i
const TURNING = /\b(but|still|however|though|although|even so|at the same time|on the other hand|yet)\b/i
const NOTSO =
  /\b(i (don['’]?t|do not) (think|agree|believe)|i['’]?m not (so )?sure|i am not (so )?sure|i see it differently|i disagree|i (would|['’]d) say|not (always|really|everyone|everybody|for))\b/i

export interface Verdict {
  hit: boolean
  /** What to change, about this very answer. Empty when it is a hit. */ missing: string
}
const ok: Verdict = { hit: true, missing: '' }
const no = (missing: string): Verdict => ({ hit: false, missing })
const said = (w: string) => `“${w.charAt(0).toUpperCase()}${w.slice(1)}”`

/** The verdict for one skill, with the reason in words the learner can use at once. */
export function check(skill: SkillId, text: string): Verdict {
  const n = tokens(text).length,
    d = details(text)
  if (n < 4) return no('That was too short to work with. Say it in one full sentence.')
  const v = verdictFor(skill, text, n, d)
  // All the right words, and nothing in them. One general rule catches these, where lists of phrases never could.
  return v.hit && skill !== 'askback' && d.length < n * 0.15
    ? no('It sounds like an answer, but there’s nothing in it to hold on to. Add one thing that really happened.')
    : v
}
function verdictFor(skill: SkillId, text: string, n: number, d: string[]): Verdict {
  switch (skill) {
    case 'detail': {
      if (pictured(text)) return ok
      const v = vagueWord(text)
      return no(
        v
          ? `${said(v.word)} could be anything. Name one thing I could see or count.`
          : d.length
            ? `“${d[0]}” is a good start. Add one more: how many, when, or who?`
            : 'I can’t picture it yet. Add a number, a name or an object.',
      )
    }
    case 'reason': {
      const r = reasonIn(text)
      if (r.real) return ok
      return no(
        r.said
          ? 'There’s a “because”, but nothing real after it yet. Say what happens, or who it helps.'
          : 'There’s an opinion, but no reason. Add “because” and something real.',
      )
    }
    case 'story': {
      const p = storyParts(text)
      if (n >= 18 && p.happened && p.end && (p.start || p.turn)) return ok
      return no(
        !p.happened
          ? 'This isn’t a story yet. Say what happened, step by step.'
          : !p.start
            ? 'It’s missing when and where. Start with that.'
            : !p.end
              ? 'It stops before the end. How did it finish?'
              : 'It’s missing the moment something changed or went wrong.',
      )
    }
    case 'point': {
      const [first = '', ...rest] = sentences(text),
        f = tokens(first).length
      const early =
        (n > 32 ? STRONG : CLAIM).test(text.split(/\s+/).slice(0, 14).join(' ')) &&
        !/^(so |well |actually |basically |you know,? )*(there (is|was) (this|one|a)|you know|last (week|month|year)|we had|i was)\b/i.test(
          first,
        )
      if (n > 60) return no(`That was ${n} words. Say the main thing in one sentence, then one reason.`)
      if (!early) return no('The point came late, or not at all. Start with what you want or think, then explain.')
      if (f > 24) return no('Your first sentence was long. Stop after the point, then give the reason.')
      if (d.length < 2 || (!rest.length && !BECAUSE.test(text)))
        return no('The point is clear, but there’s no reason yet. Add one.')
      return ok
    }
    case 'askback': {
      const all = sentences(text),
        q = all.filter(
          (s) =>
            tokens(s).length > 1 &&
            (s.endsWith('?') || asksQuestion(s)) &&
            !/^(right|you know|okay|no|yeah|isn['’]t it|sorry|what|pardon)\?$/i.test(s.trim()),
        )
      const own = all.filter((s) => !q.includes(s)).join(' ')
      if (!q.length) return no('You answered, but you didn’t ask anything back. Add one question about them.')
      if (tokens(own).length < 4)
        return no('You asked, but gave nothing of your own. Say one thing about yourself first, then ask.')
      return ok
    }
    case 'push': {
      const heard = HEARD.test(text),
        turn = TURNING.test(text) || NOTSO.test(text),
        real = reasonIn(text).real || d.length >= 3
      if (!turn) return no('You agreed with them. Say what you see differently, even if it’s small.')
      if (!real) return no('You disagreed, but gave no reason. Add something you’ve seen or done.')
      if (!heard) return no('The reason is there, but it starts hard. First show you heard them: “I see that, but…”')
      return ok
    }
  }
}
export const showing = (text: string): SkillId[] =>
  (['detail', 'reason', 'story', 'point', 'askback', 'push'] as SkillId[]).filter((s) => check(s, text).hit)
