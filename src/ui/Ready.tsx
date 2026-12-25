import { useState } from 'react'
import {
  allReady,
  canTalk,
  eraseEverything,
  go,
  loadParts,
  power,
  saveMemory,
  saveSettings,
  unloadParts,
  useApp,
} from '../app.ts'
import { downloadMB, PARTS, PARTS_FOR, type Power } from '../runtime/models.ts'
import { removeModels } from '../runtime/store.ts'
import { unlockAudio } from '../runtime/voice.ts'
import { memoryText, useUsage } from './Memory.tsx'

const size = (mb: number) => (mb >= 1000 ? `${(mb / 1000).toFixed(1)} GB` : `${Math.round(mb / 10) * 10} MB`)

export function Ready() {
  const { loading, settling, parts, error, settings, session, memory, device, offline } = useApp()
  const [erase, setErase] = useState(false)
  const [removed, setRemoved] = useState(false)
  const now = power(),
    use = useUsage(),
    all = PARTS_FOR[now].every((p) => parts[p] === 1)
  const talk = (typed: boolean) => {
    unlockAudio()
    useApp.setState((a) => ({ typed, round: a.round + 1 }))
    go(session ? 'talk' : 'home')
  }
  const choose = (p: Power) => {
    unloadParts()
    saveSettings({ power: p })
  }
  return (
    <div className="setup">
      <section>
        <h1>{all ? 'Ready.' : 'One download, then it’s yours.'}</h1>
        <p className="lede">
          Everything runs on your device, not on a server. After this it opens in seconds, even offline.
        </p>
        <fieldset className="choice">
          <legend className="sr">Which coach?</legend>
          {(['full', 'light'] as const).map((p) => (
            <label key={p} className={p === 'full' && !device?.webgpu ? 'off' : ''}>
              <input
                type="radio"
                name="power"
                checked={now === p}
                disabled={p === 'full' && !device?.webgpu}
                onChange={() => choose(p)}
              />
              <span>
                <strong>{p === 'full' ? 'Full coach' : 'Light coach'}</strong>
                {p === 'full'
                  ? 'Replies to what you really say. Needs a graphics chip with 4 GB or more.'
                  : 'Prepared questions only. Works on almost any computer.'}
              </span>
              <span className="num">{size(downloadMB(p))}</span>
            </label>
          ))}
        </fieldset>
        {device?.firefox && (
          <p className="small">
            Firefox stopped the full coach partway through a talk in testing. Please use Chrome or Edge for that one.
          </p>
        )}
        {!device?.webgpu && !device?.firefox && (
          <p className="small">This browser can’t reach a graphics chip, so only the light coach is available here.</p>
        )}
        <div className="actions">
          {allReady() && canTalk() ? (
            <button className="primary" onClick={() => talk(false)}>
              {session ? `Start “${session.title}”` : 'Choose what to practise'}
            </button>
          ) : (
            <button
              className="primary"
              disabled={loading}
              onClick={() => {
                unlockAudio()
                void loadParts()
              }}
            >
              {loading ? 'Downloading…' : error ? 'Try again' : `Download ${size(downloadMB(now))}`}
            </button>
          )}
          {!all && canTalk() && !loading && (
            <button className="secondary" onClick={() => void loadParts()}>
              Finish the download
            </button>
          )}
          {session && (
            <button className="link" onClick={() => talk(true)}>
              No microphone? Type instead
            </button>
          )}
        </div>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {settling ? (
          <p className="notice" role="status">
            The big model is moving onto your graphics chip. Your screen may freeze for a few seconds. That’s normal.
          </p>
        ) : (
          canTalk() &&
          !allReady() &&
          session && (
            <p className="small">
              Don’t want to wait?{' '}
              <button className="link" onClick={() => talk(false)}>
                Start with prepared questions
              </button>
              . Your screen may freeze for a moment when the big model arrives.
            </p>
          )
        )}
      </section>
      <section>
        <div className="parts" role="status">
          {PARTS_FOR[now].map((p) => {
            const v = parts[p] ?? 0
            return (
              <div key={p}>
                <span>
                  <b>{PARTS[p].name}</b>
                  <small>{PARTS[p].model}</small>
                </span>
                <span className="num">{v >= 1 ? 'Ready' : v > 0 ? `${Math.round(v * 100)}%` : size(PARTS[p].mb)}</span>
                <progress max={1} value={v} aria-label={PARTS[p].name} />
              </div>
            )
          })}
        </div>
        <div className="prefs">
          <label>
            About you, so your partner can follow
            <input
              name="about"
              maxLength={160}
              value={memory.about}
              onChange={(e) => saveMemory({ ...useApp.getState().memory, about: e.target.value })}
              placeholder="I run a small workshop, I love cricket"
            />
          </label>
          <label>
            Speaking speed
            <select
              name="speed"
              value={settings.speed}
              onChange={(e) => saveSettings({ speed: Number(e.target.value) })}
            >
              <option value={0.85}>Slow</option>
              <option value={0.93}>Relaxed</option>
              <option value={1}>Natural</option>
            </select>
          </label>
        </div>
        <p className="small">
          {memoryText(use)} Your voice is never stored.
          {offline && offline.done < offline.all
            ? ` Saving for offline use: ${offline.done} of ${offline.all}.`
            : offline
              ? ' Ready to use offline.'
              : ''}
        </p>
        <div className="actions">
          <button
            className="link"
            disabled={removed}
            onClick={() => {
              unloadParts()
              void removeModels().then(() => setRemoved(true))
            }}
          >
            {removed ? 'Models deleted' : 'Delete the models'}
          </button>
          <button
            className="link"
            onClick={() => {
              if (erase) void eraseEverything().then(() => setErase(false))
              else setErase(true)
            }}
          >
            {erase ? 'Yes, delete my progress for good' : 'Delete my progress'}
          </button>
        </div>
      </section>
    </div>
  )
}
