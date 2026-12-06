# Retest: the live camera on iPhone (`feat/surface-ios-live-camera`)

Nothing here was tried on a real iPhone. The Swift was compiled by CI (`ios-build`) only; the camera
itself has never run. Needs an iPhone build (TestFlight or the simulator build cannot show a camera).

## What changed

- iPhone: the camera view on the Ask screen has a **Live** switch. With it on, Sidekick sees what
  the camera sees while the app is open, answers "what do you see?" from it, and can watch for
  something ("tell me when you see a red car").
- Limits, which the app also says: it sees only while Sidekick is on the screen; nothing is
  recorded; what it saw is not kept as a memory; on iPhones with little memory watches are refused.
- Android: unchanged.

## Steps (iPhone)

1. **[DEVICE: iPhone]** Ask screen → camera button → switch **Live** on. Allow the camera if asked.
   Pass: a red dot by "Live", the picture keeps updating (about once a second), no shutter button.
2. **[DEVICE: iPhone]** Point at something and ask "what do you see?".
   Pass: the answer describes what the camera sees now, without a photo being taken.
3. **[DEVICE: iPhone]** Type "camera off", then "camera on".
   Pass: Live goes off, then the reply "Camera on. It sees while Sidekick is open; nothing is recorded."
4. **[DEVICE: iPhone]** With Live on, ask "tell me when you see a cup", then show it a cup.
   Pass: the reply ends "On iPhone I can only watch while Sidekick is open on the screen.", and a
   notice arrives within a few seconds of the cup being in view. On an iPhone with little memory the
   reply is instead "This iPhone has too little memory to watch with the camera while I answer…":
   that is the designed result there.
5. **[DEVICE: iPhone]** Leave the app for 10 seconds and come back, then ask "what do you see?".
   Pass: the picture resumes by itself; the answer is about what is in front of the camera now, not
   what was there before leaving. While away, the green camera dot in the status bar is off.
6. **[DEVICE: iPhone]** Switch Live off.
   Pass: the normal preview and the shutter button are back; a photo can be taken.
7. **[DEVICE: iPhone]** Settings → Camera.
   Pass: text that says the live camera works while Sidekick is open and nothing is recorded.
8. **[DEVICE: iPhone]** Ask "can you watch with the camera in the background?".
   Pass: it says it cannot, in one sentence, and does not mention other phones.

## What to look for if it fails

- Black picture or no frames after switching Live on: the preview and the live camera may be holding
  the camera at once. Note whether it recovers after closing and reopening the camera view.
- Sideways or upside-down picture in the answer or the Live view (front or back lens).
- Log line `[camera] watch frame not read: …` means a frame could not be read for a watch.
