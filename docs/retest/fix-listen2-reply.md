# Retest: a card's spoken reply with spoken answers off (fix/listen2-reply)

Nothing here was tried on a real phone. Android only (iPhone has no Listen).

Setup: Listen on, the owner's voice known, Settings › Assistant › Speak answers off.

1. **[DEVICE: Listen, wake word, the room's sound]** Result 7 Dec 2026 (Pixel 5): **PASS**. Card shown; `reply window open: a card waits for a yes or no (mic on, call input, audio 13–37 ms ago)`. "Hey Sidekick, delete my to-do to water the test plants." Wait for the card.
   Pass: `[ask] asked aloud, not answered aloud: spoken answers are off`, then native
   `reply window open: a card waits for a yes or no (mic on, call input, audio N ms ago)` with
   N under ~100.
   If it says `mic off` or `audio` thousands of ms ago, note it: that is the mic, not the reply.
2. **[DEVICE: Listen, wake word, the room's sound]** Result 8 Dec 2026 (Pixel 5, build 15608ff): **PASS**. 6 of 6 ("Yes." x5, "Yes, please." x1): question ready 250-950 ms after speech, `[decide] do:card`, `do=yes`, item deleted. "Cancel." -> `do=no`, "Cancelled. Nothing was changed." Reply window opened with audio 1-40 ms ago. Result 7 Dec 2026 (Pixel 5): **FAIL**. 5 of 5 lost (2 on build c2e36d9, 3 on d00fc85, Speak answers off): `smart turn: p=0.99` about 5 s after the window opened, then no `turn ended early`, no `question ready` and no drop line; the VAD never closed a segment on the call input. Reported to the coordinator (root fix: cut the line on Smart Turn's verdict when the VAD has none). Say "Yes." 1–3 s after the card shows.
   Pass: `question ready … ms after the speech ended`, `[decide] do:card (card)`, `do=yes`, and
   the to-do is deleted. Repeat with "Yes, please." and with "Cancel." on a new card (`do=no`).
3. **[DEVICE: Listen, wake word, the room's sound]** Result 8 Dec 2026 (Pixel 5, build 15608ff): **PARTIAL**. `dead IAudioRecord` 9 times since the install, never followed by `mic recorder opened again` or `mic gave no audio`; replies were still heard every time. Result 7 Dec 2026 (Pixel 5): **FAIL**. Neither line in any run. `AudioRecord: restoreRecord_l: dead IAudioRecord` is still logged at every switch to and from the call input (122+ times today); the mic kept giving audio (Smart Turn ran), so the loss is not a dead mic. Grep the run for `mic recorder opened again` and `mic gave no audio`.
   Pass: if `dead IAudioRecord` shows up again, one of these lines follows within ~2 s and the
   reply is still heard. Otherwise they should not appear at all.
   Result 14 Dec 2026 (Pixel 5, replay debug fb8d947f): **PARTIAL** (same as 8 Dec). `dead IAudioRecord` 32 times in the session, never followed by `mic recorder opened again` or `mic gave no audio`; the mic kept giving audio and replies were heard.
4. **[DEVICE: Listen, wake word, the room's sound]** Result 8 Dec 2026 (Pixel 5, build 15608ff): **PARTIAL**. "Yes." about 12 s after the card: ignored and the card stayed, but no `line not taken as a reply` line was logged. Result 7 Dec 2026 (Pixel 5): **FAIL**. No `line not taken as a reply: began … after the reply window closed` line: the late "Yes." left no line at all (same lost-segment cause as step 2). Say "Yes." about 10 s after the card shows (after the 8 s window).
   Pass: `line not taken as a reply: began … ms after the reply window closed`, and the card stays.
   Result 14 Dec 2026 (Pixel 5, replay debug fb8d947f): **BLOCKED**. No card could be made on this build (the sorter overflow above, robert-whiteley/sidekick#512). A "Yes." said 10 s after a plain answer left no line at all (no `line not taken as a reply`).
   Result 14 Dec 2026 (Pixel 5, replay debug of robert-whiteley/sidekick#514 on main e43bc1b7, includes #511/#512): **PARTIAL** (no longer blocked). A spoken delete made the card. "Yes." 12 s after it was ignored and the card stayed (Cancel still there), but the late "Yes." left no line at all (no `line not taken as a reply`), as on 8 Dec.
5. **[DEVICE: Listen, wake word, the room's sound]** Result 7 Dec 2026 (Pixel 5): **PASS**. "Yes." gave `turn ended early (Smart Turn)`, `short reply taken`, `[decide] do:card`, and the to-dos were deleted (2). Speak answers on, same card. Pass: the question is said, then "Yes." deletes it, as in vc23.
6. **[DEVICE: Listen, wake word, the room's sound]** Result 8 Dec 2026 (Pixel 5, build 15608ff): **PASS**. 20 min with Listen on (people talking in the room): no `mic recorder opened again`. Leave Listen on for 10 min in a quiet room. Pass: no `mic recorder opened again` lines.
