# Retest: a short "Yes." in the reply window with the main VAD silent (claude/reply-window-yes)

Nothing here was tried on a real phone. Android only. Build d00fc85 lost "Yes." 3 of 3 times with Speak answers off.

1. **[DEVICE: Listen, wake word, the room's sound]** Speak answers off, say Yes to a delete card → taken within 2 s.
   Setup: Listen on, "Hey Sidekick, delete my to-do to water the test plants", wait for the card, say "Yes." 1–3 s later.
   Pass: `smart turn: p=…`, then `turn verdict: vad speech=false paused=true end=true turn=… ms`,
   `turn ended early (Smart Turn)`, `question ready`, `short reply taken`, and the to-do is deleted, all within 2 s.
2. **[DEVICE: Listen, wake word, the room's sound]** Same with Speak answers on. Pass: the same lines (`vad speech=true` is fine); the reply is taken once, never twice.
