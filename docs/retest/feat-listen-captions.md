# Retest: live captions (feat/listen-captions)

Nothing here was tried on a phone. Android log: `adb logcat -s ReactNativeJS SidekickMic SidekickPartial`.

## Android

1. **[DEVICE: speech in a room, the microphone]** Result 7 Dec 2026 (Pixel 5): **FAIL**. Blocked: opening Live captions loops `[captions] on (Listen off)` / `off after 0 s` every ~120 ms (startCaptions requests the mic permission each time; Android shows GrantPermissionsActivity for a moment even though it is granted, the app pauses, the screen stops and starts again), then Android force-finishes MainActivity. Reported; retest on the next build. **Open from the menu, Listen off.** Listen off. Menu (top left) › Live captions. Talk, or play
   speech near the phone.
   Pass: log `captions on (Listen off)` (SidekickMic) and `[captions] on (Listen off)`; the words
   appear as large white text on black, first while they are said (a fainter line that changes),
   then as the finished line. The screen does not dim or lock while it is open.
2. **[DEVICE: two people talking in a room]** Result 7 Dec 2026 (Pixel 5): **FAIL**. Blocked: opening Live captions loops `[captions] on (Listen off)` / `off after 0 s` every ~120 ms (startCaptions requests the mic permission each time; Android shows GrantPermissionsActivity for a moment even though it is granted, the app pauses, the screen stops and starts again), then Android force-finishes MainActivity. Reported; retest on the next build. **Speaker changes.** Two people talk in turn (sentences of 3 s or more).
   Pass: a new paragraph each time the speaker changes, headed "You" for the owner's voice, a
   saved person's name for a voice with a page, else "Speaker 2", "Speaker 3".
3. **[EMU]** **Text size and contrast.** Tap A+ to the largest and A− to the smallest; tap the contrast
   button. Close and open the screen again.
   Pass: the text changes at once; the last size and contrast are back after reopening.
4. **[DEVICE: speech in a room, the microphone]** Result 7 Dec 2026 (Pixel 5): **FAIL**. Blocked: opening Live captions loops `[captions] on (Listen off)` / `off after 0 s` every ~120 ms (startCaptions requests the mic permission each time; Android shows GrantPermissionsActivity for a moment even though it is granted, the app pauses, the screen stops and starts again), then Android force-finishes MainActivity. Reported; retest on the next build. **Nothing is saved.** With Listen off, caption a minute of talk, close the screen, then open
   Memory › Timeline and ask "what did I just hear?".
   Pass: none of it is in memory. No `journal` line was written (nothing new in the live
   conversation panel after turning Listen on either).
5. **[DEVICE: speech in a room, the microphone]** Result 7 Dec 2026 (Pixel 5): **FAIL**. Blocked: opening Live captions loops `[captions] on (Listen off)` / `off after 0 s` every ~120 ms (startCaptions requests the mic permission each time; Android shows GrantPermissionsActivity for a moment even though it is granted, the app pauses, the screen stops and starts again), then Android force-finishes MainActivity. Reported; retest on the next build. **Keep.** Caption a few lines, tap Keep.
   Pass: the button reads "Kept in Notes"; Memory › Notes has "Captions, <date>, <time>" with the
   lines and who said them; log `[captions] kept as a note (N characters)`.
6. **[DEVICE: the wake word in a room]** Result 7 Dec 2026 (Pixel 5): **FAIL**. Blocked: opening Live captions loops `[captions] on (Listen off)` / `off after 0 s` every ~120 ms (startCaptions requests the mic permission each time; Android shows GrantPermissionsActivity for a moment even though it is granted, the app pauses, the screen stops and starts again), then Android force-finishes MainActivity. Reported; retest on the next build. **The wake word does nothing with Listen off.** On the captions screen with Listen off say
   "Hey Sidekick, what time is it?".
   Pass: the words are shown; no answer, no `wake word heard` log line.
7. **[DEVICE: speech in a room, the microphone]** Result 7 Dec 2026 (Pixel 5): **FAIL**. Blocked: opening Live captions loops `[captions] on (Listen off)` / `off after 0 s` every ~120 ms (startCaptions requests the mic permission each time; Android shows GrantPermissionsActivity for a moment even though it is granted, the app pauses, the screen stops and starts again), then Android force-finishes MainActivity. Reported; retest on the next build. **With Listen on.** Turn Listen on (remember conversations on), open captions, talk.
   Pass: captions show; the same lines are also in the live conversation panel and memory as
   usual. "Hey Sidekick, …" is answered as usual.
8. **[DEVICE: speech in a room, the microphone]** Result 7 Dec 2026 (Pixel 5): **FAIL**. Blocked: opening Live captions loops `[captions] on (Listen off)` / `off after 0 s` every ~120 ms (startCaptions requests the mic permission each time; Android shows GrantPermissionsActivity for a moment even though it is granted, the app pauses, the screen stops and starts again), then Android force-finishes MainActivity. Reported; retest on the next build. **Instructions only.** Listen on with "Instructions only", open captions, talk.
   Pass: captions show; nothing of it is in memory afterwards.
9. **[EMU]** **By asking.** In the chat: "Show live captions" (typed or said).
   Pass: `[decide] do:listening`, the captions screen opens, the reply says captions are open.
   "Start listening again" still turns Listen on and does not open captions.
10. **[EMU]** **Leaving stops it.** Press Home while captions are open with Listen off.
    Pass: log `captions off`; the microphone indicator goes off. Coming back starts it again.
11. **[DEVICE: battery and heat, 10 minutes of captions]** Result 7 Dec 2026 (Pixel 5): **FAIL**. Blocked: opening Live captions loops `[captions] on (Listen off)` / `off after 0 s` every ~120 ms (startCaptions requests the mic permission each time; Android shows GrantPermissionsActivity for a moment even though it is granted, the app pauses, the screen stops and starts again), then Android force-finishes MainActivity. Reported; retest on the next build. **Battery.** With Listen off, leave captions open for 10 minutes with talk playing.
    Note the battery drop and whether the phone gets warm (speech-to-text runs on every line and
    about once a second while someone talks). No `[bg]` pass should be set off by captions alone.
12. **[DEVICE: Pixel 5, the microphone already allowed]** **Open Live captions with the microphone granted.** Microphone already allowed for Sidekick. Menu › Live captions, then talk.
    Pass: the screen stays open, no system permission dialog appears, and the log shows one
    `[captions] on (Listen off)` and no repeated `[captions] off after 0 s` (no on/off every ~120 ms,
    and no drop to the home screen). Then press Home and come back: one off, one on. With the
    microphone refused in the phone's settings, the screen shows "Microphone permission is needed
    for captions" with an Open settings button, asks at most once, and does not loop.

## iPhone

1. **[DEVICE: iPhone]** Menu › Live captions. Allow the microphone and Speech Recognition when asked.
   Pass: what is said appears as one running large text; the line under it says the speakers
   can't be told apart and that captions stop when the screen is left.
2. **[DEVICE: iPhone]** A+ / A−, contrast and Keep work as on Android.
