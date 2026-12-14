# Retest: camera answer time, round two (fix/camera-speed-1214b)

Nothing here was tried on a phone. Android, Pixel 5, Listen on, Live camera on, a printed sign in view. Read the `[stages]` line of each answer.

Phone result on 086628c: one argument pass each, but `args` 11 to 13 s and 33 to 43 s in all, against 10 s and 28 s.

What changed (14 Dec): a short request with no number, no time the date reader finds, no past (the tense rule of #502) and no earlier exchange it follows on from has its arguments set to the defaults by code (`liveLookByCode`, recall-logic.ts): a view of now, nothing to search for. No word list is used. The argument pass (a prompt of about 450 tokens read, then a short reply: the 11 to 13 s) is not run, and the log says `[look] arguments by code`. Everything else goes through the pass as before. Known cost: a short present-tense request for a clip, a count or a search for a thing is also taken as a view of now. Estimate: `args` about 0 s for these, a camera answer about 21 to 31 s (33 to 43 s minus 11 to 13 s). The fill pass is unchanged, so the fill bench is unchanged.

1. **[DEVICE: Pixel 5 camera answer time, Listen and Live on]** Say "Hey Sidekick, what does this sign say?" three times. Pass: `[look] arguments by code` and `[stages] args` 0 ms, the sign read right, each answer within about 28 s of the wake word. Write the `[stages]` lines into the row.
2. **[DEVICE: Pixel 5 recall unchanged]** Ask "Hey Sidekick, where did I see a sign with a name on it?" twice. Pass: no `arguments by code` line, one argument pass, the same answers; write the `[stages]` lines. Then say "Hey Sidekick, how many signs are on this wall" and "show me the video of this": write down whether each is answered from the live view only (the known cost).
3. **[DEVICE: Pixel 5 correction]** After a look, say "No, it's the one on the left, try again". Pass: not by code (an argument pass runs) and the answer follows the correction.
