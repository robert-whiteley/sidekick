# Retest: phone latency, 21 Dec (branch perf/phone-1221)

Nothing here was tried on a phone by the agent that wrote it. Pixel 5, CPU, Online off unless a row
says so, typed asks, warm (two ordinary questions asked first) unless a row says so. Times from
Send. Capture `adb logcat -s SidekickPerf SidekickLlm ReactNativeJS`. Before = docs/LOCAL-RUN-1221.md
on branch claude/local-results-1221 (main 7dce495f). The expected times are estimates from the pass
model in `__tests__/latency-passes-test.ts` (58 tok/s read, 7 tok/s written) and the phone's own
numbers in that run, not measurements.

## What was in the way, and what changed

1. **Cold-start alarm, card at about 29 s (R8).** After a load the chat's start (its system prompt
   and the last 24 turns) was read in as one native call (`base read chars=2648 turns=24
ms=17821`). A native read cannot be stopped, so the sorter's pass queued behind all of it. Now
   the history is read a few whole exchanges at a time (about 120 tokens a step,
   `conversation.ts chatReadEnds`); each step grows the kept start of the one before it
   (LlmEngine's kept chats), and any request goes ahead of every step not yet started. A tool
   request never waits for the history; an answer reads only what is left. The second arguments
   pass in that row (`kept=miss`, 269 tok) is the argument retry with the general prompt after a
   first reply that did not parse; it is unchanged here (its cause was not in the log).
2. **Plain question, first word 7-11 s, side passes before and after (R7).** Before: the care
   look's kept prompt was read fresh (`base read chars=1581 ms=3927`). The kept side prompts' saved
   states were only marked as used when restored from disk, never when found in memory, so the
   ones in use all the time were the oldest on disk and were dropped first (16 files). Now a kept
   hit marks its saved file too (LlmEngine.touchSaved), the care look's prompt is one of the
   prompts read at load, and the kept prompts (each loaded from its saved state) go before the
   chat's history. After: the check whether to offer the web (ADR 0018) and the check which source
   an answer used ran as side passes straight after every answer, in front of the next request.
   They are now background passes (`pass=offer`, `pass=source`): they wait for the answer, and the
   next request goes ahead of them and stops them. The care look itself stays (its notes shape
   the answer).
3. **Ten minutes idle on the charger: 4 `pass=side` lines (R10).** Memory work (facts, follow-ups,
   photo captions, idle compaction) ran on the charger with the app open. It now runs only on the
   charger with the app put away (`background-budget.ts memoryWorkAllowed`).
4. **Reminder card 9.7 s against the alarm's 7.8 s (R3).** The reminder's argument pass read the
   list of things the chat dealt with lately (two alarms just before), which the sorter itself is
   given only for a request that replies to the last exchange or when nothing was offered. The
   argument pass now follows the same rule (`referents-logic.ts fillRecent`, mirrored in the
   benches). The rest of the gap is the reminder writing two values (time and text) where the
   alarm writes one.
5. **Lookup with Online off, first word about 13 s (R6).** The sorter said lookup; the answer was
   first asked with "reply LOOKUP if not sure", the model said LOOKUP, and the question was asked a
   second time told Online is off. When the sorter already chose a lookup and there is nothing on
   the phone to look in, it is now asked once, told Online is off (`lookup.ts`, `sorted`). With
   knowledge packs installed the path is unchanged.
6. **Draft card never seen (R4).** It was posted, but an alarm's draft had no field to show
   pending (only its required fields were pending, and the alarm has none required), and it was
   posted in the same moment the argument pass began, so the screen had no frame to draw it in.
   Now the draft shows the tool's first field pending when none is required, the argument pass
   waits one drawn frame (at most 0.1 s), and both cards are logged: `[card] draft <tool> up at
<ms> ms` and `[card] <tool> card with buttons up (draft replaced)`.

Passes now carry their own label in `SidekickPerf pass=` (reply, sorter, look, asked, told, card,
delete, trouble, offer, source, arguments, answer) in place of `side`.

## Rows

| Row | Do                                                                                    | Before (main 7dce495f)                                             | Pass                                                                                                                                                                                                             |
| --- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P1  | **[DEVICE: cold-start alarm]** Force-stop, open, at once "Wake me at 7"               | card about 29 s; `base read … turns=24 ms=17821` first             | no `base read … turns=24` line before `pass=sorter`; `base read` lines for the history show a few turns each, between passes; `[decide] do:alarm` under 5 s; card with buttons under 10 s                        |
| P2  | **[DEVICE: plain question, first after a start]** "How many legs does a spider have?" | first word about 11.4 s; `base read chars=1581`; `pass=side` after | no `base read chars=1581`; passes sorter, look, answer only before the first word; first word under 7 s (about 5-6 s)                                                                                            |
| P3  | **[DEVICE: plain question, warm]** Ask it again after one more question               | first word 7-11 s                                                  | first word under 6 s; `pass=offer` (if any) only after the answer is shown, never before the next request's `pass=sorter`                                                                                        |
| P4  | **[DEVICE: idle on the charger]** Leave the app open on the charger for 10 min        | 4 `pass=side` lines                                                | no `SidekickPerf pass=` line in the 10 min. Then put the app away (Home): memory passes may run then                                                                                                             |
| P5  | **[DEVICE: reminder after alarms]** After P1, "Remind me to call Sam tomorrow at 9"   | card about 9.7 s; arguments prefill 275 tok                        | arguments prefill under 240 tok; card with buttons within about 1 s of an alarm's (under 8.5 s)                                                                                                                  |
| P6  | **[DEVICE: lookup, Online off]** "What is the tallest mountain in Scotland?"          | first word about 13 s                                              | one `pass=answer` before the first word (not two); first word under 9 s                                                                                                                                          |
| P7  | **[DEVICE: draft card]** Watch the screen during P1 or P5                             | none seen                                                          | a card with the time (or the reminder's first field) showing "…" and no buttons, right after `[decide] do:…`; the log has `[card] draft alarm up at …` then `[card] alarm card with buttons up (draft replaced)` |
| P8  | **[DEVICE: alarm after an answer]** Ask any question, then "Wake me at 7"             | card about 7.8 s (pass)                                            | unchanged or better (under 8 s)                                                                                                                                                                                  |

What to send back: for each row the seconds from Send to the draft card, the card with buttons or the
first word, and the `[decide]`, `[card]`, `SidekickPerf pass=` and `base read` lines (they hold
numbers and labels only).
