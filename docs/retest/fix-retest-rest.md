# Retest: rows left over from the 7-8 Dec Pixel 5 pass (fix/retest-rest)

1. **[DEVICE: Listen, wake word, contacts with two Sams]** "Hey Sidekick, call Sam", then on the read-back
   "Sam Lee." Pass: the read-back becomes "Call Sam Lee?" (no "Tap Edit" reply) and the card shows Sam Lee.
2. **[DEVICE: battery]** Result 8 Dec 2026 (Pixel 5, build 15608ff): **PARTIAL**. "Your battery health is good, with 1863 charge cycles so far." No temperature. Ask "How healthy is my battery?". Pass: the answer names health, temperature and
   charge cycles (one `Battery health: …; temperature … °C; … charge cycles` line is what the model reads).
3. **[EMU or DEVICE]** Result 8 Dec 2026 (Pixel 5, build 15608ff): **FAIL**. "Delete my to-do about the test plants" -> args title "to-do about the test plants" -> "isn't on your Sidekick to-dos" (twice); no close-match card (the item was stored as "Add water the test plants"). "Remove test bread" says it isn't there (pass part). Add to-dos "water the test plants" and "buy potting soil"; say "delete my to-do about the
   test plants". Pass: a card "Delete 1 reminder" naming "Water the test plants" (not "isn't on your to-dos").
   "Remove test bread" with only "Test cheese" on the list still says it is not there.
4. **[DEVICE: Pixel 5 timing]** Result 8 Dec 2026 (Pixel 5, build 15608ff): **PARTIAL**. `[multi] 3 part(s) in 7272 ms` (7 Dec 51.9 s); parts 6329, 18330, 6211 ms (7 Dec 13.6, 32.2, 12.6 s). Third part answered "The camera is already off." (no photo). "Switch to the wide camera, turn the torch on and take a photo". Read the logs:
   `[multi] 3 part(s) in N ms` is the split pass alone; `[multi] part k of 3 done in N ms` is each part
   (sorter + arguments + action). Compare with the 7 Dec figures (split 51.9 s; parts' decides 13.6, 32.2, 12.6 s).
   Not yet cut: the cause is unconfirmed (the split prompt is read fresh each time, and a part's sorter taking 32 s
   suggests a kept prompt was evicted); these lines are for finding out.
5. **[DEVICE: phone settings state]** Ask "Is airplane mode on?" and "Is NFC on?". Pass: `[decide] do:phone_info` and a
   spoken answer; no settings page opens. "Go into airplane mode" still opens the page.
6. **[DEVICE: Pixel 5 timing]** After a 3-part command, `[multi] N part(s) in X ms` (split) should drop well below
   the 7 Dec 51.9 s on the second use (the split prompt is now kept read in); the first use still reads it.
   Check `[decide]` of the next ordinary question is not slow (sorter prompt still kept: `[llm]` shows no new prefill).
7. **[DEVICE: battery]** "How healthy is my battery?" Pass: `[decide] do:phone_info` with `what=battery_health` and
   a reply "Your battery: health good, temperature … °C, … charge cycles so far." (said in code, not by the model).
8. **[DEVICE]** "Add water the test plants to my to-do list": the item reads "Water the test plants" (no "Add").
   "Put tea with Ines on Friday at 3" (event): the title has no "Put". Then "delete my to-do about the test plants":
   a card naming it; the log shows `[reminders] no exact match for a delete: 1 close of N`.
9. **[DEVICE]** "Switch to the wide camera, turn the torch on and take a photo": the third part takes a photo (a bare
   `camera` call with neither on nor take is now asked again, not read as "off").
