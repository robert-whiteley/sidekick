# Retest: dictation never starts or runs unattended (claude/dictation-no-autostart)

Nothing here was tried on a real phone. Code audit: the only callers that start a dictation are the composer mic's press and a screen reader's activate; the wake path, early Listen (#361), reply windows and the queued-input buffer start no push-to-talk (`pttStart` is called only from AskScreen's holdStart, the camera hold, captions and the call voice).

1. **[DEVICE: dictation, room talk]** Tap the composer mic, say nothing, leave the phone with a TV on. Pass: `[listen] dictation start: trigger=mic-press`, then after about 15 s `[listen] dictation end: trigger=idle`, the field stays empty.
2. **[DEVICE: dictation, room talk]** Tap the mic, say one sentence, then stay quiet near other talk. Pass: the sentence stays in the field and the dictation ends about 30 s after the last new word (`trigger=idle`).
3. **[DEVICE: dictation, room talk]** Leave Listen on and the phone untouched for 20 minutes with talk in the room. Pass: no `[listen] dictation start` line at all, nothing in the input box.
