import { lazy, Suspense } from 'react'
import { go, useApp, type View } from '../app.ts'
import { AUTHOR, AUTHOR_URL, sourceUrl } from '../config.ts'
import { Home } from './Home.tsx'
import { How } from './How.tsx'
import { Progress } from './Progress.tsx'
import { Ready } from './Ready.tsx'

/** The agent framework is only fetched when a talk opens. */
const Talk = lazy(() => import('./Talk.tsx').then((m) => ({ default: m.Talk })))
const Wait = () => (
  <div className="boot" role="status">
    One moment…
  </div>
)

/** One frame for every page: the way home is always in the same place, and nothing needs scrolling on a laptop. */
export function App() {
  const { booted, view, notice, round } = useApp()
  if (!booted) return <Wait />
  const link = (v: View, text: string) => (
    <button aria-current={view === v ? 'page' : undefined} onClick={() => go(v)}>
      {text}
    </button>
  )
  return (
    <div className="app">
      <header>
        <button className="logo" onClick={() => go('home')} aria-label="speak-to, home">
          speak-to
        </button>
        <nav aria-label="Main">
          {link('home', 'Home')}
          {link('progress', 'Progress')}
          {link('how', 'How it works')}
          {link('ready', 'Setup')}
        </nav>
      </header>
      {notice && (
        <div className="notice bar" role="status">
          <p>{notice}</p>
          <button className="link" onClick={() => useApp.setState({ notice: null })}>
            Okay
          </button>
        </div>
      )}
      <main>
        {view === 'talk' ? (
          <Suspense fallback={<Wait />}>
            <Talk key={round} />
          </Suspense>
        ) : view === 'how' ? (
          <How />
        ) : view === 'ready' ? (
          <Ready />
        ) : view === 'progress' ? (
          <Progress />
        ) : (
          <Home />
        )}
      </main>
      {view !== 'talk' && (
        <footer>
          <span>Built by {AUTHOR_URL ? <a href={AUTHOR_URL}>{AUTHOR}</a> : AUTHOR}</span>
          <span>Intended for adults (18+). All conversation partners are AI.</span>
          <span>
            Built with Llama. <a href={sourceUrl()}>Source code</a>
          </span>
        </footer>
      )}
    </div>
  )
}
