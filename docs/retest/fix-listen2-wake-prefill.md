# Retest: the wake word works while the app starts (fix/listen2-wake-prefill)

Nothing here was tried on a real phone. Android only (iPhone has no Listen).

Setup: Listen on, the owner's voice known. Force-stop Sidekick so the next start is cold.

1. **[DEVICE: Listen, wake word, the room's sound]** Open Sidekick and, about 5 s after its screen shows, say "Hey Sidekick, what time is it?".
   Pass: `speech models ready for the mic in N ms; M ms heard meanwhile is listened to now`, then
   `wake word heard`, then `question ready`, all while `prefill … in ~35000 ms` has not been
   logged yet. The question shows as a waiting bubble and is answered once the model is ready.
   (vc23: no `wake word heard` at all.)
2. **[DEVICE: Listen, wake word, the room's sound]** Same, but say it 1 s after opening (before the speech models are in).
   Pass: as in step 1. The `wake word heard` line comes after `speech models ready …`, and the
   question is still answered.
3. **[DEVICE: Listen, wake word, the room's sound]** Note `speech-to-text loaded in N ms` and the time of `question ready`.
   Pass: `question ready` comes after `speech-to-text loaded`; nothing in between says
   `segment failed`.
4. **[DEVICE: Listen, wake word, the room's sound]** Speak ordinary talk (no wake word) during the start. Pass: those lines show in the live
   conversation after the start, and none is taken as a question.
5. **[DEVICE: Listen, wake word, the room's sound]** A normal wake ask 60 s after the start. Pass: answered as before, with no new delay.

Note (after merging perf/instant-stt): `SidekickSpeech: speech models at start: loaded in N ms` now times only the wake word, voice detector and voiceprints; speech-to-text's own load is the `speech-to-text loaded in N ms` line that follows. Both should still come before `SidekickLlm: sorter prompt at start: prefill done`.
