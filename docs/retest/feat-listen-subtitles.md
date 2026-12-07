# Retest: subtitles for what the phone is playing (feat/listen-subtitles)

Nothing here was tried on a phone, and the Kotlin for it has only been compiled by CI. Android
10 or later. Log: `adb logcat -s ReactNativeJS SidekickPlayback SidekickInterpret`.

## Android

1. **[EMU]** **Same language, from the screen.** Menu › Live captions › "Source: microphone" (it becomes
   "Source: phone audio"). Android shows its capture prompt; choose to share (the whole screen,
   or one app on Android 14+) and start. Put Sidekick in split screen below a browser playing an
   English video or podcast.
   Pass: log `asking to capture what is playing`, then `capturing what is playing (en)` and
   `[subtitles] on (en)`; a "Subtitles are on" notification; the spoken words appear as large
   text a few seconds behind the sound. No `[llm]` generation runs for these lines.
2. **[EMU]** **Consent every time.** Tap Stop, then Start.
   Pass: Android's prompt is shown again. Answer "Cancel": the screen says "Android asks before
   Sidekick may read what the phone is playing. You said no…", nothing is captured (no
   `capturing` line).
3. **[EMU]** **Translated, by asking.** With the German interpreter speech model downloaded (open the
   interpreter for German once), say or type "Subtitle this video in English, it's in German".
   Approve the prompt and play a German video in split screen.
   Pass: log `[decide] … translate`, the screen title "Subtitles: German → English",
   `[subtitles] on (de to en)`; each line first shows in German, fainter, then is replaced by
   its English. When speech is fast some lines are skipped (the log's "let go" count at the end)
   rather than the subtitles falling behind.
4. **[EMU]** **Language not said.** "Put subtitles on what my phone is playing".
   Pass: "Which language is it in?"; answering "Spanish" opens the screen for Spanish → English.
5. **[EMU]** **Leaving the app stops it.** With subtitles running, go to the home screen.
   Pass: log `[subtitles] off (the app was left) …` and `capture ended`; the notification goes.
   Back in Sidekick the screen shows what was captured and a Start button; nothing restarts by
   itself.
6. **[EMU]** **Stopping from Android.** While running, end the capture from Android's own indicator (the
   status bar chip or the notification, depending on the Android version).
   Pass: log `capture ended (ended by Android)`; the screen shows Start.
7. **[DEVICE: a real phone call on speaker]** **Calls and blocked apps stay silent.** Make a phone call on speaker with subtitles running;
   then play something in an app that blocks capture (for example a paid video app).
   Pass: no lines appear for either (the screen stays on "Waiting for sound…"). The note under
   the text says so.
8. **[EMU]** **Nothing saved.** After a minute of subtitles, close the screen. Ask "what did I just hear?".
   Pass: nothing of it is in memory. With Keep tapped instead, a note "Captions, <date>, <time>"
   holds the text shown.
9. **[DEVICE: a hot phone]** **Hot phone.** (Only if it happens.) When the phone is hot, translated subtitles show the
   original lines instead; log `[subtitles] phone is hot: lines shown untranslated`.
10. **[DEVICE: speech in a room, the microphone]** **Live captions unchanged.** Switch back to "Source: microphone".
    Pass: captions of the room as before (docs/retest/feat-listen-captions.md).

## iPhone

1. **[DEVICE: iPhone]** Ask "Subtitle this video in English, it's in German".
   Pass: "An iPhone doesn't let an app read the sound of another app or of a call…" and nothing
   opens. The Live captions screen has no "Source" button.
