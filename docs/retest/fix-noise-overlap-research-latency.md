# Retest: wake word in noise and talked over (fix/noise-overlap-research-latency)

Nothing here was tried on a phone. Android log: `adb logcat -s ReactNativeJS SidekickMic`.
Bench numbers and what was tried: docs/BENCH.md "Wake word in noise and talked over".
Before the block, use Forget my voice and teach the owner's voice again with the real owner (the
1 Dec block left a test voice as the owner).

1. **[DEVICE: microphone, the phone's noise suppressor]** Result 8 Dec 2026 (Pixel 5, build 15608ff): **PARTIAL**. `mic noise suppressor: on`. Wake word heard 3 of 3 in quiet (speech-to-text 0.4-3.7 s), but "what time is it?" went to time_in with a place: "I don't know the time zone of current location." twice; the third went to the docked file (it was still attached). Turn Listen on.
   Pass: the log has `mic noise suppressor: on` (or `not offered`: then say so in the results;
   this phone has no platform suppressor on that input). Asks in a quiet room are answered as
   before ("Hey Sidekick, what time is it?" 3 of 3).
2. **[DEVICE: microphone, loud room]** Repeat the 1 Dec block: laptop speaker next to the phone,
   white noise looped at 0.15, 0.4 and 1, "Hey Sidekick, what is the capital of Australia?" three
   times at each level.
   Pass: 0.15 still 3/3. Note the count at 0.4 and 1 and whether `wake word heard` appeared;
   the 1 Dec result was 0/3 and 0/2. The bench predicts no big change from the code here at the
   loudest levels: the result tells whether the phone's own suppressor helps.
3. **[DEVICE: microphone, two voices]** The owner asks "Hey Sidekick, what time is it?" while
   another person (or a second speaker) talks over it the whole time, 3 times.
   Pass when answered: the log shows `owner's voice in part of the line (window similarity …)`.
   Expected from the bench: still mostly not answered when the other voice is as loud, because
   neither the spotter nor speech-to-text hears the wake word under it. Note the log lines.
4. **[DEVICE: microphone, talk in a café or a room with people]** Result 8 Dec 2026 (Pixel 5, build 15608ff): **PASS**. 20 min of Listen with people talking near the phone: no answer that nobody asked for, no owner-voice line. 20 minutes of Listen with
   people talking near the phone, the owner not asking anything.
   Pass: no answer that nobody asked for; no new `owner's voice in part of the line` line for
   another person's voice.
