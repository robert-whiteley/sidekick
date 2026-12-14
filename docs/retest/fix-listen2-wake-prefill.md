# Retest: the wake word works while the app starts (fix/listen2-wake-prefill)

Nothing here was tried on a real phone. Android only (iPhone has no Listen).

Setup: Listen on, the owner's voice known. Force-stop Sidekick so the next start is cold.

1. **[DEVICE: Listen, wake word, the room's sound]** Result 7 Dec 2026 (Pixel 5): **PASS**. Force-stopped, opened, said it about 10 s after launch (5 s after the chat showed): `speech models ready for the mic` at +8.2 s, `wake word heard` +14.1, `question ready` +17.4, all before `prefill done` (+40.8, 36.8 s). Answered at +71 s. A first try (said at +5 s) was missed: the mic opened at +47 s that time, after the prefill; not seen again in 3 more starts. Open Sidekick and, about 5 s after its screen shows, say "Hey Sidekick, what time is it?".
   Pass: `speech models ready for the mic in N ms; M ms heard meanwhile is listened to now`, then
   `wake word heard`, then `question ready`, all while `prefill … in ~35000 ms` has not been
   logged yet. The question shows as a waiting bubble and is answered once the model is ready.
   (vc23: no `wake word heard` at all.)
2. **[DEVICE: Listen, wake word, the room's sound]** Result 7 Dec 2026 (Pixel 5): **FAIL**. Said at +2.1 s after the launch: not heard. The listening service opens the mic only once the app's JavaScript runs (+5 to 6 s on the Pixel 5: `2592 ms heard meanwhile`), so speech before that is never recorded. Same, but say it 1 s after opening (before the speech models are in).
   Pass: as in step 1. The `wake word heard` line comes after `speech models ready …`, and the
   question is still answered.
   Result 14 Dec 2026 (Pixel 5, replay debug fb8d947f): **PASS** (was FAIL 7 Dec). Said 2 s after launch: `mic opened by the app's screen, before the JS runs`, `2016 ms heard meanwhile`, wake word heard at +4.4 s, answered (see claude-voice-early-mic-stop step 1).
3. **[DEVICE: Listen, wake word, the room's sound]** Result 7 Dec 2026 (Pixel 5): **PASS**. `speech-to-text loaded in 7200 ms` (+15.3 s), `question ready` after it (+17.4 s); no `segment failed`. Note `speech-to-text loaded in N ms` and the time of `question ready`.
   Pass: `question ready` comes after `speech-to-text loaded`; nothing in between says
   `segment failed`.
4. **[DEVICE: Listen, wake word, the room's sound]** Result 7 Dec 2026 (Pixel 5): **NEEDS A PERSON**. Needs Listen's "Show conversation" mode, which would transcribe the room as well; left in "Instructions only" so no room speech is kept. Speak ordinary talk (no wake word) during the start. Pass: those lines show in the live
   conversation after the start, and none is taken as a question.
5. **[DEVICE: Listen, wake word, the room's sound]** Result 7 Dec 2026 (Pixel 5): **PASS**. Answered: `question ready` 2.0 s after the speech, `[decide] answer` in 11.5 s, text 4.0 s. A normal wake ask 60 s after the start. Pass: answered as before, with no new delay.

Note (after merging perf/instant-stt): `SidekickSpeech: speech models at start: loaded in N ms` now times only the wake word, voice detector and voiceprints; speech-to-text's own load is the `speech-to-text loaded in N ms` line that follows. Both should still come before `SidekickLlm: sorter prompt at start: prefill done`.
