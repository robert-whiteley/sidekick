# Retest: camera answer time, round two (fix/camera-speed-1214b)

Nothing here was tried on a phone. Android, Pixel 5, Listen on, Live camera on, a printed sign in view. Read the `[stages]` line of each answer.

Phone result on 086628c: one argument pass each, but `args` 11 to 13 s and 33 to 43 s in all, against 10 s and 28 s.

What changed (14 Dec): a short present-tense request about what is in front of the camera ("what does this say", "what am I looking at") has its arguments fixed by code (`liveLookByCode`, recall-logic.ts): a view of now, nothing to search for. The argument pass (a prompt of about 450 tokens read, then a short reply: the 11 to 13 s) is not run, and the log says `[look] arguments by code`. Anything with a past tense, a time, a number, a count, a clip, a search word, a correction or an earlier exchange it follows on from still goes through the pass as before, so recall questions are unchanged. Estimate: `args` about 0 s for these, a camera answer about 21 to 31 s (33 to 43 s minus 11 to 13 s), so 28 s is met when the sorter and answer stages stay as measured; recall questions stay at 33 to 43 s. The model's own argument prompt is unchanged, so the fill bench is unchanged (it calls the fill pass directly).

1. **[DEVICE: Pixel 5 camera answer time, Listen and Live on]** Say "Hey Sidekick, what does this sign say?" three times. Pass: `[look] arguments by code` and `[stages] args` 0 ms, the sign read right, each answer within about 28 s of the wake word. Write the `[stages]` lines into the row.
2. **[DEVICE: Pixel 5 recall unchanged]** Ask "Hey Sidekick, where did I see a sign with a name on it?" twice, and "How many signs are on this wall?". Pass: no `arguments by code` line, one argument pass, the same answers as before; write the `[stages]` lines.
3. **[DEVICE: Pixel 5 correction]** After a look, say "No, it's the one on the left, try again". Pass: not by code (an argument pass runs) and the answer follows the correction.
