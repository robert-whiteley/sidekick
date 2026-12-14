# Phone retest: the volume key as the camera shutter

Branch `claude/native-gaps-1214`. With the full-screen camera open and ready, a press of either
volume key takes the shot (a photo, or starts or stops filming in video mode, as the shutter
does). The key is taken only then: with the camera closed, or while a photo waits for Use photo or
Retake, the volume keys change the volume as always, and the volume bar does not show for a press
that took a shot. Needs a new store build (native change on both phones).

How it works. Android: `plugins/with-volume-shutter.js` makes MainActivity offer each key to
`VolumeShutter.kt`, which takes a volume key only while the camera screen has switched it on
(`__tests__/with-volume-shutter-test.ts`, `VolumeShutterTest.kt`). iPhone: Apple's camera-button
API (`AVCaptureEventInteraction`, iOS 17.2 and later), the approach App Review accepts for camera
apps; on iOS 16.4 to 17.1 the output volume is watched instead, so a press at the end of the
volume range cannot be seen. Nothing hides the system volume bar or moves the volume slider.

| #   | Do                                                                                              | Pass                                                                                                                          | Where                                           |
| --- | ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| 1   | Emulator flow `camera_volume`: open the camera, set the 10 s self-timer, send KEYCODE_VOLUME_UP | The countdown starts at the key (the emulator has no camera to take a picture); with the camera closed the key shoots nothing | **[EMU]**                                       |
| 2   | Android phone: open the camera, press volume up, then volume down                               | Each press takes one photo (a held key takes one); no volume bar; the volume is unchanged                                     | **[DEVICE: an Android phone with volume keys]** |
| 3   | Android phone: close the camera, press volume up                                                | The volume changes as usual in Sidekick and in any other screen                                                               | **[DEVICE: an Android phone with volume keys]** |
| 4   | iPhone (iOS 17.2 or later): open the camera, press a volume button                              | A photo is taken; the system volume bar does not show and the volume does not change                                          | **[DEVICE: an iPhone on iOS 17.2 or later]**    |
| 5   | iPhone: close the camera, press a volume button                                                 | The volume changes as usual                                                                                                   | **[DEVICE: an iPhone]**                         |

Result 14 Dec 2026 (Pixel 5, replay debug fb8d947f):

- Row 2: **FAIL**. Camera open, volume up then down: the system volume panel showed and the volume changed, no photo. The camera is a Modal, a window of its own, whose keys never reach the MainActivity hook. Fix: robert-whiteley/sidekick#514 (recheck on its build).
- Row 3: **PASS**. Camera closed: volume up and down went to the system volume as usual (volume panel shown).
- Rows 1, 4, 5: not run here (emulator, iPhone).

Result 14 Dec 2026 (Pixel 5, replay debug of robert-whiteley/sidekick#514, main e43bc1b7 + the fix): row 2 **PASS**. Camera open: volume up took a photo (Use photo / Retake shown), and after Retake, volume down took one. No volume panel and no volume change for either. While the photo waited for Use photo, the key changed the volume, as designed.
