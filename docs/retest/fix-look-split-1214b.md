# Retest: camera answer time, look split in two (fix/look-split-1214b)

Nothing here was tried on a phone. Android, Pixel 5, Listen on, Live camera on, a printed sign in view. Read the `[stages]` line of each answer.

Phone result on 086628c: one argument pass each, `args` 11 to 13 s, 33 to 43 s in all, against 10 s and 28 s.

What changed (14 Dec): `look` is two tools. `look_now` (what the camera sees now, a correction of it) has no arguments, so the sorter's own pick carries the signal and the argument pass is not run for it (`fillTool` skips a tool with no arguments: `[decide] look_now args ... in 0 ms`). `look` keeps its arguments for what was seen earlier (where, when, how many, a clip). No word list is used anywhere. Estimate: `args` 11 to 13 s to about 0 for a question about now, a camera answer about 21 to 31 s; recall questions are unchanged (33 to 43 s). The sorter now has one more line to choose from; whether it picks the right one is what the rows and the decide bench check.

1. **[DEVICE: Pixel 5 camera answer time, Listen and Live on]** Say "Hey Sidekick, what does this sign say?" three times. Pass: `[decide] do:look_now`, `[stages] args` 0 ms, the sign read right, each answer within about 28 s of the wake word. Write the `[stages]` lines into the row.
   Result 15 Dec 2026 (Pixel 5, replay debug of main adc888b3): **FAIL** (typed "What does this sign say?" 3 times over the SK-WALK-01 replay at 0.1x from 38 s, not spoken). The sorter chose `do:look` every time, never `look_now`; `look args look thing=9ch earlier=false` took 11.8-15.2 s. Stages: `sorter 14592 · args 15199 · frames 14 · text read 2 · answer 43843 · total 73650 ms`; `sorter 4820 · args 12088 · frames 23 · text read 2 · answer 15301 · total 32234 ms`; `sorter 6597 · args 11825 · frames 15 · text read 3 · answer 15491 · total 33931 ms`. Answers: PERMIT HOLDERS ONLY · 8AM - 6PM MON - SAT (twice) and "GREENFIELD DENTAL … Tel 0113 496 0123" (the next sign). Rows 2-4 not run.
2. **[DEVICE: Pixel 5 recall unchanged]** Ask "Hey Sidekick, where did I see a sign with a name on it?", "how many signs did I pass today" and "show me the video of the gate". Pass: `[decide] do:look` for each (not look_now), one argument pass, the right answer, the clip shown for the video. Write down any that went to look_now.
3. **[DEVICE: Pixel 5 count now]** Ask "how many signs are on this wall right now". Pass: look_now, answered from the live view.
4. **[DEVICE: Pixel 5 correction]** After a look, say "No, it's the one on the left, try again". Pass: the answer follows the correction from the live view.
