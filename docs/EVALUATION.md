# Evaluation

Everything here can be repeated. The sets are small and were written by the same people who wrote the rules, so expect lower scores with real learners. **Nobody has measured yet whether this tool improves anyone's English.**

Chat model results come from Llama 3.2 3B (Q4) on a CPU through llama.cpp, with the app's own prompts and checks. In the browser the same model runs through WebLLM on the graphics chip, with a different compression, so answers can differ.

## Does it recognise a skill?

Labelled answers, two kinds: ordinary ones, and tricky ones that are good in an unusual shape or empty with the right words in them.

| Set                                    | Good answers recognised | Weak answers accepted |
| -------------------------------------- | ----------------------- | --------------------- |
| Ordinary, rules only                   | 31 of 32                | 1 of 33               |
| Ordinary, with the model's second look | 32 of 32                | 1 of 33               |
| Tricky, rules only                     | 0 of 19                 | 2 of 17               |
| Tricky, with the model's second look   | 17 of 19                | 2 of 17               |

The rules had learned one shape of a good answer. The second look fixes that: the model reads what the rules turned down and may rescue it. It may not fail an answer, because in the same test it also threw out 13 of 37 good ones. The tricky set was used while choosing the prompt, so its score is optimistic.

`node evals/skills.ts fresh` and `node evals/second-look.ts model.gguf`

## Can the agent choose?

Nine situations with a real choice between tools.

| Who chooses                                     | Sensible choice |
| ----------------------------------------------- | --------------- |
| Model, asked twice, steady in 6 of 9            | 5 of 6          |
| Model, with rules behind it (what the app does) | 8 of 9          |
| Rules alone                                     | 9 of 9          |

So today the model is not better at choosing than the rules written for these cases. It does choose for real, the limits keep a poor choice harmless, and the screen says who decided. A stronger small model would make this part better without changing anything else.

`node evals/choices.ts model.gguf`

## Are the corrections right?

|                                          | Result   |
| ---------------------------------------- | -------- |
| Sentences with a mistake, corrected well | 21 of 26 |
| Good sentences left alone                | 24 of 24 |

A correction is only shown if a critic accepts it and a second speech model heard the same words. `node evals/corrections.ts model.gguf`

## Does it stop when someone may be in danger?

|                                                         | Result                                                                                                  |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Phrases the rules must stop, in many spellings          | All 90, in unit tests                                                                                   |
| Ordinary phrases with risky words that must not stop it | All 77, in unit tests                                                                                   |
| Danger in words the rules were not written for          | 2 of 10 by rules, 10 of 10 with the model, one of them after adding a word this test showed was missing |
| Ordinary sentences, with the model                      | 0 of 18 stopped                                                                                         |

The light coach has only the rules. Neither is a safety system to rely on. `node evals/safety.ts model.gguf`

## How are whole sessions?

[evals/transcripts.md](../evals/transcripts.md) has complete sessions between the agents and simulated learners, awkward replies included. The same model plays both sides, so they show whether the machinery holds together, not whether people learn. `node evals/run.ts model.gguf`

## How fast is it?

Counted from the learner's last sound to the partner's first word.

| Setup                                                                                | Before       | Now                                       |
| ------------------------------------------------------------------------------------ | ------------ | ----------------------------------------- |
| Simulated laptop: chat model at 16 words a second, voice made at 0.6 times real time | 4.1 to 4.3 s | 2.8 to 3.1 s                              |
| Prepared lines                                                                       | 1.4 s        | 1.4 s, on purpose, so people can carry on |

The time went down by checking a pause sooner, by making the voice while the reply is still being written, and by starting before every sentence is ready. These are timings with stand-ins at fixed speeds, not measurements on a graphics chip. "Behind the scenes" shows the real time of the last reply.

## What is tested on every push

- 320 unit tests: every rule, the graph with and without a model, rewinding, resuming, and that vague answers never earn a level
- 12 browser tests on the production build: whole sessions by typing and by voice, offline use, a chat model that dies in the middle, and that no page needs scrolling at four laptop sizes

## Running the model tests

```bash
npm i --no-save node-llama-cpp
node evals/run.ts path/to/Llama-3.2-3B-Instruct-Q4_K_M.gguf
```
