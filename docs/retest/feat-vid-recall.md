# Retest: recall and answers for live video (feat/vid-recall)

Plan numbers covered: L7 (Listen and live camera both on, same question as L1, done at most 28 s at the
median), and the latency table in 5.5 of the live video plan. Nothing here was tried on a phone.

## 1. The 55 s question with Listen and live camera on (L7)

Set-up: Pixel 5, Listen on, Live camera on (back camera, a sign in view), the phone on a stand, screen on.
Adb log: `adb logcat -s SidekickCamera:I SidekickMemory:I SidekickLlm:I ReactNativeJS:I`.

1. **[DEVICE: Pixel latency with Listen and camera]** Leave it filming for 5 minutes so frames are waiting or being embedded.
2. **[DEVICE: Pixel latency with Listen and camera]** Say "Hey Sidekick, what does this sign say?" (repeat 5 times, 2 minutes apart).
3. **[DEVICE: Pixel latency with Listen and camera]** Also ask the same question typed, 5 times.

Pass:

- `[decide] ... in N ms` is under 15 s in at least 4 of 5 (it was 42 s) and the whole answer (`[look]` or
  `[ask]` done line) at most 28 s at the median (it was 55 s).
- After the wake word, no `journaled N frames (... embedded in N ms)` line starts until the answer
  has ended (frames are still saved, their vectors come after).
- No `prefill start:` line for the sorter's prompt between the wake word and the `[decide]` line.
- Frames still get their vectors afterwards: the `journaled` lines return within 90 s of the answer.

If it is still slow: send the logcat. The first thing to read is whether `prefill start` or a chat-model
load appears between the wake word and `[decide]` (the models taking turns in memory).
