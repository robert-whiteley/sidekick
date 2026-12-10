# Retest: video attachments, more photo edits, pictures with a download (claude/media-1210)

What changed: a video attached with the paperclip or shared in shows as a still with its length (above the message box and in the chat) and plays on tap; long videos get fewer pictures; a short summary is kept per video. `edit_photo` gained sticker, straighten and style (watercolour, sketch, cartoon, vintage, sepia, noir). A picture asked for before the model is on the phone keeps the request and draws it once the download is done. Choices and licences: `docs/research/photo-editing.md`.

## Video in the chat (Android)

1. **[EMU]** Emulator flow `video_files` (a video shared in, asked about): the chip shows the video and the answers carry times. The chat's bubble shows the still with its length (screenshot in the run's artefact).
2. **[DEVICE: Pixel 5, a 2 minute video with speech, from Files]** Paperclip, pick the video. Pass: a still with a play mark and "2:00" above the message box, "Reading… N%" under it while the speech is read, and you can leave the app (it carries on).
3. **[DEVICE: same]** Send "What happens in this video?". Pass: the bubble shows the still with the length; tapping it opens a full-screen player that plays with sound; the answer says what is seen and said, with "at m:ss" times.
4. **[DEVICE: same]** Ask "What did he say at the start?" and then "When does the dog appear?". Pass: the first quotes the opening words with a time under 0:15; the second gives a time that matches the video; a follow-up "and what happens after that?" keeps the subject.
5. **[DEVICE: Pixel 5, a video of 30 minutes or more]** Attach it and ask what it is about. Pass: the app stays responsive and does not close; progress shows while the speech is read; the answer ends with the note that only some of it was looked at; no out-of-memory close (check `adb logcat`).
6. **[DEVICE: same]** Share a video into Sidekick from the Photos app. Pass: it waits above the message box like a paperclip one.
7. **[DEVICE: Pixel 5]** Close the chat, open a new one and ask "What was that video I sent about?". Pass: the answer comes from the kept summary (it names the video).

## Photo edits (Android)

8. **[EMU]** Emulator flow `chat_files` or `file_types`: "Remove the background" on an attached photo makes a new PNG; the original is unchanged. The first use fetches the 5 MB background tool.
9. **[DEVICE: Pixel 5, a portrait photo]** Ask in turn: "remove the background", "blur the background", "make the background blue", "make a sticker of this", "brighten this", "make it look like a watercolour", "turn it into a pencil sketch", "make it a cartoon", "straighten this". Pass: each shows a new picture under the answer with Save and Share; the original photo is unchanged; the watercolour, sketch and cartoon read as such; the sticker has a white outline and a see-through background.
10. **[DEVICE: Pixel 5]** Time each edit. Pass: under 10 s, the background ones (model) under 15 s on a 12 MP photo.

## Pictures (Android)

11. **[DEVICE: Pixel 5 without the picture model]** Ask "Draw me a fox reading a book". Pass: the answer offers the 0.7 GB download with its terms (button "Read the terms and download"); after agreeing and downloading, the chat draws the fox by itself (no need to ask again), with "Drawing… (1/1)" while it works, in about 40 s.
12. **[DEVICE: Pixel 5]** Ask for a picture while the model is downloading. Pass: "still downloading (N%)", and the picture follows when it is done.
