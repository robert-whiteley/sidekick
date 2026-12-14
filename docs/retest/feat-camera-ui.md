# Phone retest: the full-screen camera, laid out as a camera app

Branch `claude/camera-ui-1210`. The camera button on the Ask screen opens the camera full screen:
preview edge to edge; top bar with close at the left and the toggles (flash, self-timer, light,
grid) as round icon buttons; bottom with the zoom pill (0.5×, 1×, 2×), the Photo and Video modes
(swipe them), then the shutter row: gallery at the left, the large shutter in the middle, flip at
the right. Nothing is a row of text buttons. The same class of check was applied to the photo and
video viewer (moment player), the Erase screen, the crop screen and the Live camera view.

The layout, the gesture logic, the labels and the review step run in jest
(`__tests__/camera-ui-test.tsx`) and on the emulator (flow `camera_ui`, screenshots
`camera_ui_*.png`). A real camera and real fingers are needed for the rest. The volume key as shutter
is built (feat-camera-volume-shutter.md).

## Layout and buttons

1. **[EMU]** Open the camera: close at the top left, flash, self-timer, light and grid at the top
   right, each a translucent round button with its own label; gallery, shutter, flip along the
   bottom with space between them and the Photo and Video words above the shutter.
2. **[DEVICE: the real lenses]** The zoom pill floats above the Photo and Video words with a clear gap, shows 0.5×, 1× and 2×
   (or the telephoto) as the phone has them, and the one in use is lit. Tap each: the view changes.
3. **[EMU]** Grid lines button: thirds lines appear and go; the button shows it is on.
4. **[EMU]** Video mode (tap the word, or swipe the row left): the shutter turns red and says Start
   filming; filming shows a clock at the top and hides the other buttons; a second tap stops.
5. **[EMU]** Shutter: the photo is shown full screen with Retake (left) and Use photo (right).
   Retake returns to the preview; Use photo puts it in the message box and closes the camera.
6. **[EMU]** The gallery button closes the camera and opens the file picker; the pick waits in the
   message box.
7. **[DEVICE: haptics]** A short tick when the photo is taken (Settings: haptics on).

## Gestures

1. **[DEVICE: pinch on the real camera]** Two fingers apart and together: the zoom follows
   smoothly, never past the lens limits, the pill shows the live number.
2. **[DEVICE: tap to focus on the real camera]** Tap the picture: a square shows where, focus and
   brightness settle; a brightness slider with a sun appears beside it; drag it up and down to
   brighten or darken; it goes after a few seconds.
3. **[DEVICE: front and back cameras]** Double tap the picture: the camera flips; the same as the
   flip button. The light button and the zoom pill go on the front camera.
4. **[DEVICE: the camera flash in a dark room]** Flash button steps off, when dark, on.
5. **[DEVICE: video with sound]** Video: the clock counts while filming, the clip ends by itself
   after 10 seconds and waits in the message box.
6. **[DEVICE: a screen reader]** TalkBack or VoiceOver reads every button by its label, the
   shutter says what it does in each mode, and the brightness slider adjusts with swipe up and down.

## The other viewers

1. **[EMU]** Erase (open from a photo): Undo is a round icon button at the left, Erase fills the
   rest of the row.
2. **[DEVICE: stored video]** Open a moment in full screen: time at the left, then history,
   share, save and folder as round icon buttons; nothing touches the close button.
3. **[EMU]** Crop a screenshot: close at the top left, a round tick at the bottom.
4. **[DEVICE: Live camera]** Live camera on: the close button is at the top left of the view with the
   Live label beside it; the status pill at the bottom is clear of both.
