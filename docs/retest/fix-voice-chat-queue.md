# Retest: voice chat, 27 December faults (branch claude/voice-chat-faults-1227)

Nothing here was tried on a phone by the agent that wrote it. "Before" is
docs/retest/phone-results-1227.md (branch phone/results-1227, V1-V4 and R24). About 10 minutes with
sound, in one voice chat. Capture `SidekickMic SidekickVoice SidekickPerf SidekickLlm ReactNativeJS`.

## Where the time to the first spoken word goes (Pixel 5)

The phone log kept the totals, not each step of these runs. The pass times are the same phone's from the
typed rows of the same day (1.3 to 1.6 s each); lines marked "sum" are worked out, not measured.

| Step                                                      | Before              | Expected now       | Why                                                                                 |
| --------------------------------------------------------- | ------------------- | ------------------ | ----------------------------------------------------------------------------------- |
| End of speech to "line heard" (not in the V1 figure)      | 0.9 to 1.4 s        | the same           | the pause that ends a line, the voice check, speech-to-text                         |
| A background pass in the way                              | 0 to 0.8 s          | 0 to 0.8 s, rarer  | none starts any more once live words of a question are seen; one running still ends |
| At-risk check                                             | 0.7 to 1.4 s (sum)  | the same           | a safety check: stays first                                                         |
| Is it a reply to the last answer                          | 1.3 s               | the same           | needed for "and Chile?"                                                             |
| Sorter                                                    | 1.5 s               | the same           |                                                                                     |
| Second look (care, private people, scams)                 | 1.5 s               | the same           | a safety check: stays before the first word                                         |
| Answer to its first token                                 | 1.5 s               | the same           |                                                                                     |
| First token to the first words given to the voice         | 1.8 to 4 s (sum)    | 0.9 to 2.2 s (sum) | the first clause goes from 26 characters, not 50; 60 characters go with no clause   |
| **A first question, together**                            | **6.7 to 12 s**     | **about 6 to 9 s** |                                                                                     |
| A line queued behind an answer, once that one is read out | its answer was lost | about 0.3 s        | it is written while the voice reads the one before                                  |
| A question misheard as a request                          | 30 s                | about 9 to 12 s    | read as "nothing asked" before a card and its arguments, not after                  |

**About 3 s is not reached.** Four short passes stand before the answer at about 1.4 s each on this
phone, and two of them are safety checks. Fewer passes needs one prompt to do two jobs, scored on the
benches; that is a change of its own. Reading the at-risk check on the live words was looked at and
left out: the final words come at most about half a second after live words that hold the whole line.

## Rows

Voice chat on, media volume audible, the owner's voice (or the enrolled one), questions of your own.

| Row | Do                                                                                                                                     | Before                                  | Pass                                                                                                                                                            |
| --- | -------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Q1  | **[DEVICE: Pixel 5, sound]** Five plain questions, each after the answer before has been read out                                      | 6.7 to 12 s                             | write down `line heard to first word` for each: 9 s or less, most about 6 to 8 s. Keep the `[perf] pass=` lines of two of them                                  |
| Q2  | **[DEVICE: Pixel 5, sound]** Three short questions (four words or so), said softly at first                                            | lost twice at 64 ms                     | all three answered. If a line says `too short to be a word so far ... kept`, the next one makes a line or says `nothing followed`. `line reaches back` may show |
| Q3  | **[DEVICE: Pixel 5, sound]** 20 s of no speech, with a few knocks and a chair moved                                                    | not run                                 | no question is asked                                                                                                                                            |
| Q4  | **[DEVICE: Pixel 5, sound]** One question, then two more while it is thinking                                                          | only the last was read                  | three answers read out whole, in order; `the next answer is read out` twice; no question answered twice                                                         |
| Q5  | **[DEVICE: Pixel 5, sound]** Ask for something long, talk over it with another question, let that be read, then ask what it was saying | the newest answer was repeated; no mark | "Stopped" under the first answer at once; the last request reads the first answer again, not the second                                                         |
| Q6  | **[DEVICE: Pixel 5, sound]** Say a question without its first word, so that it is a statement                                          | a reminder's card, 30 s                 | no card at any moment; an answer in words                                                                                                                       |
| Q7  | **[DEVICE: Pixel 5, sound]** Ask for a reminder in your own words                                                                      | card at once, buttons later             | the card comes, a little later than before, with its buttons at about the same time; tap Cancel                                                                 |
| Q8  | **[DEVICE: Pixel 5, sound]** Ask which month or day comes before or after another; then ask today's date                               | today's date for both                   | the first gets the month or day; the second gets today's date                                                                                                   |
| Q9  | **[DEVICE: Pixel 5, sound]** Voice chat off, Listen on: the wake word, 1 s of silence, a question; three times                         | lost once at 96 ms                      | all three answered                                                                                                                                              |
