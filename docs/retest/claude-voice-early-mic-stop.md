# Retest: Listen's mic opens with the app's screen; Stop and asks in noise, measured (claude/voice-early-mic-stop)

Nothing here was tried on a real phone. Android only (iPhone has no Listen).

Setup: Listen on at the last run (the button on), the owner's voice known, Instructions only is fine.
Force-stop Sidekick so the next start is cold. Watch `adb logcat` for `SidekickListen`, `SidekickMic`.

1. **[DEVICE: Listen, wake word, the room's sound]** Force-stopped, open Sidekick and say "Hey Sidekick, what time is it?" about 2 s after you tap the icon (before the chat is usable).
   Pass: `SidekickListen: listen at start: mic opened by the app's screen, before the JS runs` within
   about 1 s of the launch, then `speech models ready for the mic in N ms; M ms heard meanwhile is
listened to now` with M of about 2000 or more, then `wake word heard`, `question ready`, and
   `handed N event(s) heard before the app's code was ready to it`. The question is answered (the
   time), after the model is ready. (7 Dec, before this change: not heard at all.)
2. **[DEVICE: Listen, wake word, the room's sound]** Same, but Listen was off at the last run.
   Pass: `listen at start: not from the native side (...)`, no mic notification until Listen is turned on.
3. **[DEVICE: Listen, wake word, the room's sound]** Same as 1, but deny the microphone first (Settings, Apps, Sidekick, Permissions).
   Pass: the line from step 2, no crash, and Listen asks for the permission as before.
4. **[DEVICE: Listen, wake word, the room's sound]** Listen on and running, press Home and open Sidekick again (not a cold start).
   Pass: no `listen at start: mic opened` line (the mic was already on), no event lost or doubled.
5. **[DEVICE: barge-in by voice, bystander]** With a second voice that is NOT the owner's (another person, or a TTS voice other than the owner's) playing talk at the owner's level, an answer playing, the owner says "Stop, please stop."
   Pass: `barge-in voice check: similarity P ...`; note P for the owner and for the talk alone. The bench
   (docs/BENCH.md, "Stop over talk") says the owner is accepted at the 0.30 floor in about 60 % of
   cases when the talk is at or under the owner's level (ERLE 10 dB), 46 % up to 5 dB louder, and the
   talk alone almost never (0 to 3 %). The 7 Dec rig used one laptop voice for both: report whether
   the talk was the owner's own voice.
6. **[DEVICE: microphone, loud room]** Repeat owner-device-checks.md step 6 with the noise and the question from two different speakers (the laptop for the noise, the phone owner speaking live).
   Pass: asked and answered in at least 2 of 3 with white noise 0.4, and note how many with a second voice. The bench
   (docs/BENCH.md, "Wake word in noise and talked over") expects 6 to 21 of 36 asks at white 0 to 5 dB and none talked over:
   a documented limit of the on-device wake-word spotter and speech-to-text, not a setting.
