# Retest: camera questions without the arguments pass, unchanged frames skipped (perf/camera-args)

Not tried on a phone. Checked on a computer: Jest, the camera's Kotlin unit tests on the JVM, and the
`looknow` bench with the app's model (docs/BENCH.md, "A camera question about now").

What the Pixel 5 run of 27 December (block 6) showed, and why:

- **Arguments pass of 10 to 14.6 s.** With the camera on, the sorter always picks `look`, also for what is
  in view now, so `look_now` (no arguments) was never used. The `look` prompt is read whole for every
  request; it is the one tool whose prompt is not kept, because the fill bench scored it worse kept.
  Now one letter says whether the question is about now or before (`src/engine/look-now-logic.ts`).
  Only a clear "now" skips the arguments; everything else is filled as before.
- **C2, 68.8 s.** The model copied the prompt's clock into `when`, so the pass ran twice, and it also wrote
  `show=clip`, so old footage was searched and two pictures were read. A question about now no longer
  gets there. For the others, a copied clock is dropped without a second pass if the request names no time.
- **C1, 0.00 fps skipped.** "Unchanged" allowed 1 grey level of difference on a grid that reads a few
  pixels a cell. The camera's own noise alone would be about 2. A still scene also gives a frame only every
  8 s, and a vector was reused for 10 s at most. Now 8 x 8 pixel blocks are averaged and compared with the
  frame that was encoded; a vector is reused for up to 45 s, and one changed block is a new scene.

Rows (Pixel 5, Live on). Logs: `adb logcat -s SidekickCapture ReactNativeJS | grep -E 'camera-meter|\[frame\]|\[wake\] frames|\[decide\]|\[stages\]|\[look\]'`.

1. **[DEVICE: C2 typed]** Still wall or desk, type "What do you see?" three times. Pass: `[decide]` shows
   `look_now`, `[look] plan live`, `[stages] args` under 0.5 s, sorter under 7 s, no "asked again", the answer is
   right, total under 30 s (was 68.8 s). Write down the `[stages]` lines.
2. **[DEVICE: R30, L1, L2 typed]** As on 27 December (sign replay at 0.1x): "What does this sign say?" three
   times, "What is this?", "Read that sign to me". Pass: `look_now` and the sign read right each time, total
   under 28 s (was 29 to 39 s).
3. **[DEVICE: the past keeps its search]** After the walk replay: "How many signs did I pass?", "What did the
   dentist sign say?", "Where did I leave my keys?". Pass: `do:look` (not `look_now`) with an `earlier=true`
   arguments line, `[look] plan recall`, and at most one arguments pass.
4. **[DEVICE: its picture]** After row 2: "Show me the image of it". Pass: a picture of the sign asked about.
5. **[DEVICE: C1]** Real camera on a still wall for 3 minutes, then carried around a room for 3 minutes.
   Pass: on the wall "unchanged not encoded" is above 0.05 fps and above the picture encoder's fps, with
   `[frame] searchable (same scene, vector reused)` lines; carried, the encoder's fps is higher than on the wall.
6. **[DEVICE: a small thing is still seen]** Phone on a stand at a desk for 1 minute, put keys down in view, wait
   20 s, take them away, wait 1 minute, ask "Where did I leave my keys?". Pass: the picture with the keys is found,
   and the log has a `[frame] searchable in … ms` line (encoded) within 20 s of putting them down.
7. **[DEVICE: C2 and C3 by voice]** "Hey Sidekick, what do you see?" at the still desk. Pass: `[wake] frames at …`
   ends with `sameScene=K`, K above 0. The same while a cup is moved into view. Pass: the cup is named.
