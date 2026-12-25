# Architecture

speak-to is a static website. Everything after the first download happens in the visitor's browser: listening, deciding, writing and speaking.

## The system

```mermaid
flowchart TB
  subgraph page["Browser tab"]
    UI["Screens<br/>src/ui"]
    COMP["Companion<br/>src/companion.ts"]
    GRAPH["Agent graph<br/>src/agents/graph.ts"]
    DOOR["Entry check<br/>src/entry.ts"]
  end
  subgraph speechw["Speech worker, CPU"]
    EARS["Moonshine"]
    TURN["Smart Turn"]
    VOICE["Kokoro"]
  end
  subgraph brainw["Chat worker, WebGPU"]
    LLM["Llama 3.2 3B"]
  end
  subgraph carefulw["Second listener, CPU, only when needed"]
    WHISPER["Whisper base"]
  end
  MIC(["Microphone"]) --> VAD["Silero VAD"] --> COMP
  COMP <--> EARS & TURN
  COMP --> DOOR --> GRAPH
  GRAPH <--> LLM
  GRAPH -. before a correction .-> WHISPER
  GRAPH --> COMP --> VOICE --> SPK(["Speaker"])
  COMP <--> UI
  GRAPH <--> DB[("IndexedDB<br/>progress, saved talk")]
  CDN["Hugging Face<br/>model files, once"] -.-> speechw & brainw & carefulw
```

- **Workers** keep the page responsive. Ending a worker returns its memory at once.
- **The second listener** is loaded for a correction and dropped afterwards.
- **A service worker** adds the headers that multi-threaded WebAssembly needs, which GitHub Pages can't send, and makes the app work offline.

## The agent graph

One [LangGraph](https://github.com/langchain-ai/langgraphjs) state graph runs a session. These are its real nodes. `hear`, `retry` and `drill` wait for the learner.

```mermaid
flowchart TB
  planner --> partner --> hear{{hear}}
  hear --> director
  director -->|next aim| partner
  director -->|heard enough| bye --> gather --> coach --> critic
  critic -->|not good enough| coach
  critic --> listener --> agent
  agent -->|retry_moment| retry{{retry}} --> agent
  agent -->|fix_sentence| drill{{drill}} --> agent
  agent -->|go_again, harder_partner| hear
  director -->|second conversation| scored --> agent
  agent -->|finish| close --> gather
  critic -->|talk is over| examiner --> remember
  classDef model fill:#34132f,color:#fff,stroke:#34132f
  classDef wait fill:#ffc9b0,color:#34132f,stroke:#34132f
  class partner,coach,agent model
  class hear,retry,drill wait
```

Dark nodes are led by the chat model, and peach ones wait. `critic`, `gather`, `scored` and `retry` are rules that can ask it a yes-or-no question. The rest are rules only.

**What is an agent here, and what isn't.** One part chooses its own next step from evidence, sees the result and chooses again: the agent in `src/agents/agent.ts`. The rest are steps with one job.

| Step                               | Decided by                                                                      | File                                 |
| ---------------------------------- | ------------------------------------------------------------------------------- | ------------------------------------ |
| Is anyone in danger?               | Rules, then the chat model for risky words the rules can't place                | `src/entry.ts`                       |
| Did the answer show the skill?     | Rules. The chat model may rescue a miss, never fail a hit                       | `src/agents/skills.ts`, `review.ts`  |
| What should the partner want next? | Rules                                                                           | `src/agents/director.ts`             |
| What does the partner say?         | Chat model, with checks on the output. Prepared lines if it fails               | `src/agents/partner.ts`              |
| What can be said better?           | Chat model, then a critic made of rules and the model, then the second listener | `src/agents/coach.ts`                |
| **Which tool next?**               | **Chat model, limited and backed up by rules**                                  | `src/agents/agent.ts`                |
| What to practise next time?        | Rules over dated records                                                        | `src/agents/planner.ts`, `habits.ts` |

### How the agent chooses

1. Rules list the tools that make sense now. If only one is left, it is taken.
2. The model gets the facts and that list, and answers in a fixed JSON shape.
3. It is asked again with the list turned around, because small models like whatever comes first.
4. The same tool twice counts. Otherwise the rules decide.

The screen always says which of the three it was.

### Why a graph

- **Waiting.** The run stops at `hear`, `retry` and `drill` until the learner has spoken.
- **Rewinding.** If they carry on talking while a reply is being written, the graph goes back to the checkpoint before their answer, and both parts are heard as one.
- **Resuming.** Every checkpoint is saved on the device, so a closed tab loses nothing.
- **Failing softly.** `think()` never throws. If the graphics chip stops, it returns nothing and rules take over in the same session.

## One answer, in time

```mermaid
sequenceDiagram
  autonumber
  participant L as Learner
  participant C as Companion
  participant S as Speech worker
  participant G as Graph
  participant M as Chat model
  L->>C: speaks, then pauses
  C->>S: 0.35 s quiet: write it down, does it sound finished?
  S-->>C: text and a score
  Note over C: 0.65 s quiet, if words and voice both sound finished
  C->>G: the answer, through the entry check
  G->>M: write a reply
  M-->>C: first sentence, while the rest is written
  C->>S: make its voice already
  G-->>C: reply checked and accepted
  Note over C: never before 1.35 s quiet
  C->>L: speaks
```

Until the partner's first word, the learner still has the floor. If they go on, everything after step 4 is thrown away.

While the learner talks, the graphics chip is free. The coach uses that time to read their previous answer.

## What is stored, and where

```mermaid
erDiagram
  MEMORY ||--o{ SKILL_RECORD : "level, times, last"
  MEMORY ||--o{ HABIT : "slips, holds, dates"
  MEMORY ||--o{ TALK_SUMMARY : "scores before and after"
  SAVED_TALK ||--|{ CHECKPOINT : "graph state, text only"
```

| What                                         | Where                      | Until                                             |
| -------------------------------------------- | -------------------------- | ------------------------------------------------- |
| Models, about 2 GB                           | Browser storage            | Deleted in Setup                                  |
| Progress and an unfinished talk, as text     | IndexedDB                  | Deleted in Setup                                  |
| Recordings of answers, about 4 MB per minute | Memory                     | The result page closes                            |
| Models at work                               | Memory and graphics memory | The tab closes, or five minutes in the background |

## Folders

```text
src/
  curriculum.ts     skills, levels, tools, habits, prepared lines
  situations.ts     18 situations, each with a person, two questions and replies
  entry.ts          the one door for speech and typing, with the safety check
  companion.ts      connects the graph to microphone and speaker
  agents/           the graph and its steps, no browser code
  runtime/          models, microphone, turn-taking, voice, storage
  ui/               screens
public/voice/       prepared lines, recorded, named after their exact words
evals/              labelled answers, model tests, simulated learners
tests/              unit tests
e2e/                the production build in a real Chrome
```
