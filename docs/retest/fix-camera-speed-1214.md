# Retest: camera answer speed on the Pixel 5 (fix/camera-speed-1214)

Nothing here was tried on a real phone. Android only. Setup: Listen on, the owner's voice known, Live camera on,
a printed sign in view (or the replay build with the walk video). Read the `[stages]` line of each answer
(`sorter`, `args`, `frames`, `text read`, `answer`) from the phone's log.

What changed (14 Dec): a camera question no longer runs a second argument pass. `earlier` is an optional argument of
`look`; when the model leaves it out, code sets it from the other arguments (a time said, a line heard, "oldest", a
clip) and the question's tense (did, was, were, had, ago, earlier, before, yesterday, last), so the call is never
refused. The kept-frame searches (two picture models, the glances, the words read in the frames) run together, and the
model loads while the picture's text is read. Estimate: the argument stage drops from 14-20 s to about 6-10 s on a
Pixel 5 (one pass instead of two when the first reply left `earlier` out), and the frame stage of a recall question
by the sum of the searches minus the slowest (about 0.2-0.6 s). That puts a camera answer at about 29-40 s, against
39-53 s; whether it reaches 28 s is for these rows.

1. **[DEVICE: Pixel 5 camera answer time with Listen and Live on]** Say "Hey Sidekick, what does this sign say?" three
   times, then "Hey Sidekick, where did I see a sign with a name on it?" twice. Pass: one argument pass per question
   (a `[stages] args` of about 10 s or less, no second fill pass after a first reply that only lacked `earlier`),
   every answer done within about 28 s from the wake word, the sign read right. Write the `[stages]` lines into the
   row; before: sorter 4.6-9.8 s, args 14-20 s, answer 14-15 s (39-53 s in all).
2. **[DEVICE: Pixel 5 recall answer time]** Ask "Hey Sidekick, when did I last see a gate?" after a walk past one with
   the camera on. Pass: the same `[stages]` budget; `[recall] search` shows the hits of every search and the answer is
   still the right moment (the searches run together and give the same matches as before).
3. **[DEVICE: Pixel 5 typed camera questions]** Type "What is this?" with Live on, then "What did I see five minutes
   ago?". Pass: the first is answered from the live view (`[look] plan live`), the second from kept frames
   (`[look] plan recall`), each with one argument pass.
