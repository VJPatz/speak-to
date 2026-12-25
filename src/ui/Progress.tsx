import { useState } from 'react'
import { ago_, need, stateOf } from '../agents/habits.ts'
import { plan } from '../agents/planner.ts'
import { useApp } from '../app.ts'
import { HABITS, SKILL_IDS, SKILLS, type Kind } from '../curriculum.ts'
import { Dots } from './shared.tsx'

export function Progress() {
  const { memory } = useApp()
  const [now] = useState(Date.now())
  const habits = (Object.entries(memory.habits) as [Kind, NonNullable<(typeof memory.habits)[Kind]>][])
    .sort((a, b) => need(b[0], b[1], now) - need(a[0], a[1], now))
    .slice(0, 5)
  const talks = [...memory.history].reverse().slice(0, 5),
    next = plan(memory, now)[0]!,
    minutes = Math.round(memory.history.reduce((n, h) => n + h.spokenMs, 0) / 60000)
  return (
    <div className="progress-grid">
      <section>
        <h1>Your progress</h1>
        <p className="lede">
          {memory.history.length
            ? `${memory.history.length} ${memory.history.length === 1 ? 'talk' : 'talks'}, ${minutes} ${minutes === 1 ? 'minute' : 'minutes'} of you speaking. Next up: ${SKILLS[next.skill].name.toLowerCase()}.`
            : 'Nothing here yet. It fills up after your first talk.'}
        </p>
        <ul className="ladder">
          {SKILL_IDS.map((k) => {
            const m = memory.skills[k],
              seen = memory.seen[k]
            return (
              <li key={k}>
                <strong>{SKILLS[k].name}</strong>
                <Dots level={m?.level ?? 0} />
                <span>
                  {seen
                    ? `Last talk: ${seen.hit} of ${seen.of} answers`
                    : m
                      ? `Practised ${m.times} ${m.times === 1 ? 'time' : 'times'}`
                      : 'Not tried yet'}
                </span>
              </li>
            )
          })}
        </ul>
        <p className="small">
          One dot is one level, shown in a new conversation without help. Practice in between doesn’t count, so a dot
          means you can do it.
        </p>
      </section>
      <section>
        <h2>Last talks</h2>
        {talks.length ? (
          <table>
            <thead>
              <tr>
                <th>Skill</th>
                <th>At first</th>
                <th>On your own</th>
                <th>
                  <span className="sr">Level up</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {talks.map((h) => (
                <tr key={h.date}>
                  <td>
                    {SKILLS[h.skill].name}
                    <small>{ago_(now - h.date)}</small>
                  </td>
                  <td className="num">
                    {h.first.hit} of {h.first.of}
                  </td>
                  <td className="num">{h.again ? `${h.again.hit} of ${h.again.of}` : 'Stopped'}</td>
                  <td>{h.up ? 'Level up' : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p>Your first and last score will be next to each other here.</p>
        )}
        <h2>Language habits</h2>
        {habits.length ? (
          <ul className="habits">
            {habits.map(([k, h]) => {
              const st = stateOf(h)
              return (
                <li key={k} className={st.replace(/ /g, '-')}>
                  <strong>{HABITS[k].name}</strong>
                  <em>{st === 'steady' ? 'Steady' : st === 'settling' ? 'Settling' : 'Needs another go'}</em>
                  <span>{HABITS[k].tip}</span>
                </li>
              )
            })}
          </ul>
        ) : (
          <p>Small mistakes that come back are kept here, until two clean talks some days apart.</p>
        )}
      </section>
    </div>
  )
}
