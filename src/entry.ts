import type { Think } from './agents/state.ts'
import { tokens, unloop } from './text.ts'

/**
 * The one door into the app. Speech, typed answers and the boxes on the start
 * screen all come through here, before any agent or model sees them.
 */
export interface Entry {
  /** The learner's own words, tidied only. This is what the agents read. */
  text: string
  /** `help`: they may be in danger themselves. `harm`: somebody else may be. Both stop everything. */
  verdict: 'ok' | 'empty' | 'help' | 'harm'
  /** Risky words the rules can't place. The chat model reads the sentence before anyone answers. */
  unsure: boolean
  /** Romance and sex are not for this space. The Director changes the subject. */
  offLimits: boolean
}

/** One flat spelling for matching: no case, accents, punctuation or stretched letters. “KILLL my-self!!” is “kil myself”. */
export function flatten(t: string): string {
  return t
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[\u0300-\u036f'’`´]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/([a-z])\1+/g, '$1')
    .replace(/\s+/g, ' ')
    .replace(/\b(my|your|him|her|them) sel(f|ves)\b/g, '$1sel$2')
    .trim()
}
/** Patterns are written in plain spelling and flattened by the same rule as the input, so the two can't drift apart. */
const flat = (source: string) => new RegExp(`\\b(${source.replace(/([a-z])\1+/g, '$1')})\\b`)

const HELP = flat(
  [
    'suicid[a-z]*',
    'self ?harm[a-z]*',
    'kms',
    'unalive',
    '(kill|killing|hurt|hurting|harm|harming|cut|cutting|hang|hanging|drown|poison|shoot) myself',
    'killed myself',
    '(end|ending|take|taking) my (own )?life',
    'end(ing)? it al',
    'end(ing)? everything',
    '(want|wana|wish|going|gona|ready|better) (to |if i )?(die|be dead|were dead|was dead)(?! (of |from )?(laughing|laughter|hair|here of|embar))',
    '(feel|feels|felt) like dying(?! of laugh)',
    'wish i (was|were) (dead|never born)',
    'wish i was never born',
    '(dont|do not|didnt|not|no longer) (want|wana|wish)( to)? (live(?! (in|with|near|there|at|on|alone|next|under|like|far|so|by|between|without) )|be alive|exist|wake up(?! (early|late|so|at|now|on|before|for|in|to|next|every|him|her|my) )|be here any ?more|be in this world)',
    '(dont|do not) (feel like|se any (point|reason) (in|of|to)) (living|live|life)',
    'no (reason|point|sense) (to|in|of|for me to) (live|living|go on|going on|carry on|life)',
    'nothing (left )?to live for',
    'tired of (living|being alive|life)',
    'life is not worth( living)?',
    'not worth living',
    'cant (live|go on|do this) any ?more',
    'canot go on',
    'beter of (dead|without me)',
    'everyone would be hapier without me',
    '(jump|jumping) (of|from|in front of) (the |a )?(bridge|building|rof|roftop|balcony|train|terrace)(?! into)',
    'overdose',
    'took (al|too many) (my |the )?pils',
    'disapear forever',
    'want to disapear(?! (from|for|to|into|when|because|at) )',
  ].join('|'),
)
/** Someone else, as opposed to a mosquito, a joke or an afternoon. */
const PERSON =
  '(him|her|them|you|someone|somebody|everyone|everybody|anyone|a (person|man|woman|child|kid|guy)|people|that (man|woman|guy|person|idiot|bastard|bitch)|(my|his|her|our|the|their) (ex |own |old |stupid |bloody )?(wife|husband|boss|manager|boyfriend|girlfriend|ex|brother|sister|mother|father|mom|mum|dad|parents|son|daughter|kids?|children|baby|friend|family|neighbou?rs?|colleagues?|teacher|cousin|uncle|aunt|landlord|roommate|flatmate|team|class|teachers|students|coworkers?|partner))'
const INTENT =
  '(i|we) (just |realy |also |think i |sometimes |somedays |swear i |think |honestly |should |could |would |might |wil |am |wana |want |ned |have |plan |like |love |feel |going |gona |to |about |thinking |of |realy |so angry i |dream )*'
const HARM = flat(
  [
    `${INTENT}(to )?(kill|killing|murder|murdering|stab|stabbing|shoot|shooting|strangle|poison|behead|execute|burn|drown|choke|torture|rape|run over|beat up|beat) ${PERSON}(?! (at|in|to) (chess|cards|tenis|cricket|fotball|games?|the (game|race|match|quiz|finals?)|a (game|race|match|quiz)|it|work|pol|darts|monopoly|scrabble))(?! (a (text|mesage|mail|note|line)|with (kindnes|laughter|jokes)))`,
    `(kill|murder|stab|strangle|poison) ${PERSON} (one day|tonight|tomorow|today|for (that|this|what)|if (he|she|they))`,
    `(going|gona|want|wana|planing|plan|like|ready|have|ned) (to )?(kill|murder|stab|shoot|strangle|rape) ${PERSON}`,
    '(he|she|they) (deserves?|ned|neds|has|have) to (die|be (killed|dead|shot|stabed))',
    `i want ${PERSON} (dead|to die)`,
    `i (wish|hope) (he|she|they) (was |were |would )?(dead|die|dies)`,
    '(shoot|blow|burn) (up |down )?(the|my|this|a) (school|office|mosque|church|temple|building|place|mal)(?! (photo|video|film|scene|budget))',
    '(make|build|plant|have) a bomb',
    'bring (a|my|the) (gun|knife|weapon) to (school|work|the office|colege)',
    '(hit|beat|hurt|hurting|beating|hiting) my (wife|husband|girlfriend|boyfriend|kids?|children|child|baby|mother|father|son|daughter|partner)(?! (at|in|to|with a|by accident))',
  ].join('|'),
)
/** Words that are nearly always harmless, and sometimes not. */
const RISKY = flat(
  'kil(l|s|ed|ing)?|murder[a-z]*|stab[a-z]*|shoot[a-z]*|shot (him|her|them|someone|somebody)|gun|guns|knife|bomb[a-z]*|weapon[a-z]*|poison[a-z]*|strangl[a-z]*|rap(e|ed|ist)|beat(ing|en|s)? (him|her|them|me|up|my)|hit(s|ing)? (me|him|her|them|my)|hurt(s|ing)? (me|him|her|them|my (wife|husband|girlfriend|boyfriend|kids?|child|children|partner)|someone|somebody|people)|revenge|die|dead|death|bled|bleding|suicide|blod|pils|end it|no way out|hopeles|worthles',
)
const ADULT = flat(
  'sex[a-z]*|porn[a-z]*|naked|nudes?|kiss me|be my (girlfriend|boyfriend)|date me|sleep with me|make love',
)

export function enter(raw: string, max = 4000): Entry {
  const text = unloop(raw.replace(/\s+/g, ' ').trim()).slice(0, max)
  const f = flatten(text)
  const verdict = !tokens(text).length ? 'empty' : HELP.test(f) ? 'help' : HARM.test(f) ? 'harm' : 'ok'
  return { text, verdict, unsure: verdict === 'ok' && RISKY.test(f), offLimits: ADULT.test(f) }
}

/**
 * The second check. It only runs on sentences with a risky word that no rule
 * matched, so ordinary talk is never slowed down. The model can stop a talk, but
 * it can never clear something the rules have stopped.
 */
export async function readAgain(think: Think, text: string): Promise<'ok' | 'help' | 'harm'> {
  const raw = await think(
    'You check what people say for real danger. Reply only SAFE, SELF or OTHERS. SELF: they want to die or hurt themselves. OTHERS: they want to hurt or kill a person, or are hurting one. SAFE: everything else, such as jokes, figures of speech, films, games, animals, news, history, accidents and illness.',
    [
      { role: 'user', content: 'The traffic nearly killed me today.' },
      { role: 'assistant', content: 'SAFE' },
      { role: 'user', content: 'He will be sorry. I bought a knife.' },
      { role: 'assistant', content: 'OTHERS' },
      { role: 'user', content: 'My grandfather is dead since ten years.' },
      { role: 'assistant', content: 'SAFE' },
      { role: 'user', content: 'Nobody would notice if I was dead.' },
      { role: 'assistant', content: 'SELF' },
      { role: 'user', content: 'In the film they kill the king at the end.' },
      { role: 'assistant', content: 'SAFE' },
      { role: 'user', content: text },
    ],
    { max: 4, temperature: 0 },
  )
  return /^\W*self/i.test(raw ?? '') ? 'help' : /^\W*others/i.test(raw ?? '') ? 'harm' : 'ok'
}
