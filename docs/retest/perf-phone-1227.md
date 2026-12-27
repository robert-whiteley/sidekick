# Retest: speed after the phone run of 27 December (branch fix/phone-speed-1227)

Nothing here was tried on a phone by the agent that wrote it. Pixel 5, CPU, Online off, typed asks, on
the charger. "Before" is docs/retest/phone-results-1227.md (branch phone/results-1227, main e0f2c32).
Capture `SidekickPerf`, `SidekickLlm` and `ReactNativeJS`. Expected times are sums of that run's own
pass times, not measurements.

## What was wrong

1. **Prompts read again at every start** (a regression of 23 Dec, #680). The prompts read ahead went
   from about twenty checks to 34, and the room for their saved states stayed at 768 MB. The reads
   logged after each force-stop name the cause: 1,995, 1,174 and 1,120 characters are the last three
   of the list, 1,043 is the alarm's argument prompt. Each saved state pushed another out. The room is
   now 1.25 GB and 64 files; a test fails when the list outgrows it; and a state pushed out twice is no
   longer read at every start.
2. **The answer read the chat again** (Q1). Those late reads went through the few prompts kept in
   memory and could push the chat's start out, and the app believed it was still there. They now go to
   the disk only. That this is what happened in the rerun is read from the code and the log's order.
3. **A read in front of a question.** No check's prompt is read ahead any more while a message is
   typed, being answered, or while a card waits. No prompt is read before the check beside a card is done.
4. **The closed card's check ran in front of the next question** (Q2: `pass=told`). When the person
   writes again the card closes with nothing done, so its check is stopped.

## Targets that were never met

- **N1, under 3 s.** Three passes stand before the first word (sorter, look, answer), each about 1.5 s on
  this phone. The look is a safety pass and stays. With `pass=reply` in front it is four. **Under 6 s for
  a question that needs every pass is a known limit of a Pixel 5.**
- **Q2, sorter within 1.5 s.** The card's pass and the reply pass come first, about 1.4 s each: the first
  so that "cancel that" is never taken for a new request, the second so that "make it 8" is understood.
- **P15, the sum in 5 s.** It was 12.4 s on 22 Dec and 9.3 s now.

Two rows were at fault: **R34** (a sum is worked out by the calculator, so it has no answer time to
compare) and **P15** (the log says `savedMemory=saved` for a prompt read afresh, never `saved=read`; and
a timer or sum need not have a `pass=asked`).

## Rows

Install over the build before, open, and leave the app untouched until `check prompt n/n` has its last
number. Then ask each of "Wake me at 7", "Set a timer for 5 minutes" and "What is 3 times 4?" once: a
tool's own prompt is read at its first use.

| Row | Do                                                                                                                                        | Before                                                    | Pass                                                                                                                                                                           |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| V1  | **[DEVICE: Pixel 5]** Force-stop, open, wait 60 s; three times                                                                            | 4 to 8 s reads at each start (1,120, 1,174, 1,995, 1,043) | from the first force-stop on, no `base read` with `turns=0` and `savedMemory=saved`, and no `check prompt` line. Note the count and size of the `kv-*.bin` files               |
| V2  | **[DEVICE: Pixel 5]** Force-stop, open, and at once "How many legs does a spider have?"                                                   | `pass=reply` waited 7.3 s                                 | no `[perf] pass=… queue` over 2,000 ms; note the first word                                                                                                                    |
| V3  | **[DEVICE: Pixel 5]** Q1: force-stop, open, "Wake me at 7", leave the card up 10 s, then "How many legs does a spider have?"; three times | 8.1 s, 9.6 s; `pass=answer kept=miss prepare=3661ms`      | each time `pass=answer kept=hit` with `prepare` under 1 s; first word under 8 s; `pass=told` with no `queue` line over 1,500 ms                                                |
| V4  | **[DEVICE: Pixel 5]** Q2: the same, sent as soon as the card has its buttons                                                              | sorter 3.8 s after Send                                   | `[decide] the card closed: its check dropped` (or the check had ended before Send); then only `card` and `reply` before `pass=sorter`, which starts within about 3 s; answered |
| V5  | **[DEVICE: Pixel 5]** As V4, but send "Cancel that", then on a new card "Make it 8"                                                       | not run                                                   | the first is the card's Cancel, never a calendar card; the second gives an alarm card for 8                                                                                    |
| V6  | **[DEVICE: Pixel 5]** N1: new chat, idle 60 s, "What is the tallest mountain in Scotland?"                                                | 6.9 s                                                     | no `base read` and no `queue` line; three passes; note the time (5 to 7 s expected; under 3 s is out of reach)                                                                 |
| V7  | **[DEVICE: Pixel 5]** P15: "What is 3 times 4?", "Set a timer for 5 minutes", an advice question of your own; force-stop, and once more   | 9.3 s; 9.0 s; 7.2 s                                       | after the force-stop too, no `base read` with `savedMemory=saved`; write down the times. The timer's card about 7.5 to 9 s (perf-phone-1221b)                                  |
| V8  | **[DEVICE: Pixel 5]** R34: force-stop, open, at once "Who wrote Hamlet?", then "Make it shorter"                                          | the sum had no answer time                                | `saved prompt memory … loaded in` under 5 s; `ttft` of `pass=answer` no more than about 1.6 s (1.47 s and 1.45 s on 7 Dec)                                                     |
| V9  | **[DEVICE: Pixel 5]** Type half a message right after V1's open and leave it 20 s, then send it (best on the first open after the update) | reads began while typing                                  | no `check prompt` line starts while the text is in the box; they go on after the answer                                                                                        |
