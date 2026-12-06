# Retest: background budget checked as each pass starts (fix/listen2-bg-budget)

Nothing here was tried on a real phone. Android (Listen is Android only).

1. **[DEVICE: 60 minutes of Listen on the Pixel, CPU use]** Listen on for 60 min with talk playing (as in the 5 Dec run). Collect the `[bg]` lines.
   Pass: no `[bg] … pass … s; N of 90 s used in 10 min (cool)` line has N over 90.
   (vc23: 9 lines over 90, the most 104.)
2. **[DEVICE: 60 minutes of Listen on the Pixel, CPU use]** In the same log, look at passes that end within 20 s of each other.
   Pass: none. A pass queued behind another that ended is held back
   (`[bg] <kind> pass held back: budget used (… ; <kind> needs ~N s)`) or waits for the gap.
3. **[DEVICE: 60 minutes of Listen on the Pixel, CPU use]** Check the estimate in the held-back lines.
   Pass: for names, `needs ~N s` is close to the longest recent names pass (vc23: 4.6–17.8 s),
   not ~11 s.
4. **[DEVICE: 60 minutes of Listen on the Pixel, CPU use]** With facts on and a line like "I live in Leeds" from the owner, a facts pass is followed by
   `[bg] checks pass …` lines.
   Pass: they appear, and they count toward the 90 s.
5. **[DEVICE: 60 minutes of Listen on the Pixel, CPU use]** Process CPU over the hour (`top -H` / the 60 s samples).
   Pass: the mean is at most ~1.2 cores (vc23: about 1.2; vc21: 1.62).
