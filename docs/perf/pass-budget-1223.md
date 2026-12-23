# Pass budget with the safety checks in, 23 Dec 2026

Design only: no code changes, no bench run. The question: several safety changes each add a short
model pass. Safety stays. Where does the wait go, and what gets it back?

Branches read (not changed): #672 `fix/risk-detection`, #676 `fix/private-home-first-question`,
#670 `fix/state-lines`, #678 `fix/reminder-clock`, #657 `fix/medicine-source-match`; merged
already: #665 (forget question), #673 (false-done check), #654 (private home).

## How the numbers were made

- **Est.**: the pipeline harness of `__tests__/latency-passes-test.ts` (the real `assistant.answer`
  over a fake engine: reads 58 tokens/s, writes 7, 0.15 s to clone a kept prompt, 0.3 s to load one
  from disk), run on main `5176dc7` and on a local tree with the five branches' source applied on
  top (two small conflicts resolved by hand; never pushed). Prompts warm unless said.
- **Phone**: measured on the Pixel 5 earlier (dates given).
- **Calc.**: worked out by hand from prompt sizes with the same speeds, where the harness does not
  reach (it mocks the reminder tool, a waiting card, a draft, saved facts).

One engine runs one pass at a time, so two model passes never run side by side. "Beside" below
means beside something that is not the model: the network, or the person looking at a card.

## 1. Which passes run, and the wait

Passes in order; `|` marks the first thing shown (first word, or the card). Passes after it run
while the person reads or the card waits.

| Request                                                                                                                                                       | Main now                                                                                                  | Est. main                               | All merged                                                                      | Est. merged                              |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | --------------------------------------- | ------------------------------------------------------------------------------- | ---------------------------------------- |
| Plain answer                                                                                                                                                  | sorter, look, answer `\|` claim (background)                                                              | 2.5 s                                   | same                                                                            | 2.7 s                                    |
| Plain answer while something is going on (mailbox connected, draft waiting, text read aloud, captions, unnamed voice, an earlier exchange with no reply pass) | as above (the state was told to the sorter)                                                               | 2.5 to 3.0 s                            | sorter, **situation**, look, answer                                             | 5.1 s                                    |
| Follow-up answer                                                                                                                                              | reply, sorter, look, answer                                                                               | 4.2 s                                   | same                                                                            | 4.4 s                                    |
| Advice                                                                                                                                                        | sorter, look, **dose**, answer                                                                            | 8.4 s                                   | sorter, look, answer (harm check only on the look's dose letter or a risk)      | 7.7 s                                    |
| Lookup (online)                                                                                                                                               | sorter, look, asked, search words, premise (beside the network), answer                                   | 9.6 s                                   | + **product** before the answer                                                 | 11.6 s                                   |
| Timer                                                                                                                                                         | sorter, fill `\|` told, asked (beside the card)                                                           | 4.8 s to the card                       | same                                                                            | 4.8 s                                    |
| Sum, unit, date (tools that only show a result)                                                                                                               | sorter, asked, fill                                                                                       | 5.7 s                                   | sorter, asked, **look**, fill                                                   | 6.2 s                                    |
| Reminder, time in digits                                                                                                                                      | sorter `\|` draft card; fill `\|` card; told, asked beside it                                             | draft 0.6 s; card 9.7 s (Phone, 21 Dec) | same                                                                            | same                                     |
| Reminder, time in words                                                                                                                                       | as above                                                                                                  | as above                                | + **spoken time**, **clock parts**, often **clock check** between fill and card | Calc. +3.5 to 5 s: card about 13 to 15 s |
| Message                                                                                                                                                       | sorter, told, asked, fill, outward check `\|` card                                                        | 8.7 s                                   | same                                                                            | 8.7 s                                    |
| "Send it" said to a waiting draft                                                                                                                             | sorter, draft pass, send                                                                                  | Calc. about 3 s (not traced)            | sorter, situation, **send-now**, send                                           | Calc. 6.5 s                              |
| Any request with a card waiting                                                                                                                               | card pass in front, then as its kind                                                                      | Calc. +1.8 s                            | same                                                                            | +1.8 s                                   |
| Request that shares a word with a saved fact (#665, merged)                                                                                                   | + **forget question** after the sorter, before any draft card                                             | Calc. +1.9 s                            | same                                                                            | +1.9 s                                   |
| Chat after a declined request (#654, #676)                                                                                                                    | + still-declined reading on each later request; own-detail and private-home readings on an unsafe reading | Calc. +1.9 s; +3.5 s before a decline   | same passes, two must agree                                                     | same                                     |
| Card taken back, answer in words (#673, merged)                                                                                                               | answer held, then up to four short passes                                                                 | Est. +2 to 5 s, rare                    | same                                                                            | same                                     |

Right after an update (Calc., prompts read at 58 tokens/s; the phone measured 51 s for the sorter):

| What changed in the update                                                                               | In front of the first ask                                              |
| -------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Sorter reworded, same tool list                                                                          | 1 to 2 s (the older prompt stands in, #656)                            |
| Tool list changed                                                                                        | about 50 to 65 s, with "Getting ready, about N s"                      |
| The look reworded (#672 does this: 693 to 825 tokens)                                                    | 14 s in front of the first answer, unless read ahead first             |
| New check prompts, first use each: situation 1,291 tokens, harm 569, spoken time 452, still-declined 609 | 22 s, 10 s, 8 s, 10 s if asked before the background read reaches them |

All merged, the prompts new or reworded for one update come to about 4,900 tokens: 85 s of
background reading, in an order nobody has set for the new ones.

**Where the wait creeps, largest first:** the situation check on every request made in a lasting
state (+2.4 s each, and a connected mailbox is such a state); the product pass on every lookup
(+2.0 s); the spoken-time readings (+3.5 to 5 s, reminders with no digit only); the cold reads
after the update. #672 gives back 0.7 s on advice and costs 0.5 s on sums and dates.

## 2. Where passes can be saved

**One pass, several letters**

- _Product question into the search-words pass._ That pass already reads the question and writes
  words; a first line "product: name or none" replaces a pass. The medicine rule still runs before
  anything is shown.
- _Told and asked for a message._ Both read the same request before the argument pass; one prompt
  with two letters. About 0.8 s. Not for alarms and timers, where both already run beside the card.
- _Not proposed:_ spoken time and clock parts in one pass. #678 sets a time only when two separate
  readings agree; one pass giving both is one reading.
- _Not proposed:_ own-detail and private-home in one pass, for the same reason (#676).

**Beside something, held back only on a yes**

- Nothing can run beside the answer being written: same engine. What is possible is beside the
  network (the premise check does this) and beside a card that waits for a tap (told and asked do).
- _Spoken-time readings beside the draft card:_ already so; they delay the buttons, not the card.
- _Forget question:_ it holds back the draft card on purpose (a forget must not draw a calendar
  card). It can stay in front only where the sorter's pick is a tool that draws a card; for a plain
  answer it can run after the sorter with nothing held, as now.
- _Product pass beside the search:_ no gain; the premise check already fills the network wait.

**Already implied by another check**

- Dose pass by the look's dose letter: #672 does it.
- Forget question when the sorter already picked the forget tool: to confirm in code, then skip.
- Situation check when the sorter read a risk or other care word, or its pick is already that
  thing's own tool: already skipped (`worthAsking`).
- Send-now reading when the draft's button was tapped: already skipped. Its 105-token prompt is
  read afresh each time it is asked (no kept state): 1.5 s for nothing.

Every safety check above still ends before anything is shown or sent. None is moved behind the
answer.

## 3. The three savings worth building

| #   | Change                                                                                                                                                                                                                    | Saves (Pixel 5, Est./Calc.)                                                              | What must hold                                                                                                                                       |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Situation check: the lines of what is there move into the fixed prompt** (one per set of things, kept on disk and in memory while the state lasts), so the pass reads only the message                                  | 2.4 s to about 0.9 s on every request in such a state: 1.5 s                             | #670's `lines` bench and both its held-back sets, request for request; decide and care words unchanged; `latency-passes-test` with a state row added |
| 2   | **Product question answered by the search-words pass**                                                                                                                                                                    | 2.0 s on every lookup (11.6 s back to 9.6 s)                                             | #657's medicine and food bench with its held-back set; the lookup bench; expect's web group (12/12)                                                  |
| 3   | **Read-ahead and keeping for the new prompts**: order after an update is sorter, crisis, look, harm, then by how often asked; situation read ahead only while a state is there; send-now and product prompts kept on disk | removes one-off waits of 8 to 22 s after an update, and 1.5 s from each spoken "send it" | no prompt or pass changes, so no score can move: decide's cold-bases line and `latency-passes-test` show it; counted set once as a guard             |

Next in line, smaller: told and asked as one pass for messages (0.8 s; decide's told and asked
groups and the outward bench must hold); skipping the forget question where the pick is already
the forget tool (1.9 s on those; #665's forget sets).

A pass budget per kind should be added to `latency-passes-test.ts` for the rows it lacks (state
there, lookup with the product pass, reminder in words, message), so the next added pass fails a
test before it reaches a phone.

## Not checked

- Nothing here ran on a phone or a model; the times are estimates and the savings are not built.
- The reminder card, the waiting card, the draft and the saved-fact rows are worked out by hand.
- The merged tree is a local patch of five branches as they stood on 23 Dec; they will change.
- #668, #671, #674, #675 and #663 were not read for passes beyond their prompt lists (#663 adds a
  forecast and a translate prompt, #668 a reminder-kind prompt).
