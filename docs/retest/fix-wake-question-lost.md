# Retest: what happened to a question after the wake word (fix/wake-question-lost)

Nothing here was tried on a phone. Why the question was lost on 27 Dec (R24, Pixel 5) is not known;
this adds the log line that decides it. What is heard and answered did not change.

1. **[DEVICE: Listen, wake word, the room's sound]** Say "Hey Sidekick, what's the capital of Peru?"
   once, the way it failed, and wait 10 s. Read the log tags `SidekickMic` and `ReactNativeJS`. One
   line begins `after the wake word:`. If the question was lost, it says where:
   - audio well under the time gone by (`3000 ms of audio in 8000 ms`): the mic thread fell behind.
   - `ms of it zeros` above 0: Android or another app silenced the microphone.
   - `not listened to (...)`: the app skipped the audio, for the reason in brackets.
   - `loudest` far below the `wake word` level: the sound stopped or was turned down after the wake word.
   - `loudest` near the `wake word` level, `highest` under 0.50 and `0 line(s)`: the sound was there
     and the speech checks did not take it for speech.
   - `highest` 0.50 or more and `0 line(s)`: the app lost it; `reply window:` lines around it say how.
   - `1 line(s)` or more: the next `SidekickMic` line says why the line was not a question.

   Pass: `question ready`, then `[ask] spoken question received`, then an answer.
