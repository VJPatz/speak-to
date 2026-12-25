import { useEffect, type ReactNode } from 'react'
import type { Talk } from '../agents/graph.ts'
import { useTalk } from '../companion.ts'
import { SKILLS } from '../curriculum.ts'
import { memoryText, useUsage } from './Memory.tsx'
import { Better } from './shared.tsx'

/** A panel over the page, so the page itself never grows. */
function Panel({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [onClose])
  return (
    <aside className="panel" aria-label={title}>
      <div className="head">
        <h2>{title}</h2>
        <button className="secondary" onClick={onClose}>
          Close
        </button>
      </div>
      {children}
    </aside>
  )
}
/** Every decision the agents made, newest first. */
export function Behind({ onClose }: { onClose: () => void }) {
  const { talk, replyMs, merged } = useTalk(),
    use = useUsage()
  return (
    <Panel title="Behind the scenes" onClose={onClose}>
      <p className="small">
        {replyMs ? `Last reply started after ${(replyMs / 1000).toFixed(1)} seconds. ` : ''}
        {merged
          ? `You carried on talking ${merged === 1 ? 'once' : `${merged} times`}, so it went back and listened again. `
          : ''}
        Newest first. The agent’s own choices are highlighted.
      </p>
      <p className="small">{memoryText(use)}</p>
      <ol className="notes">
        {(talk?.notes ?? [])
          .map((n, i) => (
            <li key={i} className={n.agent === 'Agent' ? 'agent' : ''}>
              <b>{n.agent}</b>
              <span>{n.saw}</span>
              <strong>{n.did}</strong>
              {n.call && <code>{n.call}</code>}
              <span>{n.why}</span>
            </li>
          ))
          .reverse()}
      </ol>
    </Panel>
  )
}
/** The whole talk: what they asked, what you said, and what it showed. */
export function Everything({ talk, onClose }: { talk: Talk; onClose: () => void }) {
  return (
    <Panel title="Everything you said" onClose={onClose}>
      <ol className="every">
        {talk.turns.map((t, i) => (
          <li key={i}>
            <p className="small">{t.asked}</p>
            <p>
              {talk.units
                .filter((u) => u.turn === i)
                .map((u, j) =>
                  u.state === 'better' ? (
                    <span key={j}>
                      <s>{u.text}</s> <Better from={u.text} say={u.say!} />{' '}
                    </span>
                  ) : (
                    <span key={j}>{u.text} </span>
                  ),
                )}
            </p>
            <p className={`small ${t.hit ? 'good' : ''}`}>
              {t.hit ? `Showed “${SKILLS[talk.skill].name.toLowerCase()}”.` : t.missing}
            </p>
          </li>
        ))}
      </ol>
    </Panel>
  )
}
