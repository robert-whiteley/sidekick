# Retest: fix/video-misses

1. **[DEVICE]** Live camera on, Listen on, a sign in view: say "Hey Sidekick, what does this sign say?", then
   "Hey Sidekick, what is this?", then "Hey Sidekick, read that sign to me".
   Pass: each goes to `[decide] do:look` (not `ignore` or `answer`), and the answer reads the sign.
2. **[DEVICE]** With Listen on, say near the phone, to someone else: "I reckon Sidekick is a daft name for a dog".
   Pass: `[decide] ignore`, and no answer.
3. **[DEVICE]** Attach a video with speech, ask "When is Priya mentioned?" (a name said in it), then "What does
   the sign at the end say?". Pass: the first stays with the file (`[decide] about the attached file`),
   and the second is still answered from the video.

Not tried on a phone from the cloud session.
