# Retest: a card's spoken reply with spoken answers off (fix/listen2-reply)

Nothing here was tried on a real phone. Android only (iPhone has no Listen).

Setup: Listen on, the owner's voice known, Settings › Assistant › Speak answers off.

1. **[DEVICE: Listen, wake word, the room's sound]** "Hey Sidekick, delete my to-do to water the test plants." Wait for the card.
   Pass: `[ask] asked aloud, not answered aloud: spoken answers are off`, then native
   `reply window open: a card waits for a yes or no (mic on, call input, audio N ms ago)` with
   N under ~100.
   If it says `mic off` or `audio` thousands of ms ago, note it: that is the mic, not the reply.
2. **[DEVICE: Listen, wake word, the room's sound]** Say "Yes." 1–3 s after the card shows.
   Pass: `question ready … ms after the speech ended`, `[decide] do:card (card)`, `do=yes`, and
   the to-do is deleted. Repeat with "Yes, please." and with "Cancel." on a new card (`do=no`).
3. **[DEVICE: Listen, wake word, the room's sound]** Grep the run for `mic recorder opened again` and `mic gave no audio`.
   Pass: if `dead IAudioRecord` shows up again, one of these lines follows within ~2 s and the
   reply is still heard. Otherwise they should not appear at all.
4. **[DEVICE: Listen, wake word, the room's sound]** Say "Yes." about 10 s after the card shows (after the 8 s window).
   Pass: `line not taken as a reply: began … ms after the reply window closed`, and the card stays.
5. **[DEVICE: Listen, wake word, the room's sound]** Speak answers on, same card. Pass: the question is said, then "Yes." deletes it, as in vc23.
6. **[DEVICE: Listen, wake word, the room's sound]** Leave Listen on for 10 min in a quiet room. Pass: no `mic recorder opened again` lines.
