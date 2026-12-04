# Phone results, 4 Dec 2026 (vc21 = 1.0.4, sha 736ebf9)

Measured on the owner's Pixel 5 over adb, using the Play-signed APK from play-apk run 47182623680 (artifact sidekick-21), installed with `-i com.android.vending`.
Voices came from the laptop's Windows TTS ("Zira" as the owner) and from FLEURS human clips (CC BY 4.0).
These are measurements only. No chats, contacts or other personal content are recorded here.

Interim results. The Listen battery runs are not done yet (see "Not done").
For the audible checks the laptop volume was raised from 16% to 60%. At 16% nothing reached the phone, which explains the failed wake asks in the first session.

## Fails

- Interpreter speech never plays, and the German "Get voice" prompt never shows. So the voice install can't be reached from Sidekick's own flow (0 taps possible).
  - Every turn logs this on the interpreter's TTS thread:
    - `W TextToSpeech: getVoices failed: not bound to TTS engine`
    - then `isLanguageAvailable failed`, `setLanguage failed` and `speak failed: not bound to TTS engine`
  - `[interpret] first sentence spoken after N ms` is still logged, so the success log is misleading. No AudioTrack started.
  - Google TTS was frozen at first (`ActivityManager: sync unfroze … com.google.android.tts`). The service connects later, but the interpreter's instance never recovers, even after reopening the interpreter.
  - `InterpretVoices.status()` waits 4 s for onInit and returns "none" on timeout. "none" shows neither a notice nor the Get voice button.
  - The main chat's spoken answers use the same Google TTS engine and work.
- Cold start, ask at once (force-stop first):
  - The model was ready at launch: `SidekickLlm: model loaded at start in 2999 ms`.
  - Even so: `[decide] answer (answer) in 30675 ms`, then `[ask] text 2086 ms` 19 s after decide.
  - The answer came 62 s after launch. The time goes on the first prompts, not on loading. On 1 Dec decide took 30.9 s.
- Idle in front, keyboard hidden: process 5.09 s/min, main thread 4.67, USBMonitor 0.25, gfxinfo 0 frames.
  - simpleperf (cpu-clock, 30 s, `--app`) on the main thread: `Choreographer.doFrame` 57%, `FabricUIManager$DispatchUIFrameCallback.doFrameGuarded` 37%.
  - Each frame re-posts itself: `schedule → postFrameCallbackDelayed → requestNextVsync`, 20%.
  - Obfuscated `mp.doFrame` 46% and `mj4.doFrame` 39%.
  - So a per-vsync frame callback stays alive with nothing to draw.
- German interpreter (#176):
  - English spoken on the German side is caught: "Didn't catch that in German (it came out as English: …). Asking them to say it again."
  - But 2 of 3 normalised German clips were also flagged as English: "These body to the inside." and "There's Kunter who's wondering the caboxinha."
    - Clip 1 was recognised correctly on 2 Dec (CER 8%).
  - Clip 2 was recognised (CER ~5%), but translated wrongly: "…added as a trademark". Hear 1.4 s, translate 4.2 s.
  - Quiet raw clips (~−30 dB), 0 of 2 understood. One gave "Didn't catch that. Tap the mic and try again."; the other showed no German text.
- Receipt photo: the total (8.40) was right in one clean answer. But `[decide] answer (find_on_phone) in 33175 ms`, OCR 1.8 s, photo answer 12.8 s, 56 s in all.

- "Stop" barge-in (#181):
  - Owner "Stop." alone over an answer (twice) and "Stop, stop.": no `barge-in voice check` was logged, and the answer kept playing. One answer ran to the end, 45 s.
  - Owner "Stop, please stop." with background talk:
    - `barge-in voice check: similarity 0.03, without Sidekick's voice 0.03 (1504 ms)`, then 0.01/0.01 and 0.11/0.11 (736 ms). Not stopped.
    - The two logged scores were identical in every check, so taking Sidekick's voice out changes nothing.
- Spoken answers on a Delete card (#186):
  - "Hey Sidekick, delete my to-do to water the test plants." → `[decide] do:todo_list … do=delete` → the card "Delete 2 reminders…? Delete 2 / Cancel".
  - The card reply isn't spoken: `[ask] text 0 ms`, with no "voice after".
  - Spoken "Cancel." right after the card was heard as the owner (sim 0.93) but only scored as overheard talk. The card stayed.
  - Spoken "Yes." logged nothing, and "Yes, delete them." (60 s later) was only overheard talk. Tapping "Delete 2" worked.
  - "Delete the reminder to water the test plants" (speech-to-text: "the reminder of the test plants") went to `do:delete_event`: "I can't find … in your calendar."

## OK

- A mention is ignored (#181):
  - Owner voice "Hey sidekicks are really useful in films." → `wake word heard` → `[decide] ignore (B) in 4234 ms`.
  - The same line from the bystander was rejected first: `not the owner's voice (similarity 0.20)`.
- Owner wake straight after an answer (1 s after the voice stopped) worked 4 of 5 (on 2 Dec, 5 of 7). The miss logged `only the wake word in this line; the question comes next`, and the question was lost.
- Owner wake at rate −7 worked 3 of 3 (on 2 Dec, 0 of 3). The logs show `wake word alone; the question comes next`, then `question ready` and decide 4.2–4.3 s. Never stuck on Thinking.
- A bystander "Stop." over an answer is ignored: `similarity 0.10, without Sidekick's voice 0.10`.
- The `[bg]` budget holds: `[bg] facts pass held back: budget used (90 of 90 s in 10 min)`, then `background passes may run again`.
- Show conversation (#178): group times ("3 min ago", "8 min ago", "10 min ago") show at the right of each group.

- Mic answers are spoken (#182):
  - Tap → talk → Send: `voice after 3763 ms`.
  - Hold → talk → let go: `voice after 5233 ms`.
  - The playback came from the Google TTS process.
- Forget in the same chat: "Forget my test locker code." now gives a card. Forget → "Forgot 1 saved fact."
  - Recall in a new chat: "I do not have any saved information regarding your test locker code." Decide 1.5 s.
- Sheets: correct (top team East 4991.29, quantity 618) but slow.
  - "Which team sold the most?": 26 s (decide 1.5 s, answer text 17.0 s).
  - "What is the total quantity?": 20 s (answer text 9.4 s).
- The model stays loaded in the background: no reload after 3 min behind HOME.
  - About 1 GB of it was swapped out: RSS 2.45 → 1.37 GB, swap 0.19 → 1.22 GB.
  - The first ask back took 6.8 s to decide (warm is 1.5 s).
  - Background CPU was 0.01 s/min.
- Listen `[bg]` budget line seen: `[bg] names pass 5.0 s, 187 tokens read, 16 written; 5 of 90 s used in 10 min (cool)`.
- Show conversation (#178): lines show "Someone, just now: …" with a group time "just now".

## Not done

- 60 min Listen with talk playing, and the 2-hour battery run: running next.
- Conversation-log dividers between conversations: not yet seen (needs a gap of 5 min or more in Listen).
