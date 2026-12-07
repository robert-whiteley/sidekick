# Phone retest: full camera control

Branch `feat/camera-control`. Nothing here was tried on a real phone, and neither the Kotlin nor
the Swift was compiled or run on a device here. The riskiest part is how Android reaches the
preview's camera (step 2): if it fails, lenses, zoom below 1×, tap to focus and brightness do
nothing and the rest still works. Please send back `adb logcat | grep -E "SidekickCamera|\[camera\]"`.

Open the camera on the Ask screen (camera button) for each step.

## Buttons and fingers

1. **[DEVICE: the real lenses]** Result 7 Dec 2026 (Pixel 5): **PASS**. Flip and Light at the bottom left; flash, self-timer and video down the right; Wide, 1× and 2× above the shutter. With Listen's panel open the preview is short and the Live memory card covers the zoom buttons' upper half (a tap there can land on the panel below). The preview shows: flip and light (bottom left), flash, self-timer and video (down the right
   side), and zoom buttons above the shutter where the phone has more than one back lens.
2. **[DEVICE: the real lenses]** Result 7 Dec 2026 (Pixel 5): **PASS**. Wide, 1×, 2× shown. Wide gives the ultra-wide view (much wider), 2× a closer view, 1× back to the main one. While on Wide, the 2× button is hidden. Zoom buttons: "Wide" shows a wider view (Android: zoom under 1×; iPhone: the ultra-wide
   camera), "1×" the main one, "Tele" the telephoto where the phone has one. A phone with one
   back lens shows "1×" and "2×". Say which buttons appear and whether each view changes.
3. **[DEVICE: pinch zoom on the real camera]** Result 7 Dec 2026 (Pixel 5): **NEEDS A PERSON**. A two-finger gesture; adb input sends one finger only. Pinch with two fingers: the zoom follows smoothly and its number shows above the shutter.
4. **[DEVICE: tap to focus on the real camera]** Result 7 Dec 2026 (Pixel 5): **NEEDS A PERSON**. Focus and brightness settling has to be judged by eye on the real scene. Tap the picture: a square shows where, and focus and brightness settle on that spot.
5. **[DEVICE: the camera's torch]** Result 7 Dec 2026 (Pixel 5): **PASS**. Light button: the camera's flash mode went to TORCH and the button lit; after the photo the camera closed (camera service DISCONNECT) and the light went out. Light button: the torch comes on and stays on while the camera is open; closing the camera
   puts it out.
6. **[DEVICE: the camera flash in a dark room]** Result 7 Dec 2026 (Pixel 5): **NEEDS A PERSON**. Needs a dark room. Flash button steps off → when dark → on; take a photo in a dark room with it on.
7. **[EMU]** Self-timer button steps off → 3 → 10 seconds; the shutter then counts down on the picture.
8. **[EMU]** Video button, then the shutter: it films (the shutter turns red), a second tap ends it, and
   it ends by itself after 10 seconds. The clip waits in the message box as a file; send it with
   "what happens in this?". Expect an answer from its pictures and what was said. Refuse the
   microphone once: the clip is filmed without sound.
9. **[EMU]** Flip: the front camera; the light button and zoom buttons go.
10. **[DEVICE: the real camera's full-size photo]** Result 7 Dec 2026 (Pixel 5): **PASS**. 3024 × 4032 JPEG, 2.9 MB: the camera's full size. Take a photo and check its size (Files, or attach and ask about something small): it should
    be the camera's full size, not a small preview picture.

## By asking (type or say)

1. **[DEVICE: the real lenses]** Result 7 Dec 2026 (Pixel 5): **PARTIAL**. Typed with the camera closed: `camera_setting lens=wide`, reply "Using the wide camera." The preview change was not seen because the camera was closed. "Switch to the wide camera" → "Using the wide camera." and the preview changes.
2. **[EMU]** "Zoom in 3x" → "Zoom 3×."; "zoom out" halves it; "reset the zoom" → 1×.
3. **[EMU]** "Use the telephoto lens" on a phone without one → "This phone gives apps no telephoto camera."
4. **[DEVICE: the real lenses]** Result 7 Dec 2026 (Pixel 5): **PASS**. "No separate macro camera here: using the wide camera, which focuses closest." "Use the macro lens" → the wide camera with a line saying why, or "Move closer…".
5. **[DEVICE: the camera's torch]** Result 7 Dec 2026 (Pixel 5): **PASS**. Camera open: the camera's Light came on (button checked). Camera closed: "Torch on." (phone torch). Both asked for approval first; decide took 2 to 14 s. "Turn the torch on" with the camera open → the camera's light. With the camera closed → the
   phone's torch as before.
6. **[EMU]** "Turn the flash off", "make the picture brighter", "set the self-timer to 5 seconds".
7. **[EMU]** "Take a photo" with the camera closed: it opens, takes the photo, and the photo waits in the
   message box. "Take a picture in ten seconds": counts down first. "Film a 5 second video".
8. **[DEVICE: the real lenses and torch]** Result 7 Dec 2026 (Pixel 5): **PARTIAL**. Split into 3 parts (`camera_setting lens=wide`, `phone_setting torch on`, `camera`), but slow: `[multi] 3 part(s) in 51888 ms`, then decides of 13.6, 32.2 and 12.6 s. That the photo was taken through the wide lens with the light on was not confirmed. All in one: "Switch to the wide camera, turn the torch on and take a photo". Expect three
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
