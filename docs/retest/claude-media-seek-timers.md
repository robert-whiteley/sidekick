# claude/media-seek-timers: seek, cancel all timers, the digest skips running notifications

Nothing here has been tried on a real phone. Pixel 5, Notification access on, YouTube Music playing.

1. **[DEVICE: notification access, a music app playing]** "Jump forward 30 seconds", then "Go back 15 seconds". Pass: the song moves, reply "Jumped ahead 30 seconds." / "Jumped back 15 seconds."; no timer is created and the last reply is not repeated. Log: `[decide]` picks `media`. Also "Set a timer for 30 seconds" still sets a timer, and "Repeat that" still repeats.
2. **[DEVICE: Google Clock]** Start a 25-minute timer in Clock, then "Cancel all my timers". Pass: `[decide]` picks `timer` (not `alarm`), the reply says Android doesn't let apps cancel a running timer and the Clock's timers open. The timer is still there until cancelled in Clock; no alarm was turned off. "Stop the ringing timer" still stops a ringing one.
3. **[DEVICE: notification access, a model download running]** While a model downloads (progress notification showing), ask "What did I miss?". Pass: the digest does not mention the download or Sidekick's own notifications.
4. **[DEVICE: Contacts allowed]** "Which contacts are called Sam?" and "What is Sam Lee's phone number?". Pass: `[decide]` picks `contact_number` for both (not `texts`, not a web lookup); the reply lists the contacts or the number.
5. **[DEVICE]** Type "Set a timer for five minutes", then say "Make it ten". Pass: a second timer for 10 minutes is set (the sorter reads the timer reply as the last exchange). Then say "Hey Sidekick, call Sam", wait for "Call Sam?", and say "Sam Lee." Pass: the read-back changes to "Call Sam Lee?" (no "Tap Edit").
6. **[DEVICE]** Say "Hey Sidekick, text Sam that I'm running late". Pass: a message card for Sam with "I'm running late", not ignored. Log: the `[decide]` line shows the request without "Hey Sidekick".
7. **[DEVICE: two contacts called Sam, e.g. Sam Lee and Sam Okafor]** "Text Sam that I'm running late". Pass: Sidekick asks "Which Sam: Sam Lee or Sam Okafor?" (not "couldn't find Sam"); say "Sam Lee." and the message card is for Sam Lee. Same with "Call Sam".
8. **[DEVICE: a contact Priya with a number]** "Text Sam Priya's number". Pass: the card's text holds Priya's number in digits ("Priya's number: 07700 900123"), not only her name.
9. **[DEVICE]** Make any message, email or call card. Pass: the card's sentence says "Tap Send or say "send it"" (or Tap Call), never "sent in 5 seconds", and nothing is sent after 5 s, or after the read-back is left unanswered.
10. **[DEVICE]** "Is airplane mode on?" Pass: `[decide]` picks `phone_info` and the reply says whether it is on (not a settings page). "Turn airplane mode on" still opens the airplane settings page.
11. **[DEVICE: Phone controls on]** "Who called me?" and "Who called me yesterday?" Pass: `[decide]` picks `calls` and the call log is read (with Sidekick as default assistant); "What texts did I get today?" still goes to the texts.
12. **[DEVICE: Phone search on]** "Find my photos" and "Find the PDF". Pass: `[decide]` picks `find_on_phone` and the reply is a result or "Phone search is off", never "I don't have access".
13. **[DEVICE: Contacts allowed]** "Change Sam's number to 07700 900456" then, without tapping, "Change Sam's number to 07700 900789". Pass: one Change card, showing 900789; tapping it writes 900789.
