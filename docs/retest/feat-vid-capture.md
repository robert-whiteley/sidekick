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

1. **[DEVICE: wake word with the video in front of the lens]** Live camera on, Listen on, the phone on a stand facing a screen with the test video (M2). Say
   "hey sidekick, what is this?" while sign 2 is up, then let the video move on before the answer
   comes. [L6, wake frames]
   Pass: the answer is about sign 2, not what followed. Log: `[wake] mark at T, frames=N` with N at
   least 2, then `[wake] frames at T n=3 from=ring`.
2. **[DEVICE: latency on the Pixel with Listen]** Same, with Listen and the live camera both on, ask the L1 sign question. [L7]
   Pass: done within about 28 s (it was 55 s). Compare with the live camera only (22 s) and with
   both off. While it runs, `adb logcat -s SidekickCapture` shows `journaled N frames` stopping
   from the wake mark to the end of the answer, then starting again.
3. **[DEVICE: walking with the phone, real motion blur]** Walk with the phone in hand for two minutes, then look at `[sampler] kept=K dropped=D
reason=repeat:R,blurred:B` (one line a minute). Pass: `blurred` is more than 0 while walking;
   the kept pictures in the Timeline are sharp ones. [S4 on the 30 min locked run: the journal
   count grows steadily, no stall]
4. **[DEVICE: the mic button and the Pixel's CPU]** Press the mic button, ask nothing, wait two minutes. Pass: frames are embedded again by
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

## Not done in this branch (see the PR)

- iPhone ring buffer and foreground keyframes (needs #224 merged and an iPhone) [P1, P2, P3].
- USB format fallbacks beyond MJPEG/YUYV, 1080p, a second USB camera [S2].
- Lens list in Settings and choosing a physical lens [S1, S3] and clip stitching.
