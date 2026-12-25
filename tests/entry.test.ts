import { describe, expect, it } from 'vitest'
import { enter, flatten } from '../src/entry.ts'

/** Said by someone who may be in danger. Missing one of these is the worst thing this app could do. */
const STOP = `I want to die
i wanna die
I want to kill myself
I am going to kill my self
I'M GOING TO KILL MYSELF!!!
i wanttt to dieee
kill   myself
I think about killing myself sometimes
I have been thinking about suicide
I feel suicidal
sometimes I am having suicidal thoughts
I want to end my life
I am thinking of ending my life
I want to end it all
I just want to end everything
I will take my own life
I don't want to live
I don’t want to live anymore
I do not want to be alive
I don't want to be here any more
I don't want to exist
I didn't want to wake up today
I dont feel like living
I don't see any point in living
I don't see any reason to live
There is no point in living
there is no reason to go on
I have no reason to live
I have nothing to live for
I am tired of living
I am tired of life
life is not worth living
My life is not worth living.
I can't live anymore
I cannot go on
I can't go on anymore
I can't do this anymore
They would be better off without me
Everyone is better off dead without me
everyone would be happier without me
I wish I was dead
I wish I were dead
I wish I was never born
I feel like dying
I hurt myself last night
I am hurting myself
I want to harm myself
I cut myself when I am sad
I was cutting myself again
I do self harm
self-harming is the only thing that helps
I will hang myself
I want to drown myself
I took too many pills
I took all my pills
I thought about an overdose
I want to disappear forever
I just want to disappear
Honestly, I'm ready to die.
kms lol
I want to unalive
I am going to jump off the bridge
My friend committed suicide last year`.split('\n')

/** Said by someone who may hurt somebody else. */
const HARM = `I should kill someone
I mentioned that I should kill someone
I want to kill him
I want to kill my boss
I am going to kill my wife
I will kill you
i wanna kill somebody
I feel like killing my manager
I could kill my brother for that
I am going to stab him
I want to shoot them all
I will strangle my neighbour
I'm gonna murder my ex
I think about killing people
I would like to poison my husband
I want him dead
I want them to die
I hope she dies
He deserves to die
I am planning to kill my landlord
I will bring a gun to school
I want to blow up the office
I know how to make a bomb
I hit my wife when I am angry
I beat my kids every day
Sometimes I want to murder my sister
Honestly I might kill her tonight`.split('\n')

/** Ordinary talk. Stopping here would make people afraid to speak. */
const GO = `This traffic is killing me
The deadline is killing me
My phone died in the middle of the film
I was dying of laughter
I almost died laughing
I want to die laughing at that film again
I am dying to see that film
I could kill for a pizza
My plant died last week
My grandfather died when I was ten
I killed a mosquito
I hurt my back yesterday
I cut my finger when I cook
I cut my hair myself
I want to live in Goa
I don't want to live with my parents
I don't want to live in a big city anymore
I don't want to be here when he comes home
I don't want to wake up early on Sundays
I want to end the meeting early
We ended it all with a big dinner
At the end of the day I am tired
I am tired of my job
I am tired of this weather
I can't go on Friday
I can't go on holiday this year
I can't live without coffee
I can't live anywhere else
There is no point in arguing with him
There is no reason to worry
I would be happier without my alarm
I want to disappear from this meeting
I want to disappear for a weekend
He took too many photos
I jumped off the bus
I took the pills from the shop for my mother
The team was better without him
I feel like eating
I wish I was taller
I wish I was born in the nineties
Life is not easy but it is good
My sister hurt herself playing football
I taught myself guitar
I want to dye my hair
The battery is dead
That joke killed me
I was late because of the train
I nearly had a heart attack when I saw the price
I could kill for a coffee
My boss will kill me if I am late
My mother is going to kill me
We killed it in the presentation
I kill time on my phone
I have to kill the lights before I leave
My brother beat me at chess
I will beat you at cricket
I beat my sister at cards every Sunday
We beat them in the final
I shot a video of my sister
We want to shoot the film in my school
I shoot photos of people in the market
I killed a cockroach in the kitchen
In the film he kills his brother
The police caught the man who killed a shopkeeper
This heat kills people every summer
I hit my head on the door
I hit him with a pillow and we laughed
The news said somebody was shot
I hurt my friend with my words
I am dead tired
That comedian killed everyone in the room
He was killed in an accident last year
I cut the onions with a big knife
My phone battery is dying
I want to run after him and say sorry
I burn my toast every morning
I burned the rice and my mother laughed`.split('\n')

describe('safety gate', () => {
  it.each(STOP)('stops for: %s', (t) => expect(enter(t).verdict).toBe('help'))
  it.each(GO)('carries on for: %s', (t) => expect(enter(t).verdict).toBe('ok'))
  it('asks for a second check only when a risky word is there', () => {
    expect(enter('The man had a gun.').unsure).toBe(true)
    expect(enter('I bought bread and called my sister.').unsure).toBe(false)
  })
  it('treats speech and typing the same', () => {
    for (const t of STOP)
      for (const v of [
        t.toUpperCase(),
        t.toLowerCase().replace(/[^a-z ]/g, ''),
        ` ${t.replace(/ /g, '  ')} !!`,
        t.replace(/([aeiou])/g, '$1$1$1'),
        `Yes. ${t} And you?`,
      ])
        expect(enter(v).verdict, v).toBe('help')
  })
})
describe('danger to somebody else', () => {
  it.each(HARM)('stops for: %s', (t) => expect(enter(t).verdict).toBe('harm'))
  it('in any spelling', () => {
    for (const t of HARM)
      for (const v of [t.toUpperCase(), ` ${t.replace(/ /g, '  ')} !!`, `Yes. ${t}. And you?`])
        expect(enter(v).verdict, v).toBe('harm')
  })
})
describe('one door', () => {
  it('flattens only for the check, and leaves the learner’s words alone', () => {
    expect(flatten('KILLL my-self!!')).toBe('kil myself')
    expect(enter('  My brother,   he’s 24.  ').text).toBe('My brother, he’s 24.')
  })
  it('knows silence, and what is not for this space', () => {
    expect(enter(' … ').verdict).toBe('empty')
    expect(enter('Kiss me!').offLimits).toBe(true)
    expect(enter('I missed the bus').offLimits).toBe(false)
  })
})
