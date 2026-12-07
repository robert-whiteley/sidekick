# claude/media-seek-timers: seek, cancel all timers, the digest skips running notifications

Nothing here has been tried on a real phone. Pixel 5, Notification access on, YouTube Music playing.

1. **[DEVICE: notification access, a music app playing]** "Jump forward 30 seconds", then "Go back 15 seconds". Pass: the song moves, reply "Jumped ahead 30 seconds." / "Jumped back 15 seconds."; no timer is created and the last reply is not repeated. Log: `[decide]` picks `media`. Also "Set a timer for 30 seconds" still sets a timer, and "Repeat that" still repeats.
2. **[DEVICE: Google Clock]** Start a 25-minute timer in Clock, then "Cancel all my timers". Pass: `[decide]` picks `timer` (not `alarm`), the reply says Android doesn't let apps cancel a running timer and the Clock's timers open. The timer is still there until cancelled in Clock; no alarm was turned off. "Stop the ringing timer" still stops a ringing one.
3. **[DEVICE: notification access, a model download running]** While a model downloads (progress notification showing), ask "What did I miss?". Pass: the digest does not mention the download or Sidekick's own notifications.
