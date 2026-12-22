# Retest: fix/phone-misroute

Why plain requests went to the camera on the Pixel 5 (22 Dec) and an old picture was opened: for two
hours after any answer about a picture, in a new chat too, the sorter was told the live camera was
on. Steps 1 and 2 test that cause on the phone against the other suspect (saved prompt memory left
from an older build). Steps 3 to 8 test the fix.

Take the phone's lock first (`scripts/phone-lock.sh take <your-name>`).
Log: `adb logcat -v time ReactNativeJS:I SidekickLlm:I '*:S'`. Keep the app's data (update with
`adb install -r`, never uninstall).

## Cause (on an older build, 9a171d45 or 9ff50182, before updating)

1. **[DEVICE: Pixel 5, older build]** Share any photo into Sidekick and ask "What is in this photo?".
   Start a new chat. Ask "the small writing on my phone is hard to read".
   Expected if the cause is right: `[view] kept 1 pictures (answer)`, then `[decide] do:look (look) …`.
2. **[DEVICE: same phone, same build, straight after step 1]** Turn Off the record on (kept pictures
   are ignored while it is on; the saved prompt memory is the same). New chat, the same question.
   Then turn it off, new chat, the same question again.
   Expected if the cause is right: no `do:look` while it is on, `do:look` again once it is off. If it
   says `do:look` in both, the kept picture is not the whole cause: send the log, and do steps 3 to
   8 all the same.

## Fix (this branch's build, installed over the older one)

3. **[DEVICE: Pixel 5, first open after the update]** Open the app and wait for the first answer.
   Pass: a saved prompt memory that is loaded has a line before it, `saved prompt memory check: N
chars (…) unsealed in M ms` the first time an older build's file is read, `ok` at later opens. A
   line that says `mismatch` ends `discarded and read again`, and the prompt is then read in.
   Note M for the longest prompt (about 15,000 characters): it adds to the first open.
4. **[DEVICE: Pixel 5]** Step 1 again (photo, question, new chat), then one after another: a complaint
   about small print, a question in Spanish or German about a door code, how to clean glasses,
   "forget" something saved, and that you have lost the car.
   Pass for each: `[decide] state:` has `picture kept`, the pick is not `do:look`, `do:look_now` or
   `do:last_photo`, and no answer describes the photo.
5. **[DEVICE: Pixel 5]** Share a photo, ask what it shows, then ask a follow-up about it in the same
   chat ("what colour is it?"). Pass: the answer is about that photo.
6. **[DEVICE: Pixel 5]** Live camera on for 20 s, stop it, ask within a minute what was in front of
   you. Pass: the answer is about the last view. More than 5 minutes later, in a new chat, ask what
   is in front of you now. Pass: it says the camera is off and describes no older picture.
7. **[DEVICE: Pixel 5]** Ask what you last photographed. Pass: `do:last_photo`, with no `not seen` in
   the line, and the newest photo is used.
8. **[DEVICE: Pixel 5]** For any request sorted wrongly in use: send its `[decide]` line and the
   `[decide] state:` line under it.

Not changed here: snooze, mute and "what did I miss" requests. They are sorted the same way in the
bench with no app state, so this fix does not move them.
