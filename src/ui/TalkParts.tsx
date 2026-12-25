import { useEffect, useState } from 'react'
import type { Talk } from '../agents/graph.ts'
import { typedMs } from '../companion.ts'
import { TOOLS } from '../curriculum.ts'

/** The path so far. Nobody knows it in advance, because the agent chooses each step after seeing the last one. */
export function Trail({ talk }: { talk: Talk | null }) {
  const steps = talk?.steps.filter((s) => s.tool !== 'finish') ?? []
  const items: [string, string][] = [
    ['Conversation', steps.length ? 'done' : 'now'],
    ...steps.map((s): [string, string] => [TOOLS[s.tool].name, s.result ?? 'now']),
  ]
  return (
    <ol className="trail" aria-label="Steps so far">
      {items.map(([x, r], i) => (
        <li
          key={i}
          className={r === 'worked' ? 'ok' : r === 'not yet' ? 'no' : r}
          aria-current={r === 'now' ? 'step' : undefined}
        >
          {x}
          {r !== 'now' && <span className="sr"> ({r})</span>}
        </li>
      ))}
    </ol>
  )
}

/** How long is a good answer? The bar shows it quietly. Words appear only past that. */
function LengthBar({ seconds, turn: [lo, hi] }: { seconds: number; turn: [number, number] }) {
  const end = hi * 2
  return (
    <div className="length">
      <div className="track" aria-hidden="true">
        <b style={{ left: `${(lo / end) * 100}%`, width: `${((hi - lo) / end) * 100}%` }} />
        <i style={{ width: `${Math.min(100, (seconds / end) * 100)}%` }} />
      </div>
      <p className="small" role="status">
        {seconds < hi
          ? 'Green is a comfortable length.'
          : seconds < end
            ? 'Good length. Finish your thought.'
            : 'Leave them something to ask.'}
      </p>
    </div>
  )
}
export function Length({ since, turn }: { since: number; turn: [number, number] }) {
  const [now, setNow] = useState(performance.now())
  useEffect(() => {
    const id = setInterval(() => setNow(performance.now()), 250)
    return () => clearInterval(id)
  }, [])
  return <LengthBar seconds={(now - since) / 1000} turn={turn} />
}

export function Typed({ onSend, turn }: { onSend: (t: string) => void; turn: [number, number] | null }) {
  const [draft, setDraft] = useState('')
  const send = () => {
    if (draft.trim()) onSend(draft)
  }
  return (
    <form
      className="typed"
      onSubmit={(e) => {
        e.preventDefault()
        send()
      }}
    >
      <label className="sr" htmlFor="answer">
        Your answer
      </label>
      <textarea
        id="answer"
        name="answer"
        autoFocus
        rows={3}
        value={draft}
        placeholder="Type what you would say"
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault()
            send()
          }
        }}
      />
      {turn && draft && <LengthBar seconds={typedMs(draft) / 1000} turn={turn} />}
      <button className="primary" disabled={!draft.trim()}>
        Send
      </button>
    </form>
  )
}
