# Retest: spoken answers are never silenced (fix/no-quiet-speech)

Nothing here was tried on a real phone. Android and iPhone unless a step says otherwise.

1. **[EMU]** Settings › Assistant: there is no "Quiet at night" row. Pass: the row is gone, and the other
   rows (Speak answers, Vibrate…) still work.
2. **[DEVICE: spoken answers out loud]** Set the phone's clock inside quiet hours (22:00–07:00 by default), no headphones, "Speak
   answers" on. Ask anything. Pass: the answer is spoken out loud.
3. **[DEVICE: Do Not Disturb and spoken answers]** Turn the phone's Do Not Disturb on, no headphones. Ask by voice. Pass: the answer is spoken, and
   the log has no `[ask] asked aloud, not answered aloud` line.
4. **[DEVICE: Do Not Disturb and spoken answers]** With Do Not Disturb on, ask by voice for a message to be sent. Pass: the draft is read back
   ("… Send it?").
5. **[DEVICE: quiet hours and the wake word]** Android: Settings › Privacy › Auto-pause: switch Quiet hours on and set times that include now.
   Pass: the time boxes show, the listening notification says it is paused for quiet hours, and the
   wake word does nothing until the end time. Holding the mic still works and its answer is spoken.
6. **[EMU]** Update over an install that had "Quiet at night" set On or Off. Pass: the app opens, settings
   keep their values, and nothing is said about the old setting.
7. **[DEVICE: iPhone]** iPhone: Settings › Privacy shows no "Quiet hours" section (nothing listens in the background
   there). Asking "set quiet hours to 22:00" answers that it isn't on iPhone.
