<h1 align="center">speak-to</h1>

<p align="center">
  <strong>Practise speaking English in real conversations, privately, in your browser.</strong>
</p>

<p align="center">
  <a href="../../actions/workflows/deploy.yml"><img alt="Checks and deploy" src="../../actions/workflows/deploy.yml/badge.svg"></a>
  <a href="LICENSE"><img alt="Licence: AGPL-3.0" src="https://img.shields.io/badge/licence-AGPL--3.0-34132f"></a>
  <img alt="Runs on the device" src="https://img.shields.io/badge/runs-on%20your%20device-176b43">
</p>

<p align="center">
  <a href="https://YOUR-GITHUB-NAME.github.io/speak-to/"><strong>Open the app</strong></a> &nbsp;|&nbsp;
  <a href="docs/ARCHITECTURE.md">Architecture</a> &nbsp;|&nbsp;
  <a href="docs/LEARNING_DESIGN.md">Learning design</a> &nbsp;|&nbsp;
  <a href="docs/EVALUATION.md">Evaluation</a>
</p>

<!-- Video: put the YouTube address in the next line, then remove these two comment marks.
<p align="center"><a href="https://youtu.be/VIDEO-ID"><img alt="Watch the demo" src="https://img.youtube.com/vi/VIDEO-ID/maxresdefault.jpg" width="820"></a></p>
-->

![A conversation in speak-to: the partner asks on the left, the learner answers on the right](docs/media/talk.png)

Many people understand English well and still freeze when they have to speak it. speak-to gives them someone to talk to: a partner who reacts to what they really say, wants to know "nice how?", and never gets tired. Afterwards an AI agent picks what to work on, and they go again.

There is no server and no account. The models run on the learner's own computer.

## What it does

- **Six speaking skills:** be specific, say why, tell what happened, get to the point, keep it going, disagree kindly.
- **18 situations,** each with one person who has a reason to ask. The learner's own subject works too.
- **Three levels.** Help fades and the partner gets harder to convince. Start at any level.
- **Practice that fits.** After the talk, the agent chooses: redo one moment, fix one sentence, go again, or face a harder partner.
- **Honest scores.** Only answers given without help move a level.

| Choose a skill and a situation    | See what changed                      |
| --------------------------------- | ------------------------------------- |
| ![Home page](docs/media/home.png) | ![Result page](docs/media/result.png) |

## How it works

```mermaid
flowchart LR
  subgraph talk["While you talk"]
    direction LR
    L["Listen<br/>Moonshine, Smart Turn"] --> C["Check<br/>rules"] --> A["Aim<br/>rules"] --> R["Reply<br/>Llama 3.2"] --> S["Speak<br/>Kokoro"] --> L
  end
  talk --> E["Read everything<br/>Llama and rules"] --> AG{"Agent<br/>chooses a tool"}
  AG --> T1["Redo one moment"] --> AG
  AG --> T2["Fix one sentence"] --> AG
  AG --> T3["Go again, or<br/>harder partner"] --> AG
  AG --> F["Finish"] --> M[("Memory")]
  M -. next talk .-> talk
  classDef model fill:#34132f,color:#fff,stroke:#34132f
  class R,E,AG model
```

**There is one agent.** It gets the evidence from the talk, chooses a tool, sees the result and chooses again. Everything around it is a step with one job, and most of those are plain rules. Rules also limit the agent and take over when its answer isn't steady. The app shows who made each choice.

The steps run as a [LangGraph](https://github.com/langchain-ai/langgraphjs) state graph inside the browser. That makes it possible to wait for a person, to rewind when they carry on talking, and to pick up a talk after the tab was closed. More in [Architecture](docs/ARCHITECTURE.md).

| Built with                                                                                                                               | For                                            |
| ---------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| [Llama 3.2 3B](https://huggingface.co/meta-llama/Llama-3.2-3B-Instruct), through [WebLLM](https://github.com/mlc-ai/web-llm) on WebGPU   | Replies, corrections, choosing tools           |
| [Moonshine](https://huggingface.co/onnx-community/moonshine-base-ONNX), [Whisper](https://huggingface.co/onnx-community/whisper-base.en) | Hearing, and hearing twice before a correction |
| [Silero VAD](https://github.com/snakers4/silero-vad), [Smart Turn](https://huggingface.co/pipecat-ai/smart-turn-v3)                      | Noticing speech, and when someone has finished |
| [Kokoro 82M](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX)                                                                 | The voices                                     |
| LangGraph.js, React, TypeScript, Vite                                                                                                    | The graph and the app                          |

## What was measured

| Question                                    | Result                                                                                          |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Are good answers recognised?                | 32 of 32 ordinary ones, 17 of 19 in unusual shapes                                              |
| Do weak answers get through?                | 1 of 33 ordinary ones, 2 of 17 made to trick it                                                 |
| Does the agent choose well?                 | 8 of 9 with rules behind it. The rules alone got 9 of 9, so the model is not better at this yet |
| Are corrections right?                      | 21 of 26 mistakes fixed, 0 of 24 good sentences changed                                         |
| Can someone reach a level by staying vague? | No, for all six skills. This is tested on every push                                            |

These are small sets, written by the same people who wrote the rules, and tested with simulated learners. **No learning effect has been measured yet.** Method, failures and full transcripts are in [Evaluation](docs/EVALUATION.md).

## What it needs

|                | Light coach                    | Full coach                                      |
| -------------- | ------------------------------ | ----------------------------------------------- |
| Download, once | About 70 MB                    | About 2 GB                                      |
| Computer       | Almost any recent one          | Graphics chip with 4 GB or more, 8 GB of memory |
| Browser        | Any recent one                 | Chrome or Edge                                  |
| Conversation   | Prepared questions and replies | Replies to what is really said                  |

Setup shows how much disk space and memory it is using, and can delete everything.

## Privacy and safety

- **Voice and words never leave the device.** Recordings stay in memory and are gone when the result page closes. Progress is saved in the browser, as text.
- GitHub sees the address that opens the page. Hugging Face sees the address that downloads the models. A content security policy blocks other connections.
- If someone talks about hurting themselves or another person, everything stops and a fixed page shows where to get help. **This can miss things.** It is a language tool, not support in a crisis.
- Intended for adults (18+). All conversation partners are AI.

## Limits

- It mishears, more often with strong accents or noise. "That's not what I said" drops a correction.
- It doesn't judge pronunciation, and it doesn't check whether something is true.
- The chat model is small. Some replies miss the point, and some good answers aren't recognised.
- The screen can freeze for a few seconds while the big model loads.
- Firefox lost the graphics chip in the middle of a talk during testing, so it gets the light coach.

## Run it

Needs Node 22 or newer.

```bash
npm ci
npm run dev
```

| Command                    | Does                                                                              |
| -------------------------- | --------------------------------------------------------------------------------- |
| `npm run check`            | Format, unit tests, types, build and browser tests. Needs Chrome                  |
| `npm run evals model.gguf` | Whole sessions with a real model on the CPU, see [Evaluation](docs/EVALUATION.md) |
| `npm run record-voice`     | Records prepared lines again after changing them. Needs ffmpeg                    |

**Deploy your own:** push to `main`, then set **Settings > Pages > Source** to **GitHub Actions**. Each push is published after the checks pass.

## Licence

[AGPL-3.0](LICENSE). Anyone who runs a changed version as a service must share its source too. Models and libraries keep their own licences, listed in [NOTICE](NOTICE.md). Built with Llama.

Built by Vijay P
