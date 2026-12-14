# Retest: background budget checked as each pass starts (fix/listen2-bg-budget)

Nothing here was tried on a real phone. Android (Listen is Android only).

1. **[DEVICE: 60 minutes of Listen on the Pixel, CPU use]** Listen on for 60 min with talk playing (as in the 5 Dec run). Collect the `[bg]` lines.
   Pass: no `[bg] … pass … s; N of 90 s used in 10 min (cool)` line has N over 90.
   (vc23: 9 lines over 90, the most 104.)
   Result 14 Dec 2026 (Pixel 5, replay debug of #514 on main e43bc1b7, USB-charging): **PARTIAL**. 60 min, 16:10–17:10, SK-WALK-01 replay looping as the camera, Seeing and Hearing on, no questions, samples every 60 s (~/sk-test/logs/soak-1214.tsv). 20 `[bg]` lines; none showed `N of 90 s`: the budget is now `N of 45 s in 10 min` (held-back lines show 32 and 37 of 45, never over). Talk was the replay video's four spoken lines plus the room, not the 5 Dec talk recording.
2. **[DEVICE: 60 minutes of Listen on the Pixel, CPU use]** In the same log, look at passes that end within 20 s of each other.
   Pass: none. A pass queued behind another that ended is held back
   (`[bg] <kind> pass held back: budget used (… ; <kind> needs ~N s)`) or waits for the gap.
   Result 14 Dec 2026 (Pixel 5, replay debug of #514 on main e43bc1b7, USB-charging): **PARTIAL**. 4 `held back: budget used (…)` lines in the hour (`photos needs ~15.0 s`, `facts needs ~13.8 s`, `facts needs ~10.7 s`); no overlap between passes was checked by timestamp.
3. **[DEVICE: 60 minutes of Listen on the Pixel, CPU use]** Check the estimate in the held-back lines.
   Pass: for names, `needs ~N s` is close to the longest recent names pass (vc23: 4.6–17.8 s),
   not ~11 s.
   Result 14 Dec 2026 (Pixel 5, replay debug of #514 on main e43bc1b7, USB-charging): **PARTIAL**. Names passes did not show in the held-back lines (photos 15.0, facts 13.8 and 10.7 s). No names estimate to compare.
4. **[DEVICE: 60 minutes of Listen on the Pixel, CPU use]** With facts on and a line like "I live in Leeds" from the owner, a facts pass is followed by
   `[bg] checks pass …` lines.
   Pass: they appear, and they count toward the 90 s.
   Result 14 Dec 2026 (Pixel 5, replay debug of #514 on main e43bc1b7, USB-charging): Not run: no owner line like "I live in Leeds" was said; 0 `checks pass` lines in the hour.
5. **[DEVICE: 60 minutes of Listen on the Pixel, CPU use]** Process CPU over the hour (`top -H` / the 60 s samples).
   Pass: the mean is at most ~1.2 cores (vc23: about 1.2; vc21: 1.62).
   Result 14 Dec 2026 (Pixel 5, replay debug of #514 on main e43bc1b7, USB-charging): **FAIL**. Process CPU (top, 60 s samples) averaged 383% of one core (3.8 cores) over the hour, with the live camera replay running too, against the ~1.2 cores bar for Listen alone. Listen-only CPU was not measured.
