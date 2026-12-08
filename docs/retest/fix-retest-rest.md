# Retest: rows left over from the 7-8 Dec Pixel 5 pass (fix/retest-rest)

1. **[DEVICE: Listen, wake word, contacts with two Sams]** "Hey Sidekick, call Sam", then on the read-back
   "Sam Lee." Pass: the read-back becomes "Call Sam Lee?" (no "Tap Edit" reply) and the card shows Sam Lee.
2. **[DEVICE: phone settings state]** Ask "Is airplane mode on?" and "Is NFC on?". Pass: `[decide] do:phone_info`
   and a spoken answer; no Android settings page opens. "Go into airplane mode" still opens the page.
3. **[DEVICE: battery]** Ask "How healthy is my battery?". Pass: the answer names health, temperature and
   charge cycles (one `Battery health: …; temperature … °C; … charge cycles` line is what the model reads).
4. **[EMU or DEVICE]** Add to-dos "water the test plants" and "buy potting soil"; say "delete my to-do about the
   test plants". Pass: a card "Delete 1 reminder" naming "Water the test plants" (not "isn't on your to-dos").
   "Remove test bread" with only "Test cheese" on the list still says it is not there.
5. **[DEVICE: Pixel 5 timing]** "Switch to the wide camera, turn the torch on and take a photo". Read the logs:
   `[multi] 3 part(s) in N ms` is the split pass alone; `[multi] part k of 3 done in N ms` is each part
   (sorter + arguments + action). Compare with the 7 Dec figures (split 51.9 s; parts' decides 13.6, 32.2, 12.6 s).
   Not yet cut: the cause is unconfirmed (the split prompt is read fresh each time, and a part's sorter taking 32 s
   suggests a kept prompt was evicted); these lines are for finding out.
