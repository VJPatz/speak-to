import { useEffect, useRef, useState } from 'react'
import { levelFor, plan } from '../agents/planner.ts'
import { dropSaved, saveMemory, useApp } from '../app.ts'
import { LEVELS, SKILL_IDS, SKILLS, type Level, type SkillId } from '../curriculum.ts'
import { ownScene, SITUATIONS } from '../situations.ts'
import { hush, playSound, recording, unlockAudio } from '../runtime/voice.ts'
import { Dots, open } from './shared.tsx'

export function Home() {
  const { memory, saved } = useApp()
  const [now] = useState(Date.now())
  const picks = plan(memory, now),
    first = !memory.history.length
  const [skill, setSkill] = useState<SkillId>(picks[0]!.skill)
  const times = (k: SkillId) => (memory.skills[k]?.times ?? 0) % SITUATIONS[k].length
  /** Null means the suggested level. Once they pick one, it stays, whatever skill they look at. */
  const [chosen, setChosen] = useState<Level | null>(null)
  const [at, setAt] = useState(times(skill))
  const [topic, setTopic] = useState('')
  const s = SKILLS[skill],
    level = chosen ?? levelFor(memory, skill),
    own = at === SITUATIONS[skill].length,
    scene = own ? ownScene : SITUATIONS[skill][at]!.scene,
    pick = picks.find((p) => p.skill === skill)!
  const choose = (k: SkillId) => {
    hush()
    setSkill(k)
    setAt(own ? SITUATIONS[k].length : times(k))
  }
  const start = () =>
    open({
      skill,
      level,
      topic: own ? topic.trim() : '',
      title: own ? topic.trim() || 'Your own subject' : SITUATIONS[skill][at]!.title,
    })
  return (
    <div className="home-grid">
      <section className="pick">
        <h1>{first ? 'Get better at speaking by having real conversations.' : 'What do you want to practise?'}</h1>
        <div className="skills" role="radiogroup" aria-label="Skill">
          {SKILL_IDS.map((k) => (
            <button key={k} role="radio" aria-checked={k === skill} onClick={() => choose(k)}>
              <span>
                <strong>{SKILLS[k].name}</strong>
                <small>{SKILLS[k].goal}</small>
              </span>
              {k === picks[0]!.skill && <em>Suggested</em>}
              <Dots level={memory.skills[k]?.level ?? 0} />
            </button>
          ))}
        </div>
      </section>
      <form
        className="session"
        aria-label={s.name}
        onSubmit={(e) => {
          e.preventDefault()
          start()
        }}
      >
        {saved ? (
          <div className="saved">
            <p>You stopped in the middle of “{saved.title}”.</p>
            <button
              type="button"
              className="secondary"
              onClick={() => open({ skill: saved.skill, level: 1, topic: '', title: saved.title }, { resume: true })}
            >
              Carry on
            </button>
            <button type="button" className="link" onClick={dropSaved}>
              Forget it
            </button>
          </div>
        ) : (
          <p className="why">{pick.why}</p>
        )}
        <h2>{s.move}</h2>
        <Example key={skill} skill={skill} />
        <fieldset className="topics">
          <legend>Situation</legend>
          {SITUATIONS[skill].map((o, i) => (
            <label key={o.title}>
              <input type="radio" name="topic" checked={at === i} onChange={() => setAt(i)} />
              <span>{o.title}</span>
            </label>
          ))}
          <label>
            <input type="radio" name="topic" checked={own} onChange={() => setAt(SITUATIONS[skill].length)} />
            <span>My own subject</span>
          </label>
          <p className="scene">{scene}</p>
        </fieldset>
        {own && (
          <input
            className="own"
            name="own"
            aria-label="Your subject"
            autoFocus
            maxLength={160}
            autoComplete="off"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Anything: work, an idea, your week"
          />
        )}
        <div className="row">
          <fieldset className="seg">
            <legend>Level, start at any</legend>
            {([1, 2, 3] as const).map((n) => (
              <label key={n} title={LEVELS[n].about}>
                <input type="radio" name="level" checked={level === n} onChange={() => setChosen(n)} />
                <span>{LEVELS[n].name}</span>
              </label>
            ))}
          </fieldset>
          <fieldset className="seg">
            <legend>Minutes</legend>
            {[5, 10, 15].map((n) => (
              <label key={n}>
                <input
                  type="radio"
                  name="minutes"
                  checked={memory.minutes === n}
                  onChange={() => saveMemory({ ...useApp.getState().memory, minutes: n })}
                />
                <span>{n}</span>
              </label>
            ))}
          </fieldset>
        </div>
        <div className="go">
          <button className="primary">Start talking</button>
          <p className="small">{LEVELS[level].about} Free, and nothing you say leaves your device.</p>
        </div>
      </form>
    </div>
  )
}

/** The same question, answered twice. Hearing the difference takes twenty seconds and explains more than any rule. */
function Example({ skill }: { skill: SkillId }) {
  const s = SKILLS[skill],
    [at, setAt] = useState(-1),
    alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
      hush()
    }
  }, [])
  const rows = [
    ['They ask', s.question, 'partner'],
    ['Weak', s.weak, 'you'],
    ['Strong', s.strong, 'you'],
  ] as const
  const play = async () => {
    if (at >= 0) {
      hush()
      setAt(-1)
      return
    }
    unlockAudio()
    for (const [i, [, text, by]] of rows.entries()) {
      setAt(i)
      const ok = await fetch(recording(by, text))
        .then((r) => r.blob())
        .then((b) => playSound(b))
        .catch(() => false)
      if (!alive.current) return
      if (!ok) break
      await new Promise((r) => setTimeout(r, 350))
      if (!alive.current) return
    }
    setAt(-1)
  }
  return (
    <figure className="example">
      <dl>
        {rows.map(([k, text], i) => (
          <div key={k} className={`${k.toLowerCase().replace(' ', '-')} ${at === i ? 'now' : ''}`}>
            <dt>{k}</dt>
            <dd>{text}</dd>
          </div>
        ))}
      </dl>
      <button type="button" className="link" onClick={() => void play()}>
        {at >= 0 ? 'Stop' : 'Hear the difference'}
      </button>
    </figure>
  )
}
