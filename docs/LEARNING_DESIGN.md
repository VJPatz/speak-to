# Learning design

**Who it is for.** Adults who understand English but struggle to say what they mean when someone is listening.

**What it practises.** Not grammar, not pronunciation, and not chatting. Six things good speakers do:

| Skill              | The move                                                            | What counts as showing it                           |
| ------------------ | ------------------------------------------------------------------- | --------------------------------------------------- |
| Be specific        | Swap "nice" or "things" for something people can see, count or name | A number, a name, an object or an action            |
| Say why            | Opinion, then "because", then something real                        | A reason that isn't the opinion again               |
| Tell what happened | When and where, what went wrong, how it ended                       | A time, events in the past, a turn                  |
| Get to the point   | Point first. One reason. Stop                                       | The point in the first sentence, and a short answer |
| Keep it going      | Answer, add one thing, then ask                                     | Something of their own and a question back          |
| Disagree kindly    | Take their point, say "but", then give your reason                  | The other view, the turn and a reason               |

## A session

| Step                          | What happens                                                          | Why                                                 |
| ----------------------------- | --------------------------------------------------------------------- | --------------------------------------------------- |
| 1. See the move               | One question, answered weakly and strongly                            | A clear goal is easier to see than to explain       |
| 2. Talk                       | A person with a reason to ask reacts to what is really said           | People improve when a listener needs more from them |
| 3. Work on one or two moments | The learner sees what was missing and tries again, before any example | Feedback on one thing, used at once                 |
| 4. Go again                   | The same person, one step further, without help                       | Repeating a task is where fluency grows             |
| 5. See the evidence           | "0 of 3 at first, 2 of 3 on your own"                                 | Only what someone does without help moves a level   |

Nobody is corrected in the middle of a conversation. Language comes afterwards, one habit at a time.

## Where the questions come from

There are 18 situations, three for each skill, written by hand in [`src/situations.ts`](../src/situations.ts). Each has:

- a **person** with a life and a view, so replies have something behind them
- a **reason to ask**, which the learner reads before starting
- an **opening question that needs the skill**. "Which would you choose?" can't be answered well without a reason
- a **second question** for the same person, one step further
- replies that fit this situation, for computers without the chat model

In the conversation, the Director looks at the last answer and picks an aim. Vague word? Ask about exactly that word. No reason? Ask why. Lost in the background? Ask for the main thing. The learner's own subject works the same way, with a friend who wants to understand.

## Three levels

The skill stays the same. Help fades and the partner gets harder.

| Level          | Help                                     | Partner                         |
| -------------- | ---------------------------------------- | ------------------------------- |
| With help      | Sentence starters stay on screen         | Patient                         |
| On your own    | Only when asked for                      | Has opinions                    |
| Under pressure | Only when asked for, and shorter answers | Doubts the first answer already |

Anyone can start at any level. Passing one counts the ones below it. A level needs a share of good answers in the second conversation. Answers the partner had to pull out don't count.

## Examples

An example comes only after two tries. With the chat model it is the learner's own answer, rebuilt with the move, and it must pass the same check their answers have to pass. Without the model it is the fixed example for that skill, shown with its own question.

## Memory

A habit such as "since five years" is kept until two clean talks on different days. The next talk listens for one old habit, not all of them.

## What is not known

These choices follow common ideas in language teaching: task repetition, pushed output, one focus at a time, fading support. **No learning effect has been measured for this tool.** The next honest step is a small study: the same people, the same kind of question, before and after two weeks.
