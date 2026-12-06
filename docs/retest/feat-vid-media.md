# Retest: answer media cards (feat/vid-media)

Nothing here was tried on a real phone. Android and iPhone get the photo, strip and link cards;
clips need the camera's stored video, which only Android records (the iPhone shows photos and
link timestamps, plan 9 F item 8). Plan test numbers covered are in brackets.

Setup: Live camera on, Listen on, the SK-WALK-01 video on the laptop in front of the phone (plan
10.2 and 10.3, M2), played once through, then wait 2 minutes.

1. Ask "When did I see the permit sign?" [R1]
   Pass: the answer shows a picture of the sign with a line above it like "14:32" (today), "14:32,
   Kitchen" when the place is known, and the player opens in about a second.
2. Ask "Show me the video of the permit sign." [R2, F phone test "clip starts within 3 s before"]
   Pass: a clip card; it opens 3 s before the sign came up, plays through to 3 s after it went
   away, then pauses by itself. Pressing play carries on past the end.
3. If the answer has other candidates, tap "Not this one".
   Pass: the next picture shows at once with its own time. No new question runs (no `[ask]`
   line in the log). The button goes away when none are left.
4. Tap "Delete this moment", then Keep it, then again and Delete.
   Pass: a confirmation first; after Delete the card says "Deleted that moment." and asking for it
   again finds nothing at that time.
5. Set Keep video to its smallest, wait for the video of the first sign to be cleared (or use the
   2 h soak, T2/T3), then ask for the clip of it [T3].
   Pass: the card shows the saved pictures from then and says "The video is no longer kept. These
   are the pictures saved from then." Nothing is invented.
6. Save and Share on a clip and on a picture.
   Pass: Save lands in the gallery album named under the button; Share opens the share sheet
   with the file.
7. Ask a count ("How many gates did I pass?") when the answer attaches evidence [R4].
   Pass: a strip of pictures each with its time under it; tapping one opens it below the strip;
   tapping it again closes it.
8. Paste a video link and ask "What do they say about oat milk?" [W1].
   Pass: a video card with the title, channel, "At 0:52", the passage and a small picture.
   "Open at 0:52" opens the video at that second in the browser or the video app (YouTube:
   `youtu.be/ID?t=52`). "Copy link" puts the same link on the clipboard and says "Copied".
9. A video with no captions [W6].
   Pass: the card says "This video has no captions, so this is from its pictures only."
10. Turn TalkBack on and swipe through the cards.
    Pass: the time line is read as "Photo from 14:32, Kitchen" / "Clip from ..." / "Pictures from
    5 pictures, ...", every button is read by name, and the card is usable in light and dark theme.
