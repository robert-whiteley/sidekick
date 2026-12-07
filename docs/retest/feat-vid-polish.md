# Retest: live video, phase 4 (`feat/vid-polish`)

Nothing here was tried on a real phone. The Android parts ran on the cloud emulator's video flows
(`android-emu.yml`, rows V26, V27, LP1 and LP2 below); the iPhone Swift was compiled by CI only, and
its camera has never run.

## What changed

- **Recap with pictures**: "recap my day" (a recap with no topic) gets the live camera's scenes in
  its words and shows a strip of up to 6 pictures of the moments under the answer.
- **A camera watch ends with a clip**: the "I can see … now" card carries a clip from a few seconds
  before the sighting (Android, while video is kept), or the frame itself (iPhone, or video gone).
- **Low-power camera** (Settings › Camera, Android): 480p video at about 0.27 GB an hour, at most
  one frame looked at a second, a smaller analysis picture. Also by asking: "turn on the low-power
  camera". Keep-period estimates follow it.
- **Speed and heading**: with location memory on, a camera answer knows how the phone was moving
  then ("about 5 km/h, heading north").
- **iPhone**: what the live camera saw while Sidekick was open is kept as memories (a keyframe and a
  small picture when the view changes, or once a minute), read for text and given a vector while
  idle. Still nothing while the app is closed, and no video.
- **Detector spike S2**: measured, no-go (`docs/BENCH.md`); nothing changes in the app.

## Steps (Android, Pixel 5)

1. **[DEVICE]** Live camera on, walk a room for 5 minutes (several different views), put the phone
   on the charger for 10 minutes (scenes are built there), then ask "recap my day".
   Pass: the answer mentions what was seen, and a row of pictures (up to 6, oldest first) sits under
   it; tapping one opens it. Log: `[recap] pictures=N scenes=M` with N ≥ 1.
2. **[DEVICE]** "Tell me when you see a cup", then show the camera a cup.
   Pass: the "I can see a cup now" card plays a clip that starts a few seconds before the cup came
   into view (or shows the pictures, with the note, if the video is gone). Log:
   `[watch] seen confirmed=1 clip=video`.
3. **[DEVICE]** Settings › Camera › Low-power camera on (or say "turn on the low-power camera"),
   camera on for 30 minutes, then Settings › Storage.
   Pass: logcat `camera source phone: sample 1.0 fps, video 10 fps 480p 600 kbit/s, low power`;
   the video for those 30 minutes is about 0.13 GB (0.27 GB an hour); the keep estimates beside
   "Keep video for" are about half of what they were. Turn it off again: the next start logs 720p.
4. **[DEVICE]** Location memory on, walk outside for 3 minutes with the camera on, then ask "what
   did I see a minute ago?".
   Pass: the answer can say you were walking (the prompt held "Phone moving then: about N km/h");
   with location off nothing about moving is said.

## Steps (iPhone)

5. **[DEVICE: iPhone]** Ask screen → camera → Live on (the hint reads "Sees and remembers while
   Sidekick is open."). Show it three different things for 20 s each, then switch Live off and wait
   a minute. Ask "what did I see a few minutes ago?".
   Pass: the answer describes one of them with its time; Memory → Timeline shows frames from then.
6. **[DEVICE: iPhone]** Turn Off the record on, Live on for a minute, Off the record off.
   Pass: no frames from that minute in the Timeline.
7. **[DEVICE: iPhone]** Settings › Camera.
   Pass: the text says nothing is recorded while Sidekick is closed and there is no video, and that
   what the camera saw while open is kept as pictures.
