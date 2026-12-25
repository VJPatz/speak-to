import { useMemo, useState } from 'react'
import type { Talk } from '../agents/graph.ts'
import { plan } from '../agents/planner.ts'
import type { Score, Step } from '../agents/state.ts'
import { go, useApp } from '../app.ts'
import { HABITS, SKILLS, type Level } from '../curriculum.ts'
import { playSound } from '../runtime/voice.ts'
import { Behind, Everything } from './Panels.tsx'
import { Better, Dots, nextSituation, open } from './shared.tsx'

const isTalk = (s: Step) => s.tool === 'go_again' || s.tool === 'harder_partner'
const CARRIED = { held: 'it held this time.', slipped: 'it slipped again.', 'not tested': 'this talk didn’t need it.' }
const Marks = ({ label, score }: { label: string; score: Score }) => (
  <div className="marks">
    <span>{label}</span>
    <span className="pips" aria-hidden="true">
      {Array.from({ length: score.of }, (_, i) => (
        <i key={i} className={i < score.hit ? 'on' : ''} />
      ))}
    </span>
    <strong className="num">
      {score.hit} of {score.of}
    </strong>
  </div>
)

export function Outcome({
  talk,
  held,
  recording,
}: {
  talk: Talk
  held: number
  recording: (i: number) => Blob | null
}) {
  const { memory, typed } = useApp()
  const r = talk.result!,
    k = SKILLS[r.skill],
    next = useMemo(() => plan(memory, Date.now())[0]!, [memory]),
    steps = talk.steps.filter((s) => s.tool !== 'finish')
  const [show, setShow] = useState<'every' | 'behind' | null>(null)
  const a = recording(0),
    z = steps.some(isTalk) ? recording(talk.turns.length - 1) : null
  // Someone who did well at a level they chose shouldn't be sent back to the start for the next skill.
  const wentWell = !!r.up || (!!r.again?.of && r.again.hit / r.again.of >= 0.5),
    nextLevel = (wentWell ? Math.max(next.level, talk.level) : next.level) as Level
  const better = r.again && r.first.of && r.again.of && r.again.hit / r.again.of > r.first.hit / r.first.of
  return (
    <div className="outcome">
      <section className="score">
        <h1>
          {r.up
            ? `Level ${r.up} reached.`
            : better
              ? 'Better than when you started.'
              : r.again
                ? 'Not there yet, and that’s normal.'
                : 'A good start.'}
        </h1>
        <p className="lede">
          {k.name}: {k.goal.charAt(0).toLowerCase() + k.goal.slice(1)}
        </p>
        <Marks label="In the conversation" score={r.first} />
        {r.again && <Marks label="On your own, after" score={r.again} />}
        <p className="level">
          <Dots level={memory.skills[r.skill]?.level ?? 0} />
          {r.up
            ? 'You showed it in a new conversation, without help.'
            : r.again
              ? `A level needs ${Math.round(k.need * 100)}% of answers in the second conversation.`
              : 'Go again at the end next time. That’s what moves the level.'}
        </p>
        {(a || z) && (
          <div className="actions">
            {a && (
              <button className="secondary" onClick={() => void playSound(a)}>
                Hear your first answer
              </button>
            )}
            {z && (
              <button className="secondary" onClick={() => void playSound(z)}>
                Hear your last
              </button>
            )}
            <p className="small">
              Kept in memory only ({(held / 1e6).toFixed(1)} MB), and gone when you leave this page.
            </p>
          </div>
        )}
        <div className="actions">
          <button
            className="primary"
            onClick={() =>
              open(
                {
                  skill: next.skill,
                  level: nextLevel,
                  topic: '',
                  title: nextSituation(next.skill, memory.skills[next.skill]?.times ?? 0).title,
                },
                { typed },
              )
            }
          >
            Next: {SKILLS[next.skill].name}, level {nextLevel}
          </button>
          <button className="secondary" onClick={() => go('home')}>
            Home
          </button>
        </div>
        <p className="small">{next.why}</p>
      </section>
      <section className="learned">
        {r.redo ? (
          <div>
            <h2>What you changed</h2>
            <p className="was">{r.redo.from}</p>
            <p className="is">{r.redo.to}</p>
          </div>
        ) : r.best ? (
          <div>
            <h2>Your best answer</h2>
            <p className="is">{r.best.text}</p>
          </div>
        ) : (
          <div>
            <h2>Try this next time</h2>
            <p className="is">{k.move}</p>
          </div>
        )}
        <div>
          <h2>Your English</h2>
          {talk.patterns.length ? (
            <ul>
              {talk.patterns.slice(0, 2).map((p) => (
                <li key={p.kind}>
                  <Better {...p.examples[0]!} />
                  <small>{HABITS[p.kind].tip}</small>
                </li>
              ))}
            </ul>
          ) : (
            <p>Nothing got in the way of what you wanted to say.</p>
          )}
          {r.carried && (
            <p className="small">
              {HABITS[r.carried.kind].name}, from an earlier talk: {CARRIED[r.carried.outcome]}
            </p>
          )}
        </div>
        <div>
          <h2>How you talked</h2>
          <p>{r.tip}</p>
        </div>
        <div className="actions">
          <button className="link" onClick={() => setShow('every')}>
            Everything you said
          </button>
          <button className="link" onClick={() => setShow('behind')}>
            Behind the scenes
          </button>
        </div>
      </section>
      {show === 'every' && <Everything talk={talk} onClose={() => setShow(null)} />}
      {show === 'behind' && <Behind onClose={() => setShow(null)} />}
    </div>
  )
}
