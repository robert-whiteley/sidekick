# Retest: answer media cards (feat/vid-media)

Nothing here was tried on a real phone. Android and iPhone get the photo, strip and link cards;
clips need the camera's stored video, which only Android records (the iPhone shows photos and
link timestamps, plan 9 F item 8). Plan test numbers covered are in brackets.

Setup: Live camera on, Listen on, the SK-WALK-01 video on the laptop in front of the phone (plan
10.2 and 10.3, M2), played once through, then wait 2 minutes.

1. **[CLOUD: video_walk]** Ask "When did I see the permit sign?" [R1]
   Pass: the answer shows a picture of the sign with a line above it like "14:32" (today), "14:32,
   Kitchen" when the place is known, and the player opens in about a second.
2. **[EMU]** Ask "Show me the video of the permit sign." [R2, F phone test "clip starts within 3 s before"]
   Pass: a clip card; it opens 3 s before the sign came up, plays through to 3 s after it went
   away, then pauses by itself. Pressing play carries on past the end.
3. **[EMU]** If the answer has other candidates, tap "Not this one".
   Pass: the next picture shows at once with its own time. No new question runs (no `[ask]`
   line in the log). The button goes away when none are left.
4. **[EMU]** Tap "Delete this moment", then Keep it, then again and Delete.
   Pass: a confirmation first; after Delete the card says "Deleted that moment." and asking for it
   again finds nothing at that time.
5. **[EMU]** Set Keep video to its smallest, wait for the video of the first sign to be cleared (or use the
   2 h soak, T2/T3), then ask for the clip of it [T3].
   Pass: the card shows the saved pictures from then and says "The video is no longer kept. These
   are the pictures saved from then." Nothing is invented.
6. **[EMU]** Save and Share on a clip and on a picture.
   Pass: Save lands in the gallery album named under the button; Share opens the share sheet
   with the file.
7. **[CLOUD: video_walk]** Ask a count ("How many gates did I pass?") when the answer attaches evidence [R4].
   Pass: a strip of pictures each with its time under it; tapping one opens it below the strip;
   tapping it again closes it.
8. **[DEVICE: a hosted video link and its account]** Paste a video link and ask "What do they say about oat milk?" [W1].
   Pass: a video card with the title, channel, "At 0:52", the passage and a small picture.
   "Open at 0:52" opens the video at that second in the browser or the video app (YouTube:
   `youtu.be/ID?t=52`). "Copy link" puts the same link on the clipboard and says "Copied".
9. **[DEVICE: a hosted video link]** A video with no captions [W6].
   Pass: the card says "This video has no captions, so this is from its pictures only."
10. **[DEVICE: TalkBack]** Turn TalkBack on and swipe through the cards.
    Pass: the time line is read as "Photo from 14:32, Kitchen" / "Clip from ..." / "Pictures from
    5 pictures, ...", every button is read by name, and the card is usable in light and dark theme.

## Wake-time frames (plan F4, L6)

Setup: Listen on, Live camera on, SK-WALK-01 playing in front of the phone (M2).

11. **[DEVICE: wake word, sound in a room]** Result 7 Dec 2026 (Pixel 5): **FAIL**. SK-WALK-01 looping on the laptop, Live on, said at video 38.9 s. `[wake] mark … frames=1` and `[wake] frames … n=3 from=ring`, but `[decide] answer` (13.2 s), not `look`: "Please provide the sign you are referring to…". No `[wake] ask context` line. While the permit sign (38 to 44 s) is up, say "Hey Sidekick, what does the sign say?" and
    keep the video playing so a gate passes before you finish the question.
    Pass: the log has `[wake] ask context frames=N lines=M` with N at least 1 about when you said
    the name, and the answer is about PERMIT HOLDERS ONLY, not the scene after it [L6, 8 of 10].
12. **[DEVICE: wake word, sound in a room]** Result 7 Dec 2026 (Pixel 5): **FAIL**. Camera sheet closed and Live stopped: `[wake] mark … frames=0`, but `[decide] do:look` (56 s, sorter prompt miss after a restart), `[look] plan live frames=1`, and the answer described an old frame ("a screen with colored horizontal bars and a keyboard"). It did not say the camera is off. Same with the camera off.
    Pass: `frames=0`, and the answer says the camera is off; it does not describe an old frame.
13. **[DEVICE: wake word]** Result 7 Dec 2026 (Pixel 5): **FAIL**. "Hey Sidekick." alone at video 38.7 s, then typed "What does the sign say?": the typed ask logged a new `[wake] mark` and `[wake] ask context frames=3 lines=0` (should have none); the answer said there is no sign, though PERMIT HOLDERS ONLY was on screen. "Phone is hot: camera slowed to 1 frame every 2 seconds" was shown. Type a question a few seconds after a wake word that did not lead to a question.
    Pass: the typed question uses the camera's newest picture (no `[wake] ask context` line).
14. **[DEVICE: speech and consent mode]** Result 7 Dec 2026 (Pixel 5): **NEEDS A PERSON**. Needs speech memory (Instructions only off), which would also record anyone in the room; kept off by the session's privacy rule. Say "Hey Sidekick, what was I saying a moment ago, and what is this?" after speaking a line.
    Pass: `lines` is 1 or more; a line said by someone who has not agreed to be remembered (consent
    mode, greyed "not saved" in the live conversation) is never quoted.

## Live view and grid (plan F6, F7)

15. **[EMU]** Turn Live memory on with the camera open.
    Pass: a small pill on the view says "Watching. Back camera" (the lens you chose; "USB camera"
    with one plugged in). Pause from the notification: it says "Paused. Back camera is not
    filming" within about 2 s. Warm the phone until the camera slows: "Slowed down: the phone is
    warm. Back camera".
16. **[DEVICE: a hosted video link]** Paste a video link.
    Pass: a row under the camera area says "Reading “title”… N%" with Stop; Stop ends the read and
    the row goes. When the read finishes the row goes by itself.
17. **[EMU]** Ask "Show me everything with a red door this week" with more than 8 matches.
    Pass: a grid, newest first, 12 pictures with a time under each and "Show N more"; tapping one
    opens it below the grid and swiping there moves to the pictures stored just before and after.
