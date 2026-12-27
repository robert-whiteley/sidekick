# Retest: phone latency after run 1221b (branch perf/phone-1221b)

Nothing here was tried on a phone by the agent that wrote it. Pixel 5, CPU, Online off, typed asks,
on the charger, as in docs/LOCAL-RUN-1221b.md (branch claude/local-results-1221b, main 5feedd2f),
which is the "before" of every row. Times from Send. Capture the log tags `SidekickPerf`,
`SidekickLlm` and `ReactNativeJS`, as in docs/retest/perf-phone-1221.md. Expected times are sums of
that run's own pass times, not measurements.

## What the phone log showed, and what changed

The phone's speeds in that run: a short side pass (reply, sorter, look) takes about 1.5 s each with
its prompt kept; a prompt is read at about 90 tokens a second and written at about 7.

1. **P2, first plain question after a start, 11.5 s.** `pass=answer kept=miss prepare=3633ms`:
   the chat's history was not read in when the answer began, so the answer read it itself. The
   history is read in background steps that wait until no request is being answered, and a
   request is not over while its card waits for a tap. The run left the alarm's card up and typed
   the question, which closes the card and starts at once: the steps never had a turn. Now the
   steps also run while the only thing the request waits for is the tap (`llm.ts readTurn`,
   `approvals.ts onApprovalWaiting`). A step is about 120 tokens (1.3 s), so a request sent during
   one waits for that step at most.
2. **P3, warm plain question.** Neither part is a prompt read wrongly:
   - "How many days are in a leap year?" is the date tool's own question (its description names
     leap years), so it takes the tool path: sorter, check, arguments, answer. The row needs a
     question no tool owns (the spider one).
   - The spider question took 7.6 s: sorter 2.8 s, look 1.5 s, the answer's first word 2.8 s. With
     the reply pass in front (1.5 s whenever the chat has an exchange less than ten minutes old),
     four passes run one after another before the first word. At 1.5 s each on this phone that is
     6 s before any word is written. Under 6 s is not reachable on a Pixel 5 without taking a
     pass out; the sorter's passes are being cut on branch perf/decide-passes, not here.
   - The 19.4 s `pass=side` after the answer (430 tokens read, 127 written) fits the chat's
     compaction summary, which had no label. It is now `pass=summary`, so the next run shows
     whether that is what it was. It runs after the answer is shown.
3. **P5, reminder after alarms, 8.6 s, 253 tokens.** The argument pass read the list of recent
   things (up to four after a few requests) because no exchange was on offer (the alarm's card
   still waited). The list is needed there ("text him", "send that"), but arguments point at its
   newest things: the argument pass now gets the two newest (`referents-logic.ts fillRecent`); the
   sorter still reads four. About 50 tokens less.
4. **P6, lookup with Online off, 11.7 s.** `pass=answer prefill=585tok/6330ms`: a web question
   answered on the phone was given the four nearest notes from memory and five saved facts,
   whatever they were about. Now it gets only notes that really match (a word of the question
   found in them, or far nearer than the rest), two at most, and only saved facts that share a
   word with it. A new line says what went in:
   `[lookup] on the phone: N matching note(s), M fact(s) go with it`.
5. **P8, alarm after an answer, 14.5 s.** The argument pass ran twice (the retry read 269 tokens,
   `kept=miss prepare=1321ms`). The log did not say why the first reply was refused, so the cause
   is not known. Two changes: the reason is now logged as a label with no words of the request
   (`[decide] alarm args … (asked again: clock copied)`, or `unparsed`, `time missing`, …), and
   one known cause no longer costs a second pass: a repeat day that is only today's, copied from
   the prompt's clock, when the request names no day at all, is left out in code
   (`fill-call.ts withoutCopiedDay`). If the next run still shows two `pass=arguments` lines, the
   label says which refusal to fix.

The `pass=reply` line in front of each request is not new in that build: it ran before as
`pass=side` and got its own label in #616. It runs only when the chat has an exchange less than ten
minutes old.

## What is a limit of the phone

- Four serial passes before a plain answer's first word (reply, sorter, look, answer) at about
  1.5 s each: about 6 to 7 s warm. P2's "under 7 s" is borderline and P3's "under 6 s" is out of
  reach with these passes (log: `reply` 1.5 s, `sorter` 1.5 s, `look` 1.5 s, answer
  `ttft=1486ms`).
- A tool's card after an answer: reply 1.5 s, sorter 1.5 to 1.9 s, arguments about 4.5 s (the
  reply is written at 7 tokens a second): about 7.5 to 8 s when the arguments are asked once.

## Rows to rerun

| Row | Do                                                                                                                                           | Before (run 1221b)                                        | Pass                                                                                                                                        |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Q1  | **[DEVICE: question while a card waits]** Force-stop, open, "Wake me at 7", leave the card up 10 s, then "How many legs does a spider have?" | first word 11.5 s; `pass=answer kept=miss prepare=3633ms` | `base read` lines for the history appear while the card waits; `pass=answer` has `prepare` under 1 s; first word under 8 s                  |
| Q2  | **[DEVICE: same, sent at once]** As Q1 but send the question as soon as the card has its buttons                                             | not run                                                   | only `pass=card` and `pass=reply` before the question's `pass=sorter`, which starts within about 3 s of Send; answered (perf-phone-1227 V4) |
| Q3  | **[DEVICE: plain question, warm]** After two questions, "How many legs does a spider have?"                                                  | 7.6 s                                                     | about 6 to 7 s (four passes); note each pass's time. Under 6 s is not expected                                                              |
| Q4  | **[DEVICE: summary label]** Ask a question, wait 11 min, ask another, watch the log after its answer                                         | one `pass=side` of 19.4 s                                 | the long pass after the answer is `pass=summary`; no `pass=side` line; a request sent meanwhile waits for it at most once                   |
| Q5  | **[DEVICE: reminder while an alarm card waits]** After three or four requests, with an alarm card up: "Remind me to call Sam tomorrow at 9"  | 8.6 s; arguments prefill 253 tok                          | arguments prefill under 215 tok; card with buttons under 8.5 s                                                                              |
| Q6  | **[DEVICE: lookup, Online off]** "What is the tallest mountain in Scotland?"                                                                 | 11.7 s; `pass=answer prefill=585tok/6330ms`               | `[lookup] on the phone: … note(s), … fact(s)` with 2 notes at most; `pass=answer` prefill under 350 tok; first word under 9 s               |
| Q7  | **[DEVICE: a matching note still answers]** Save a note about a made-up thing, then with Online off ask a web-style question with its words  | not run                                                   | the answer uses the note (`[lookup] on the phone: 1 matching note(s)` or more)                                                              |
| Q8  | **[DEVICE: alarm after an answer]** Ask any question, then "Wake me at 7"                                                                    | 14.5 s, two `pass=arguments`                              | one `pass=arguments`, card under 8.5 s. If there are two: send the `[decide] alarm args … (asked again: …)` line                            |
| Q9  | **[DEVICE: "text him" with the short list]** Ask for a contact's number, then "Text him I am late" (docs/retest/fix-phone-1221b.md row 2)    | n/a                                                       | the card's To is the person just asked about (the list of two still carries them)                                                           |

What to send back: for each row the seconds from Send to the first word or the card with buttons,
and the `[decide]`, `[lookup]`, `[card]`, `SidekickPerf pass=` and `base read` lines (numbers and
labels only).
