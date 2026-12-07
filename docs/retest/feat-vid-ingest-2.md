# Retest: feat/vid-ingest-2 (YouTube links in a hidden player)

Plan tests covered: W1, W2, W3, W5, W6, W10, W11, W12 (and W4 only partly: pictures every 15 s, 12 at most, so a count of things on screen is rough). Nothing here has been run on a phone: these are the spikes S3 and S4 of the plan.
Material: an unlisted YouTube video of SK-WALK-01 with its `.srt` (script in `scripts/video-fixtures`), Online switched on, Sidekick open.
Log filter: `adb logcat -d | grep '\[video\]'`.

## Android

1. **[EMU]** Paste the link alone. Status shows "Opening the video…", "Reading the captions…", "Looking at the video (N of 12)…", "Reading the text on screen…".
   Pass: `[video] player open in N ms`, `[video] captions via=player lines=4 …` (or `via=transcript`), `[video] frames N in N ms` with N at least 6, `[video] player done in N ms` under 90 s.
   Nothing audible at any time (the player is muted).
2. **[EMU]** Ask "What do they say about oat milk?". Pass: the line with 0:52 (within 5 s), and an "Open at 0:52" link that opens the video at that second. W1, W2.
3. **[EMU]** Ask "What does the sign at the end say?". Pass: GREENFIELD DENTAL and the number, time near 1:10 (W3).
4. **[EMU]** Ask "Summarise this video" (W5): school, permit sign, dentist, oat milk and Priya.
5. **[EMU]** Close the app, reopen, ask "What was the sign at the end of that video I looked at?" Pass: answered from memory (W12).
6. **[EMU]** A video with its captions removed: the answer says it listened (status "Listening to the video (N%)", `[video] audio N s`), then answers from the speech; if the sound could not be had, the note says the words could not be had and nothing is invented (W6).
7. **[CLOUD: video_more]** Airplane mode, paste a link: "I'll read it when you're back online" and nothing sent (W10).
8. **[EMU]** Age-restricted, private, live, members-only and cookie-page videos: each says plainly why (`signin`, `unavailable`, `live`, `consent`) and does not crash (W11).
9. **[EMU]** While reading, the Ask screen is usable; after the read, no `video-player` files stay in the cache and the notification area shows nothing new.
10. **[EMU]** Off the record: nothing is saved to memory (ask later: not found).
11. **[EMU]** While a YouTube link is being read, the row under the camera (the same one phone videos use) says "Reading “title”… N%", rising; Stop ends the read at once and the answer says the words could not be had.

## iPhone (needs a TestFlight build)

Same as 1 to 5. Expected differences, record what happens: no audio capture (no `captureStream`), pictures may be blank (then `[video] frames 0` and the answer is from captions). If both fail, say "captions only on iPhone" in the report.
