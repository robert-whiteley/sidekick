# Retest: a follow-up after the camera stops (fix/camera-follow-up)

Not tried on a phone. Watch `adb logcat -s ReactNativeJS SidekickLlm`.

## 1. Hint after the feed stops

1. **[EMU]** Turn the live camera on, point it at a sign, ask "What am I looking at?" Pass: an answer.
2. **[EMU]** Stop the live camera. Ask by typing: "It was a sign, what does it say?" Pass: answered from the picture, not "Phone search is off". Log: `[view] kept N pictures`.
3. **[EMU]** Ask "look again". Pass: it looks at the same picture.

## 2. Remember photos off

1. **[EMU]** Turn Remember photos off, repeat 1, then ask "show that photo again". Pass: the kept picture is used.

## 3. Off the record

1. **[EMU]** Turn Off the record on, run the camera, stop it. Pass: no `[view] kept` line; the follow-up says there is no picture.

## 4. A new feed forgets

1. **[EMU]** After 1, start the camera again. Pass: the old picture is no longer used for a follow-up.

## 5. Phone search on

1. **[EMU]** Allow Phone search and repeat 1. Pass: the same answer from the kept picture, no gallery search for a sign.
