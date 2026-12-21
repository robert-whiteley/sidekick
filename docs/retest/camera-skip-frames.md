# Retest: the camera skips unchanged frames before the model, and logs its rates (perf/camera-skip-frames)

Nothing here was tried on a phone yet. Built and unit-tested only: Kotlin
`modules/sidekick-native/android/src/test/java/dev/sidekick/engine/camera/PipelineMeterTest.kt`
(run on the JVM here with IndexPaceTest and SamplerTest: 31 pass), Jest `__tests__/camera-logic-test.ts`
and `__tests__/ios-live-camera-test.ts`. Plan audit 21 Dec, item 12 (vid-skip-unchanged-frames, PLAN
cam-frames and meas-camera-pipeline).

What was already there: the sampler drops repeats before a frame is kept, and a kept frame of the same
scene reuses the last picture vector (IndexPace.reuseVector). What changed:

- **Question frames (Android).** The frames a live-camera question shows the chat model (`framesAt`,
  `ringFrames`) are cut to one per scene, the sharpest of each run of frames that changed less than
  IndexPace.SAME_SCENE. A still view no longer sends the model four copies of the same picture. Each
  picture is hundreds of tokens of reading on a Pixel 5. The `[wake] frames at …` line now ends with
  `sameScene=K`.
- **Camera watches (iPhone).** The watch feed read the newest frame's picture vector every 2 s whatever it
  showed (EmbeddingGemma, seconds a frame). It now skips a frame of the same scene as the one read last.
  A still scene is still read every 10 s. LiveCamera.swift hands each frame its 16 × 12 brightness grid,
  which the keyframe check already computed, so it is computed once a frame. Logged once a minute as
  `[watch-feed] 60 s: fed N, same scene skipped M`.
- **Rates for a phone run (Android).** Once a minute, while frames come in, a `[camera-meter]` line gives:
  - frames per second at each stage: camera, kept, and picture encoder;
  - the picture encoder's busy share and average ms;
  - kept frames that were not encoded because they were unchanged;
  - question frames asked and the same-scene ones skipped;
  - the video encoder's real output fps against its target, and kbit/s;
  - the process's CPU as a share of one core.

  The line is made from the frame path itself: no timer, and no line with the camera off.

- **No idle background work.** Nothing new runs while no frames come. The iPhone feed's 2 s timer is the
  one that was there, and it runs only while a watch runs with Live on.

Rows (Pixel 5 for Android; any iPhone with the picture model for the iPhone rows). Read the phone's log
for the `SidekickCapture` tag on Android; the Xcode console on iPhone.

1. **[DEVICE: Pixel 5]** Turn Live on and point the phone at a still desk for 3 minutes, then walk around
   a room for 3 minutes. Pass: a `[camera-meter]` line about every 60 s. Write down camera fps, kept fps,
   picture encoder fps, busy %, avg ms, video fps against its target, kbit/s and cpu % for both scenes.
   On the desk, "unchanged not encoded" is above 0 and the encoder's busy % is lower than walking.
2. **[DEVICE: Pixel 5]** With Live on the still desk, say "Hey Sidekick, what do you see?". Pass: the
   `[wake] frames at … sameScene=K` line has K above 0 and n under 4, the answer is right, and the answer
   starts sooner than on main for the same scene (write down both times from the `[latency]` lines).
3. **[DEVICE: Pixel 5]** Same, but move a cup into view while asking. Pass: sameScene is 0 or small, and
   the answer mentions the cup.
4. **[DEVICE: iPhone]** Live on, say "tell me when you see a cup", and keep the phone still on a desk with
   no cup for 2 minutes. Pass: `[watch-feed] 60 s: fed 6, same scene skipped 24` or similar (about one read
   in 10 s, not one in 2 s). Then put a cup in view: it is said within a few seconds.
5. **[DEVICE: Pixel 5]** Turn Live off and leave the app in the background for 5 minutes. Pass: no
   `[camera-meter]` or `[watch-feed]` lines meanwhile.
