# Retest: fix/wake-look

Setup as `feat-vid-media` steps 11 to 13: Listen on, SK-WALK-01 playing in front of the phone.

1. **[DEVICE: wake word with the camera on, SK-WALK-01 in front of the lens]** Live camera on, while the permit sign is up say "Hey Sidekick, what does the sign say?".
   Pass: `[decide] look` (not `answer`), `[wake] ask context frames=N` with N at least 1, and the
   answer reads PERMIT HOLDERS ONLY.
   Result 14 Dec 2026 (Pixel 5, replay debug of main 086628c3, SK-WALK-01 replay as the camera; phone warm, thermal status 2, camera slowed): **FAIL** (overflow fixed, sign not read). Four tries with the permit sign (38–44 s of the video) on screen at the wake (replay at 1.0, 1.0, 0.25 and 0.1 speed): no `Not enough space left in the context window` any more, `the request did not fit beside the kept prompt; sorted leaner` was logged (twice per ask), `[decide] do:look … earlier=false`, `[look] plan live frames=1`. But every answer said there was no sign: "I cannot tell you what the sign says because the image provided is a simple landscape with a wooden frame structure, and there is no visible text on a sign." The OCR step logged `text read 4 ms`. `[stages]` of the last: sorter 3796 · args 12977 · frames 21 · text read 4 · answer 19698 (first word 13975) · total 36496 ms. At 1.0 speed the frame is taken ~16–20 s after the wake, after the sign has gone.
2. **[DEVICE: wake word with the camera closed]** Close the camera and stop Live, then ask "What does the sign say?" (spoken or typed).
   Pass: `[wake] mark … frames=0`, `[look] plan live frames=0`, and the answer says the camera is
   off and how to open it; it never describes an older picture.
3. **[DEVICE: wake word alone, then a typed question]** Live on, say only "Hey Sidekick." and nothing else; a few seconds later, while the permit sign is
   up, type "What does the sign say?".
   Pass: `[wake] ask context frames=N` and the answer reads PERMIT HOLDERS ONLY.

4. **[DEVICE: camera held by another app]** With another app holding the camera (or right after a reboot), switch Live on from the camera
   sheet. Pass: the header shows the live camera only once frames come; the log may show
   `camera open failed (…): try N in … ms` and then frames. If the camera never opens: after
   three tries `giving up after 3 tries`, the chat says "The live camera could not start…", and
   Live is off.

Not tried on a phone from the cloud session.
