# Phone retest: full camera control

Branch `feat/camera-control`. Nothing here was tried on a real phone, and neither the Kotlin nor
the Swift was compiled or run on a device here. The riskiest part is how Android reaches the
preview's camera (step 2): if it fails, lenses, zoom below 1×, tap to focus and brightness do
nothing and the rest still works. Please send back `adb logcat | grep -E "SidekickCamera|\[camera\]"`.

Open the camera on the Ask screen (camera button) for each step.

## Buttons and fingers

1. **[DEVICE: the real lenses]** The preview shows: flip and light (bottom left), flash, self-timer and video (down the right
   side), and zoom buttons above the shutter where the phone has more than one back lens.
2. **[DEVICE: the real lenses]** Zoom buttons: "Wide" shows a wider view (Android: zoom under 1×; iPhone: the ultra-wide
   camera), "1×" the main one, "Tele" the telephoto where the phone has one. A phone with one
   back lens shows "1×" and "2×". Say which buttons appear and whether each view changes.
3. **[DEVICE: pinch zoom on the real camera]** Pinch with two fingers: the zoom follows smoothly and its number shows above the shutter.
4. **[DEVICE: tap to focus on the real camera]** Tap the picture: a square shows where, and focus and brightness settle on that spot.
5. **[DEVICE: the camera's torch]** Light button: the torch comes on and stays on while the camera is open; closing the camera
   puts it out.
6. **[DEVICE: the camera flash in a dark room]** Flash button steps off → when dark → on; take a photo in a dark room with it on.
7. **[EMU]** Self-timer button steps off → 3 → 10 seconds; the shutter then counts down on the picture.
8. **[EMU]** Video button, then the shutter: it films (the shutter turns red), a second tap ends it, and
   it ends by itself after 10 seconds. The clip waits in the message box as a file; send it with
   "what happens in this?". Expect an answer from its pictures and what was said. Refuse the
   microphone once: the clip is filmed without sound.
9. **[EMU]** Flip: the front camera; the light button and zoom buttons go.
10. **[DEVICE: the real camera's full-size photo]** Take a photo and check its size (Files, or attach and ask about something small): it should
    be the camera's full size, not a small preview picture.

## By asking (type or say)

1. **[DEVICE: the real lenses]** "Switch to the wide camera" → "Using the wide camera." and the preview changes.
2. **[EMU]** "Zoom in 3x" → "Zoom 3×."; "zoom out" halves it; "reset the zoom" → 1×.
3. **[EMU]** "Use the telephoto lens" on a phone without one → "This phone gives apps no telephoto camera."
4. **[DEVICE: the real lenses]** "Use the macro lens" → the wide camera with a line saying why, or "Move closer…".
5. **[DEVICE: the camera's torch]** "Turn the torch on" with the camera open → the camera's light. With the camera closed → the
   phone's torch as before.
6. **[EMU]** "Turn the flash off", "make the picture brighter", "set the self-timer to 5 seconds".
7. **[EMU]** "Take a photo" with the camera closed: it opens, takes the photo, and the photo waits in the
   message box. "Take a picture in ten seconds": counts down first. "Film a 5 second video".
8. **[DEVICE: the real lenses and torch]** All in one: "Switch to the wide camera, turn the torch on and take a photo". Expect three
   lines and a photo taken through the wide lens with the light on.
9. **[EMU]** "Use the selfie camera" then "flip the camera".

## Live camera (Android)

1. **[DEVICE: the real lenses]** Choose "Wide" (or zoom to 2×) in the Ask camera, then switch Live memory on: the live
   picture is filmed through the same lens and zoom.
2. **[EMU]** Settings › Camera & audio › Phone camera still switches front and back.

## iPhone

Lenses use expo-camera's own lens choice; zoom, focus and brightness are set on the camera
through the module (`AskCamera.swift`). Say if the build fails there, and whether zoom from the
module moves the preview (if it does not, pinch and "zoom in" will do nothing on iPhone).
