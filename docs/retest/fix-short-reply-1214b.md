# Retest: a one-word reply in the reply window is heard and logged (fix/short-reply-1214b)

Nothing here was tried on a phone. Android only. Setup as `claude-reply-window-yes.md`: Listen on, the owner's voice known.

What changed (14 Dec): the main voice detector dropped any speech shorter than 0.3 s inside sherpa, with no log line. A spoken "Yes." is about 0.2 s, so it never became a line: nothing in the log, no card taken (`claude-reply-window-yes.md` row 2, `fix-listen2-reply.md` row 4). The detector's minimum is now 0.15 s (`TurnEnd.VAD_MIN_SPEECH_SEC`), the turn check's minimum and the likely-question minimum follow it, so a short reply reaches the line handler, which logs every drop (`line dropped: shorter than ... ms`) or takes it.

1. **[DEVICE: Listen, wake word, the room's sound]** Delete a to-do by voice, wait for the card, say "Yes." 1 to 3 s later, ten times, with Speak answers off and on. Pass: every "Yes." leaves a log line (`smart turn`, `question ready` or `line dropped` with its reason) and at least 9 of 10 delete the to-do within 2 s.
2. **[DEVICE: Listen, no question pending, a quiet room]** Cough, tap the table and close a door twenty times. Pass: no question is started; any blip shows as `line dropped: shorter than 400 ms`; the battery and CPU are as before.
3. **[DEVICE: Listen]** Say "Yes." 10 s after the card (the window closed). Pass: `line not taken as a reply: began ... ms after the reply window closed`.
