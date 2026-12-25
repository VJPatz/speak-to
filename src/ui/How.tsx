import { useState } from 'react'
import { LEVELS, SKILLS, TOOLS, type Level, type Tool } from '../curriculum.ts'
import { PARTS, type Part } from '../runtime/models.ts'
import { SITUATIONS } from '../situations.ts'

const TABS = ['A session', 'What’s inside', 'The models', 'Privacy and limits'] as const
const situations = Object.values(SITUATIONS).flat().length
const SESSION: [string, string][] = [
  ['See the move', 'One small skill, and the same question answered twice: weak and strong.'],
  [
    'Have the conversation',
    'One person, with a reason to ask. If you say “it was nice”, they want to know “nice how?”.',
  ],
  [
    'Work on one or two moments',
    'You try again first, with exactly what was missing. An example comes only after two tries.',
  ],
  ['Go again, without help', 'The same person, one step further. Only this part can move your level.'],
]

type Kind = 'model' | 'rules' | 'speech'
function Node({ kind, name, children }: { kind: Kind; name: string; children: React.ReactNode }) {
  return (
    <div className={`node ${kind}`}>
      <b>{name}</b>
      {children}
    </div>
  )
}

/** What happens to a sentence, and to a whole talk. */
function Schema() {
  const tools = (Object.keys(TOOLS) as Tool[]).map((t) => TOOLS[t].name)
  return (
    <div className="schema">
      <div className="lane">
        <h3>
          While you talk<small>Repeats for every answer</small>
        </h3>
        <ol className="flow">
          <li>
            <Node kind="speech" name="Listen">
              <small>Moonshine writes it down. Smart Turn hears if you’ve finished.</small>
            </Node>
          </li>
          <li>
            <Node kind="rules" name="Check">
              <small>Is anyone in danger? Did the answer show the skill?</small>
            </Node>
          </li>
          <li>
            <Node kind="rules" name="Aim">
              <small>What should the partner want now: a detail, a reason, a doubt?</small>
            </Node>
          </li>
          <li>
            <Node kind="model" name="Reply">
              <small>Llama writes one or two sentences, in this situation.</small>
            </Node>
          </li>
          <li>
            <Node kind="speech" name="Speak">
              <small>Kokoro says it.</small>
            </Node>
          </li>
        </ol>
      </div>
      <div className="lane">
        <h3>
          After you talk<small>Repeats until the agent finishes</small>
        </h3>
        <ol className="flow">
          <li>
            <Node kind="model" name="Read it all">
              <small>Finds sentences to correct, and good answers the rules missed.</small>
            </Node>
          </li>
          <li className="wide">
            <Node kind="model" name="The agent chooses one tool">
              <div className="choices">
                {tools.map((t) => (
                  <span key={t}>{t}</span>
                ))}
              </div>
            </Node>
          </li>
          <li className="back">
            <Node kind="rules" name="Did it work?">
              <small>The result goes back to the agent, and it chooses again.</small>
            </Node>
          </li>
          <li>
            <Node kind="rules" name="Remember">
              <small>Levels and habits, for next time.</small>
            </Node>
          </li>
        </ol>
      </div>
      <p className="key">
        <span>
          <i className="model" />
          Llama 3.2 decides or writes
        </span>
        <span>
          <i />
          Plain rules
        </span>
        <span>
          <i className="speech" />
          Small speech models
        </span>
      </p>
    </div>
  )
}

export function How() {
  const [tab, setTab] = useState(0)
  return (
    <div className="how">
      <h1>How it works</h1>
      <div className="tabs" role="tablist">
        {TABS.map((t, i) => (
          <button
            key={t}
            role="tab"
            id={`tab-${i}`}
            aria-selected={tab === i}
            aria-controls="tab-panel"
            onClick={() => setTab(i)}
          >
            {t}
          </button>
        ))}
      </div>
      <div id="tab-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {tab === 0 && (
          <div className="two">
            <ol className="session-steps">
              {SESSION.map(([a, b]) => (
                <li key={a}>
                  <strong>{a}</strong>
                  <p>{b}</p>
                </li>
              ))}
            </ol>
            <div>
              <h2>Three levels, less help each time</h2>
              <dl className="rows">
                {([1, 2, 3] as Level[]).map((l) => (
                  <div key={l}>
                    <dt>{LEVELS[l].name}</dt>
                    <dd>{LEVELS[l].about}</dd>
                  </div>
                ))}
              </dl>
              <p>Start at any level. Passing one counts the ones below it.</p>
              <h2>Where the questions come from</h2>
              <p>
                {Object.keys(SKILLS).length} skills, {situations} situations, all written by hand. Each has a person
                with a life and a view, so follow-ups belong together. Your own subject works too.
              </p>
            </div>
          </div>
        )}
        {tab === 1 && (
          <>
            <Schema />
            <p className="small after">
              There is one agent. It sees the evidence, picks one tool, sees what happened, and picks again. It’s asked
              twice, with the list turned around. If its two answers differ, or the tool isn’t allowed yet, rules
              decide, and you always see which one it was. Everything else is a step with one job.
            </p>
          </>
        )}
        {tab === 2 && (
          <div className="two">
            <dl className="rows models">
              {(Object.keys(PARTS) as Part[]).map((p) => (
                <div key={p}>
                  <dt>{PARTS[p].model}</dt>
                  <dd>
                    {PARTS[p].what}
                    <small className="num">{PARTS[p].mb} MB</small>
                  </dd>
                </div>
              ))}
            </dl>
            <div>
              <h2>All on your device</h2>
              <p>
                These are open models, downloaded once into your browser’s storage. They can’t reach your files. Setup
                shows how much memory they use, and can delete them.
              </p>
              <p>
                Rules check an answer first, because small chat models are too polite: they call everything great. The
                chat model may then rescue a good answer the rules missed, but it can’t fail one.
              </p>
              <p className="small">
                Built with Llama. Llama 3.2 is licensed under the Llama 3.2 Community License, Copyright © Meta
                Platforms, Inc. All Rights Reserved.
              </p>
            </div>
          </div>
        )}
        {tab === 3 && (
          <div className="two">
            <div>
              <h2>Private</h2>
              <p>
                Your voice and your words never leave your device. There is no server, no account and no tracking. Turn
                off your Wi-Fi after the download, and it still works.
              </p>
              <p>
                Recordings stay in memory and are gone when you leave the result page. Your progress is saved as text in
                this browser.
              </p>
              <p>
                Like any website, GitHub sees that your address opened this page. Hugging Face, which hosts the models,
                sees that it downloaded them.
              </p>
            </div>
            <div>
              <h2>What it can’t do</h2>
              <p>It mishears, more often with strong accents or noise. Tap “That’s not what I said” when it does.</p>
              <p>It doesn’t judge pronunciation, and it doesn’t check whether what you say is true.</p>
              <p>The model is small. Now and then a reply misses the point, and a good answer isn’t recognised.</p>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
