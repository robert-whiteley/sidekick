# Phone results, 5 Dec 2026: vc23 (1.0.5), Stop, cards by voice, 60 min Listen

Measured on the owner's Pixel 5 over adb. vc23 (1.0.5) was installed by Play on 5 Dec, and has the same app code as vc22.
Voices came from the laptop's Windows TTS ("Zira" as the owner, "David" as a bystander) and a FLEURS English clip (CC BY 4.0).
These are measurements only. No chats, contacts or other personal content are recorded here.

Setup: Sidekick's "Quiet at night" was set to Off, as the owner asked.
The phone's only Do Not Disturb schedule is Bedtime mode (Digital Wellbeing). It is still enabled, because the test scripts may only touch Sidekick's own screens. The owner needs to turn it off by hand: Settings → Digital Wellbeing → Bedtime mode.

## Fails

- A spoken or typed "Cancel" on a delete card deletes the to-do.
  - Spoken: "Hey Sidekick, delete my to-do to water the test plants." The card's question was said, then "Cancel." was heard as "Cancel." That gave `[decide] do:card (card) in 8177 ms`, `card args card do=yes`, and the reply "Deleted 1 reminder…".
  - Typed "Cancel." and "Cancel": both gave `do=yes` and deleted the to-do. Typed "No." gave `do=no`.
  - Likely cause: for a to-do, "cancel" can also mean "cancel the reminder". `CARD_SYSTEM` (src/engine/decide-logic.ts) has no worked example where the card's own Cancel word means B.
- Owner "Stop." alone doesn't stop an answer (#197 step 1). It now reaches the check in 2 of 3 tries, but scores below the floor:
  - `barge-in voice check: similarity 0.14, without Sidekick's voice 0.10 (256 ms, its voice from just before; owner from 0.3)`
  - `similarity 0.01, without Sidekick's voice -0.02 (384 ms, its voice from just before)`
  - In the first try no check was logged, and the answer played to the end.
  - A bystander "Stop." scored -0.07 to 0.14, so a lone short "Stop." doesn't separate owner from bystander at 256–480 ms.
- "Stop, please stop." with background talk (#197 step 2) didn't stop the answer:
  - The checks scored 0.13 / 0.12, 0.09 / 0.08, and 0.03 / -0.00 (plain / without Sidekick's voice).
  - The two scores now differ (the step 2 fix), but only by 0.01–0.03.
- Card with spoken answers off (#197 step 5):
  - `[ask] asked aloud, not answered aloud: spoken answers are off` and native `reply window open: a card waits for a yes or no` were both logged.
  - "Yes." 1.5 s later, and "Yes, please." 2.5 s later, left no log line at all: no `question ready`, no `line dropped`, no overheard-clip score. The card stayed. 0 of 2.
  - In the same run `W AudioRecord: restoreRecord_l: dead IAudioRecord, creating a new one` was logged at `question ready`. `MicLoop.startConversation` may restart the mic, so the reply is lost.
- The first spoken "Cancel." on a card (spoken answers on) was overheard, not taken as the reply: no `question ready`, only `[voice] clip sims 1*=0.71`. The second try reached the card pass (see the first fail).
- The `[bg]` budget still overshoots (#198): 9 lines over 90 s in 60 min, max `104 of 90 s`.
  - Example: at 13:41:24 a names pass started at about 73 s used, expecting ~11 s. It took 17.7 s, ending at `91 of 90 s`. A followups pass then started anyway and ended at `101 of 90 s`.
  - So queued passes run back to back after one check. Names passes vary between 4.6 and 17.8 s, while the estimate stays near 11 s.
- A wake ask said during the startup prefill (`prefill done … in 35285 ms`, 35 s after launch) was not heard: no `wake word heard`. The same ask 50 s later worked.

## OK

- Owner "Stop, stop." over a long answer: `barge-in voice check: similarity 0.40, without Sidekick's voice 0.37 (1504 ms, its voice from just before)`, then `barge-in (owner's voice)`, and the answer stopped.
- Bystander "Stop." (David): not stopped (scores -0.07 to 0.14).
- Delete card by voice, spoken answers on (#197 step 4): `[ask] a card waits for a yes or no: its question said, then the reply window opens`, and the question was spoken.
  - Owner "Yes.": `question ready 276 ms after the speech ended`, `[decide] do:card (card) in 7692 ms`, `do=yes`, and deleted.
- "Ja, loesch es" typed on a waiting delete card (#190): `do:card (card) in 7680 ms`, `do=yes`. (`adb input text` can't type "ö", so the umlaut was written as "oe".)
- The card pass takes 7.6–8.2 s each time, against 1.6–3.4 s for the sorter.
- 60 min Listen with talk playing: 6 of 6 owner wake asks answered, with decide 0.3–3.3 s and voice after 2.7–7.1 s.
- The sorter prompt hit on every ask: `(sorter prompt: hit)`.

## 60 min Listen, CPU

Process CPU per 10 min (s/min, 60 s samples):

| T+ min | 0   | 9   | 19  | 29  | 39  | 49  |
| ------ | --- | --- | --- | --- | --- | --- |
| s/min  | 62  | 105 | 145 | 43  | 42  | 41  |

- In the first 20 min, the LLM threads (6 × `llm-early-load`) ran at 4–20 s/min each, plus one JVM-attached thread at 4–23 s/min, while background passes ran.
- From T+29 on, the mic thread ran at 13 s/min, speech at 5–6 s/min, and the main thread at 4 s/min, with no LLM threads in the top list. Background passes still ran (29 passes after 13:45).
- The mean is about 73 s/min, roughly 1.2 cores. vc21 was 1.62 cores.
- The battery stayed at 100% on USB (27.2–27.8 °C), so there is no drain figure.

## Cleanup

- Listen off. "Speak answers" back on. "Quiet at night" left Off, as the owner asked.
- Laptop volume back to 16%.
- Today's Listen-made Timeline entries were deleted (326).
- The 4 Dec bystander lines (about 18:16 and 21:22) are gone; they were deleted on 4 Dec at the owner's request. Yesterday now holds only the 23:11–23:24 test lines from the vc22 Stop tests. Those were left in place.
