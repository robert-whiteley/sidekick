# Retest: a short "Yes." in the reply window with the main VAD silent (claude/reply-window-yes)

Nothing here was tried on a real phone. Android only. Build d00fc85 lost "Yes." 3 of 3 times with Speak answers off.

1. **[DEVICE: Listen, wake word, the room's sound]** Speak answers off, say Yes to a delete card → taken within 2 s.
   Setup: Listen on, "Hey Sidekick, delete my to-do to water the test plants", wait for the card, say "Yes." 1–3 s later.
   Pass: `smart turn: p=…`, then `turn verdict: vad speech=false paused=true end=true turn=… ms`,
   `turn ended early (Smart Turn)`, `question ready`, `short reply taken`, and the to-do is deleted, all within 2 s.
   Result 14 Dec 2026 (Pixel 5, replay debug fb8d947f): **BLOCKED** on this build. Three spoken deletes with Speak answers off: twice the sorter overflowed the model's context (`Prefill input length exceeds available state entries (remaining capacity: 371)`, `[decide] answer (-) in 0 ms`) so no card came; once the line was cut short and heard as "to get to water this" (nothing to delete). Fix for the overflow: robert-whiteley/sidekick#512; recheck on the next build. The reply window still opened after these plain answers and logged `a card waits for a yes or no` though no card was shown.
2. **[DEVICE: Listen, wake word, the room's sound]** Same with Speak answers on. Pass: the same lines (`vad speech=true` is fine); the reply is taken once, never twice.
   Result 14 Dec 2026 (Pixel 5, replay debug fb8d947f): **PASS**. Speak answers on: the card listed the 3 duplicate "Water the test plants" to-dos; "Yes." 1.5 s after the voice ended: `smart turn: p=0.97`, `question ready 1732 ms after the speech ended`, "Deleted 3 reminders from your Sidekick to-dos." Taken once.
