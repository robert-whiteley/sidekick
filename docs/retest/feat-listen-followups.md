# Retest: follow-ups without the wake word (feat/listen-followups)

Android only. Nothing here was tried on a phone. Read the log with
`adb logcat -s ReactNativeJS SidekickVoice SidekickMic` (the tags the other retests use).

1. **[DEVICE: Listen, wake word, the room's sound]** Result 7 Dec 2026 (Pixel 5): **PASS**. `[ask] asked aloud, not answered aloud: spoken answers are off`; the follow-up was heard (STT "and chili") and answered. **Answer only shown, asked aloud.** Settings › Assistant: spoken answers off. Listen on. Say
   "Hey Sidekick, what's the capital of Peru?". When the answer is on screen, say within 8 s, with
   no wake word, "And Chile?".
   Pass: log `[ask] reply window after an answer: opened (Listen on)`, native
   `reply window open: a card waits for a yes or no`, and the second line is answered.
2. **[DEVICE: Listen, wake word, the room's sound]** **Typed with Listen on.** Type "Set a timer for five minutes". Within 8 s of the reply say
   "Make it ten".
   Pass: the same two log lines; the spoken line is taken as a request.
3. **[DEVICE: Listen, wake word, the room's sound]** Result 7 Dec 2026 (Pixel 5): **PASS**. `not opened (typed, Listen off)`. **Typed with Listen off.** Type a question.
   Pass: log `[ask] reply window after an answer: not opened (typed, Listen off)`; the
   microphone indicator stays off.
4. **[DEVICE: Listen, wake word, the room's sound]** **Talk for someone else is ignored.** Listen on, ask something aloud, and within 8 s of the
   answer say to another person "Come on, dinner's ready, come down".
   Pass: `[decide] ignore (…)` then `[ask] heard line not said to Sidekick: not answered`; no
   bubble stays in the chat. (The model decides; a miss here is a bench case to add, not a rule.)
5. **[DEVICE: Listen, wake word, the room's sound]** **A reply is never ignored.** Say "Hey Sidekick, call Sam" with two Sams in contacts; to
   "Which Sam…?" say "Sam Lee."
   Pass: the call goes to Sam Lee; no `[decide] ignore`.
6. **[DEVICE: Listen, wake word, the room's sound]** Result 7 Dec 2026 (Pixel 5): **PASS**. The window opened when the voice ended; the follow-up was taken. **Spoken answers on** (as before): the window opens when the voice ends; log
   `[ask] reply window after an answer: opens when the voice ends`.
7. **[DEVICE: Listen, wake word, the room's sound]** Result 7 Dec 2026 (Pixel 5): **PASS**. With Speak answers on, "Yes." deleted the reminder. With it off, see fix-listen2-reply step 2 (FAIL). **A card** (as in PR 197): "Hey Sidekick, delete my reminder to …", then "Yes." Pass: deleted.
