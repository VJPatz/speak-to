import { useEffect, useRef, useState } from 'react'
import { again as inAgain, setting } from '../agents/graph.ts'
import type { Step } from '../agents/state.ts'
import { go, useApp } from '../app.ts'
import { Companion, useTalk, type Phase } from '../companion.ts'
import { HABITS, LEVELS, SKILLS, TOOLS } from '../curriculum.ts'
import { enter } from '../entry.ts'
import { unlockAudio } from '../runtime/voice.ts'
import { Outcome } from './Outcome.tsx'
import { Behind } from './Panels.tsx'
import { Better } from './shared.tsx'
import { Support } from './Support.tsx'
import { Length, Trail, Typed } from './TalkParts.tsx'

const STATUS: Record<Phase, string> = {
  idle: '',
  starting: 'Getting ready',
  theirs: 'Listen',
  yours: 'Your turn',
  speaking: 'Listening',
  holding: 'Take your time',
  thinking: 'One moment',
  done: '',
  paused: 'Paused',
  serious: '',
}
const WHO: Record<Step['by'], string> = {
  model: 'Chosen by the AI agent',
  rules: 'Chosen by the backup rules',
  'only choice': 'The next step at this point',
}

export function Talk() {
  const { session, typed, resume, settings } = useApp()
  const t = useTalk(),
    talker = useRef<Companion | null>(null)
  const [behind, setBehind] = useState(false)
  const c = () => talker.current

  const start = () => {
    const { session, memory, typed } = useApp.getState()
    if (!session) {
      go('home')
      return
    }
    unlockAudio()
    // The boxes go through the same check as everything said out loud.
    const boxes = resume ? [] : [enter(memory.about, 160), enter(session.topic, 160)]
    const danger = boxes.map((x) => x.verdict).find((v) => v === 'help' || v === 'harm')
    if (danger) {
      useTalk.setState({ phase: 'serious', danger })
      return
    }
    if (boxes.some((x) => x.offLimits)) {
      useTalk.setState({ phase: 'idle', error: 'Let’s pick something else to talk about.' })
      return
    }
    talker.current?.close()
    talker.current = new Companion({
      session: { ...session, topic: enter(session.topic, 160).text },
      typed,
      speed: settings.speed,
      resume,
    })
    void talker.current.start()
  }
  useEffect(() => {
    const id = setTimeout(start, 0)
    return () => {
      clearTimeout(id)
      talker.current?.close()
      talker.current = null
    }
  }, [])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('textarea, button, input, a, summary')) return
      if (e.code === 'Space') {
        e.preventDefault()
        if (useTalk.getState().phase === 'theirs') c()?.skip()
        else void c()?.answer()
      }
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [])

  if (t.phase === 'serious')
    return (
      <Support
        danger={t.danger}
        onBack={() => {
          if (talker.current) void talker.current.resumeAfterHalt()
          else go('home')
        }}
        onLeave={() => go('home')}
      />
    )
  if (t.phase === 'idle' || !session)
    return t.error ? (
      <div className="centre">
        <h1>One thing first.</h1>
        <p className="error" role="alert">
          {t.error}
        </p>
        <div className="actions">
          <button className="primary" onClick={start}>
            Try again
          </button>
          {/microphone/i.test(t.error) && (
            <button
              className="secondary"
              onClick={() => {
                useApp.setState({ typed: true })
                start()
              }}
            >
              Type instead
            </button>
          )}
          <button className="link" onClick={() => go('home')}>
            Home
          </button>
        </div>
      </div>
    ) : (
      <div className="boot" role="status">
        One moment…
      </div>
    )
  if (t.phase === 'done')
    return <Outcome talk={t.talk!} held={c()?.held() ?? 0} recording={(i) => c()?.recording(i) ?? null} />

  const talk = t.talk,
    mine = t.phase === 'yours' || t.phase === 'speaking' || t.phase === 'holding',
    skill = SKILLS[talk?.skill ?? session.skill]
  const by = t.line?.by ?? 'partner',
    step = talk?.steps.at(-1),
    live = step && !step.result ? step : null,
    coaching = by === 'coach',
    second = !!talk && inAgain(talk)
  const level = second ? step!.level! : (talk?.plan?.level ?? session.level)
  const drill = live?.tool === 'fix_sentence' ? talk!.patterns[live.pattern!] : null,
    redo = live?.tool === 'retry_moment' ? talk!.turns[live.turn!] : null,
    last = talk?.turns.at(-1)
  const reading = t.phase === 'thinking' && !!talk?.steps && !talk.steps.length && talk.lines.at(-1)?.by === 'coach',
    closing = t.phase === 'thinking' && !!talk?.over
  const turns = talk?.turns.filter((x) => x.step === (second ? talk.steps.length : 0)).length ?? 0
  const said = t.phase === 'theirs' ? t.line!.text : (talk?.lines.at(-1)?.text ?? t.line?.text ?? '')
  const shown = t.phase === 'theirs' ? t.reached.length : said.length
  // After two tries: one way to say it, always next to the question it answers.
  const done = step?.tool === 'retry_moment' && step.result ? step : null,
    shownTo =
      !coaching || !done
        ? null
        : t.line?.text === done.shown
          ? talk!.turns[done.turn!]!.asked
          : t.line?.text === skill.strong
            ? skill.question
            : null
  const scene = talk && !talk.turns.length ? setting(talk)?.scene : null
  const yourMove = !/\?/.test(said) && t.at === 'hear' && !coaching
  // At level 1 the starters stay on screen. After that, and in the second conversation, only on request.
  const starters =
    mine && t.at !== 'drill' && (t.help || (level === 1 && !second && t.at === 'hear') || t.at === 'retry')

  return (
    <div className="talk" data-floor={mine ? 'you' : 'them'}>
      <div className="top">
        <strong>{skill.name}</strong>
        <Trail talk={talk} />
        <button className="link" aria-expanded={behind} onClick={() => setBehind(!behind)}>
          Behind the scenes
        </button>
      </div>
      <section className={`floor them ${by}`} aria-label={coaching ? 'Your coach' : LEVELS[level].partner}>
        <p className="who">
          {coaching ? 'Your coach' : LEVELS[level].partner}
          {coaching && live && !reading && (
            <span>
              {TOOLS[live.tool].name}. {WHO[live.by]}.
            </span>
          )}
        </p>
        {scene && <p className="scene">{scene}</p>}
        {shownTo ? (
          <div className="card">
            <p>
              <b>They asked</b>
              {shownTo}
            </p>
            <p className="better">
              <b>One way to say it</b>
              {said}
            </p>
            {step!.shown && (
              <p className="small">Built from your answer. The details are made up, so yours will be better.</p>
            )}
          </div>
        ) : coaching && redo && !reading ? (
          <div className="card">
            <p>
              <b>They asked</b>
              {redo.asked}
            </p>
            <p>
              <b>You said</b>
              {live!.tries ? last!.text : redo.text}
            </p>
            <p className="missing" role="status">
              <b>What’s missing</b>
              {live!.missing}
            </p>
          </div>
        ) : coaching && drill ? (
          <div className="card">
            <p>
              <b>You said</b>
              {drill.examples[0]!.from}
            </p>
            <p className="better">
              <b>Try</b>
              <Better {...drill.examples[0]!} />
            </p>
            <p className="small">{HABITS[drill.kind].tip}</p>
          </div>
        ) : (
          <p className="line" aria-live="polite">
            {reading ? (
              'Going through everything you said, then choosing where to start.'
            ) : closing ? (
              'Adding it all up.'
            ) : (
              <>
                {said.slice(0, shown)}
                <span className="later" aria-hidden="true">
                  {said.slice(shown)}
                </span>
              </>
            )}
          </p>
        )}
        <div className="tools">
          {t.phase === 'theirs' && (
            <button className="link" onClick={() => c()?.skip()}>
              I’ve got it, go on
            </button>
          )}
          {t.phase === 'yours' && (
            <button className="link" onClick={() => c()?.replay()}>
              Say it again
            </button>
          )}
        </div>
      </section>
      <section className="floor you" aria-label="You">
        <div className="body">
          <p className="status" role="status">
            {t.phase === 'yours' && yourMove
              ? 'Your move'
              : t.phase === 'yours' && t.at === 'drill'
                ? typed
                  ? 'Put it your way'
                  : 'Say it your way'
                : t.phase === 'yours' && t.at === 'retry'
                  ? 'Answer again'
                  : STATUS[t.phase]}
          </p>
          {t.phase === 'yours' && yourMove && turns > 0 && <p>They didn’t ask anything. Add something, or ask them.</p>}
          {!typed && mine && (
            <div className="voice" aria-hidden="true">
              <i style={{ transform: `scaleX(${0.03 + t.level * 0.97})` }} />
            </div>
          )}
          {!typed && t.at !== 'drill' && t.since !== null && mine && talk?.plan && (
            <Length since={t.since} turn={talk.plan.turn} />
          )}
          {t.phase === 'thinking' && !reading && !closing && last && <p className="heard">“{last.text}”</p>}
          {starters && (
            <div className="help">
              <p>{skill.move}</p>
              <ul>
                {skill.frame.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
            </div>
          )}
          {t.error && (
            <p className="error" role="alert">
              {t.error}
            </p>
          )}
          {typed && mine && (
            <Typed
              key={`${talk?.turns.length}-${talk?.lines.length}`}
              turn={t.at === 'hear' ? (talk?.plan?.turn ?? null) : null}
              onSend={(x) => void c()?.answer(x)}
            />
          )}
        </div>
        <div className="controls">
          {t.phase === 'paused' ? (
            <button className="primary" onClick={() => c()?.resume()}>
              Carry on
            </button>
          ) : (
            <>
              {!typed && mine && (
                <button className="primary" disabled={t.phase === 'yours'} onClick={() => void c()?.answer()}>
                  I’m done
                </button>
              )}
              {mine && t.at === 'hear' && (level > 1 || second) && (
                <button className="secondary" aria-expanded={t.help} onClick={() => c()?.helpNow()}>
                  Help me
                </button>
              )}
              {mine && t.at === 'drill' && (
                <button className="secondary" onClick={() => void c()?.reject()}>
                  That’s not what I said
                </button>
              )}
              {mine && (t.at === 'retry' || t.at === 'drill') && (
                <button className="link" onClick={() => void c()?.skipStep()}>
                  Skip this
                </button>
              )}
              {(mine || t.phase === 'theirs') && (
                <button className="link" onClick={() => c()?.pause()}>
                  Pause
                </button>
              )}
              {mine && t.at === 'hear' && !talk?.steps.length && turns >= 1 && (
                <button className="link" onClick={() => void c()?.wrapUp()}>
                  On to the practice
                </button>
              )}
              {mine && !!talk?.steps.length && (
                <button className="link" onClick={() => void c()?.wrapUp()}>
                  Finish here
                </button>
              )}
            </>
          )}
        </div>
      </section>
      {behind && <Behind onClose={() => setBehind(false)} />}
    </div>
  )
}
