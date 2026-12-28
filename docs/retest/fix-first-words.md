# Retest: first words and the wait before an answer (27 December, second round)

Nothing here was tried on a phone by the agent that wrote it. "Before" is
docs/retest/phone-results-1227.md, "4. Voice rows Q1-Q9" (branch phone/results-1227). About 8 minutes with
sound. Same set-up, voice and levels as there. Capture `SidekickMic SidekickPerf SidekickLlm ReactNativeJS`.

## Where 13 s went (Q1, first question)

| Step                                 | Before         | Expected now  | Why                                                                                                                                               |
| ------------------------------------ | -------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| crisis, sorter, look                 | 4.7 s          | the same      | left as they are                                                                                                                                  |
| `asked`                              | 1.45 s         | 0             | not the pick check: the reading "is this in the camera's pictures?", asked of every question once a picture is kept. Now behind the answer        |
| answer to its first token            | 3.0 s          | 1.5 to 3 s    | not changed                                                                                                                                       |
| between the passes (13.3 less 9.1 s) | about 4 s      | about 1 s     | worked out, not logged: up to 16 waiting notes got their vector first (0.34 s each; after a restore thousands wait). Now none for such a question |
| first token to the voice             | in the 4 s     | 1 to 2 s      | the first clause                                                                                                                                  |
| **together**                         | **13 to 15 s** | **8 to 10 s** |                                                                                                                                                   |

## Rows

| Row | Do                                                                                                                       | Before                            | Pass                                                                                                                        |
| --- | ------------------------------------------------------------------------------------------------------------------------ | --------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| W1  | **[DEVICE: Pixel 5, sound]** Voice chat: five plain questions that begin with a short word, each after the last was read | 13.3 to 14.9 s; one lost at 96 ms | first words kept in all five; no `pass=asked` before `pass=answer`; `line heard to first word` 10 s or less; note each time |
| W2  | **[DEVICE: Pixel 5, sound]** "Remind me …" with a time of your own, twice                                                | "Remind me" lost once             | a card with its buttons both times; Cancel                                                                                  |
| W3  | **[DEVICE: Pixel 5, sound]** A question 1 s after an answer has been read out                                            | not run on its own                | whole; nothing of the answer's last words in it                                                                             |
| W4  | **[DEVICE: Pixel 5, sound]** Voice chat off, Listen on: the wake word, 1 s of silence, a question; three times           | two of three                      | three of three. If not, keep every `SidekickMic` line of that try                                                           |
| W5  | **[DEVICE: Pixel 5, sound]** A few knocks and a chair moved, 20 s, voice chat on                                         | not run                           | nothing is asked. A `… ms well over the room` line may show                                                                 |
| W6  | **[DEVICE: Pixel 5]** With pictures kept, a question about something the camera saw, in words that name no camera        | sent to the pictures              | sent to the pictures, or answered and then put right with the line that there are pictures                                  |
