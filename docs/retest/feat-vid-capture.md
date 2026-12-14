# Retest: live video, Area A, capture (`feat/vid-capture`)

Nothing here was tried on a phone. The Kotlin was checked by unit tests on the JVM (`SamplerTest`,
`CaptureLogicTest`) and compiled by CI; the camera, the listening loop and the models never ran
together in this session. Plan test numbers (live-video-plan.md section 10) are in brackets.

## What changed (Android; iPhone is unchanged, see the end)

- **The frames of a question are the ones from when it was asked.** The listening loop marks the
  time the wake word is heard (or the mic button is pressed). A ring of the last 30 s of frames
  (768 px, in memory, at most 8 MB) feeds `cameraFramesAt(atMs, n)`, which gives about `n` frames
  from 1.5 s before to 6 s after the mark. New JS entry points: `framesForQuestion(n, atMs)` and
  `recentFrames(from, to, n)` in `src/engine/live-camera.ts` (the answer code uses them).
- **Slow questions with Listen and the live camera on.** The 55 s (router 42 s) of the 26 Nov check
  had two causes in the camera: a batch of four frame vectors started just before the question
  (6 s each cool, over a minute each hot) and the text check (1 to 3 s of CPU every 2 s) that kept
  running during the answer. Now, from the wake word until the answer is done, neither runs; vectors
  are made one at a time on a background-priority thread and the hold is looked at between frames.
- **Better kept frames.** Within each 2 s window the sharpest frame is kept (a frame blurred by
  walking never wins when a sharp one is near); a wake mark keeps a frame even for a repeat scene.
- **Journal lines of version 2** add a 320 px small picture and `sharp`, `dark`, `motion`, `src`,
  `lens`, `wake`. Old readers ignore them.

## Steps (Pixel 5)

1. **[DEVICE: wake word with the video in front of the lens]** Result 7 Dec 2026 (Pixel 5): **FAIL**. "Hey Sidekick, what is this?" while sign 2 was up: the wake word was not heard (laptop speaker, 1 try). In the same session, wake marks were right when heard (`[wake] mark ... frames=3 to 6`, then `frames ... n=3 from=ring`), but every wake question was ignored (see step 2). Live camera on, Listen on, the phone on a stand facing a screen with the test video (M2). Say
   "hey sidekick, what is this?" while sign 2 is up, then let the video move on before the answer
   comes. [L6, wake frames]
   Pass: the answer is about sign 2, not what followed. Log: `[wake] mark at T, frames=N` with N at
   least 2, then `[wake] frames at T n=3 from=ring`.
2. **[DEVICE: latency on the Pixel with Listen]** Result 7 Dec 2026 (Pixel 5): **FAIL**. Right answer now (build d00fc85, typed 3 of 3, spoken 2 of 2 heard), but slow: about 39 to 48 s, against at most about 28 s. On the old build the fast frame vectors also stopped after the camera restarted itself at 2 fps (35 min of `0 fast`) until Live was switched off and on. Same, with Listen and the live camera both on, ask the L1 sign question. [L7]
   Pass: done within about 28 s (it was 55 s). Compare with the live camera only (22 s) and with
   both off. While it runs, `adb logcat -s SidekickCapture` shows `journaled N frames` stopping
   from the wake mark to the end of the answer, then starting again.
3. **[DEVICE: walking with the phone, real motion blur]** Walk with the phone in hand for two minutes, then look at `[sampler] kept=K dropped=D
reason=repeat:R,blurred:B` (one line a minute). Pass: `blurred` is more than 0 while walking;
   the kept pictures in the Timeline are sharp ones. [S4 on the 30 min locked run: the journal
   count grows steadily, no stall]
4. **[DEVICE: the mic button and the Pixel's CPU]** Result 7 Dec 2026 (Pixel 5): **PASS**. Live on, laptop video in front, mic button tapped with nothing said (it listened, then stopped by itself). While the mic was on, journal lines read "1 frames (0 embedded, 1 fast)". Afterwards "journaled 1 frames (1 embedded, 1 fast)" came back by itself at 81018 and 81128. Some later lines still show 0 big-vector embeds while the background budget is used up, but nothing stays held. Press the mic button, ask nothing, wait two minutes. Pass: frames are embedded again by
   themselves (`journaled N frames (N embedded)` returns) and the Timeline fills; nothing stays held.
5. **[EMU]** Ask something, then another question straight away. Pass: after the second answer the held
   work resumes; Settings, Storage shows the small pictures as part of the camera's bytes.
6. **[DEVICE: covering the real lens]** Cover the camera lens for 10 s with Live on. Pass: the journal lines for those frames have
   `dark` near 1 (`adb shell run-as` the journal, or the Timeline's frames are black); [S6, wording in
   answers is Area D].

## What to look for if it fails

- `[wake] mark ... frames=0` with the camera on: the ring is empty because the camera has not
  delivered a frame yet, or the listening loop and the camera are in different processes.
- Questions slow as before: look for `journaled` lines during the answer. Any means the hold did not
  reach the camera (`cameraHold` / the wake mark).
- Frames missing in the Timeline after a question: the hold ends with the answer or after 90 s;
  if frames stay `pending`, `adb logcat -s SidekickCapture` shows why embedding did not resume.

## Clips, lenses and USB (second PR)

7. **[DEVICE: the video in front of the real lens]** With the soak or walk video playing in front of the camera for two minutes, then from a
   debug console or the answer code call `clipBetween(from, to)` for the permit sign's seconds.
   [R2, F]
   Pass: a file that starts at most 3 s (one segment) before `from - 4 s`, plays from `offsetMs`
   through `to + 2 s`, and plays in the gallery. Log: `[clip] N segments, play ... partial=false`.
   For a span older than the keep period it returns `partial=true` or null, not a broken file.
8. **[DEVICE: the real lenses]** Call `cameraLenses()` (it is in `src/engine/live-camera.ts`). [S1]
   Pass: back and front; wide where the phone shows it to apps (a Pixel 5 reports its ultra-wide);
   a lens the phone keeps to itself is not listed, which is the designed result.
9. **[EMU]** Settings, Storage: the camera numbers now include `videoRecordedMs` and `hevcEncoder`.
   After an hour of filming `videoBytes / videoRecordedMs` is this phone's bytes per hour; it
   should be near 0.5 GB per hour at the default 720p. [T4]
10. **[DEVICE: a USB camera]** USB camera, asked for 1080p (`usbCameraMode`), on a cable or camera that cannot carry it.
    Pass: after 8 s of no picture the log says `no picture yet: trying the next mode` and the
    picture comes back at 720p, not the phone camera. [S2]

11. **[DEVICE: a real lens against the laptop]** Phone on a stand facing the laptop, Live on. Compare a frame in the Timeline with the Camera
    app at 1x. Pass: the same whole scene (4:3, nothing cut off top and bottom). A "what does this
    sign say" look uses the sharpest frame of the last 5 s, not the newest. Moire from a screen is the
    camera's, not fixable here. [L1, L8]
12. **[DEVICE: 10 minutes of filming off the charger]** Film for 10 minutes with video playing, off the charger. Pass: `adb logcat -s SidekickCapture`
    shows `journaled N frames (N embedded) in T ms` with gaps of about T between runs, and the
    embed threads use well under a core on average (was 4 threads at 47 to 58 s a minute each);
    the "phone is hot" notice comes later than 5 minutes.

## Not done in this branch (see the PR)

- iPhone ring buffer and foreground keyframes: needs #224 merged and an iPhone [P1, P2, P3].
- Choosing a lens in Settings and the lens in force at the wake time [S1, S3]: PR 227 owns the
  lens setting; this branch lists the lenses and writes the lens on each frame.
- A second USB camera, H.264 UVC payloads (the camera library cannot hand them over).

Result 14 Dec 2026 (Pixel 5, replay debug of main 086628c3, real back lens aimed at the laptop screen): the real-lens hardware rows. Tap-to-focus (step 2 of feat-camera-ui): a tap on the camera view showed the focus square and brightness slider and `startFocusAndMetering: updating 3A regions & triggering AF` (it then timed out `unsuccessful after 5000 ms` on the 0.5× lens). Zoom chips 0.5×/1×/2×: 2× closer, 1× wider (PASS). Flip (step 3): the front camera showed the room, flash and torch hid, flipping back restored the laptop view (PASS). Pinch: not possible over adb (one finger). Live (step 11, short): Seeing on with the back lens for 70 s: `[frames] drained 6, 6 with a fast vector`, "Live memory. Back camera" shown; the Timeline-to-camera comparison was not made. Phone was warm ("Slowed down: the phone is warm", thermal status 1–2).
