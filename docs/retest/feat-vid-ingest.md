# Retest: feat/vid-ingest (video and link ingestion)

Plan test numbers covered here: W8 (local file, partly), F1 to F4 of 10.2's local file set. Nothing here has been run on a phone.
Material: build SK-WALK-01 with `scripts/video-fixtures/make-sk-walk-01.sh` (Area G), then `adb push SK-WALK-01-cc.mp4 /sdcard/Download/` and share it to Sidekick from Files.

## Whole video, text on screen (Android; iPhone uses the same code with Apple's reader)

1. **[CLOUD: video_files]** Share SK-WALK-01-cc.mp4 into Sidekick. The attachment chip shows the video.
2. **[CLOUD: video_files]** Ask "What does the permit sign say?". Status shows "Reading the text on screen (N of 18)…".
   Pass: the answer has PERMIT HOLDERS ONLY and 8AM - 6PM MON - SAT and names a time near 0:38 to 0:44.
   Log: `[video] screen text pictures=18 lines=N in N ms`, lines at least 3 (the three signs), time under 40 s on a Pixel 5.
3. **[CLOUD: video_files]** Ask "What does the dentist sign say?". Pass: GREENFIELD DENTAL, Tel 0113 496 0123. No second `[video] screen text` line: the pictures are read once.
4. **[CLOUD: video_files]** Ask "What does the speaker say about oat milk?". Pass: the line, time near 0:52 (the speech model's wording may differ).
5. **[EMU]** A video with no text on screen: the answer comes from the speech and the four descriptions as before; log shows `lines=0`.
6. **[EMU]** Close the attachment before asking: no files left in `cache/video-frames` (the pictures are deleted).

## Not yet on the phone path (pure logic, tested in jest only)

Caption parsing, the caption ladder, links that open a video at a time. Wired to link videos once PRs 210 and 218 are in.
