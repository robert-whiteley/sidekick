# Retest: fix/wake-look

Setup as `feat-vid-media` steps 11 to 13: Listen on, SK-WALK-01 playing in front of the phone.

1. Live camera on, while the permit sign is up say "Hey Sidekick, what does the sign say?".
   Pass: `[decide] look` (not `answer`), `[wake] ask context frames=N` with N at least 1, and the
   answer reads PERMIT HOLDERS ONLY.
2. Close the camera and stop Live, then ask "What does the sign say?" (spoken or typed).
   Pass: `[wake] mark … frames=0`, `[look] plan live frames=0`, and the answer says the camera is
   off and how to open it; it never describes an older picture.
3. Live on, say only "Hey Sidekick." and nothing else; a few seconds later, while the permit sign is
   up, type "What does the sign say?".
   Pass: `[wake] ask context frames=N` and the answer reads PERMIT HOLDERS ONLY.

Not tried on a phone from the cloud session.
