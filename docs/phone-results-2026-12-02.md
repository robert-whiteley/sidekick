# Phone results, 2 Dec 2026 (vc18 = 1.0.3, sha 1cb6da0: retest, interpreter, battery run)

Measured on the owner's Pixel 5 over adb, using vc18 (run 46858905246).
Sound was allowed for this session. Voices were the laptop's Windows TTS ("Zira" as the owner, "David" as a bystander) and FLEURS human clips (CC BY 4.0, loudness-normalised to −14 LUFS).
These are measurements only. No chats, contacts or other personal content are recorded here.

## Fails (sent to the fixing session)

- Listen burns the CPU while there is talk around. The battery run was stopped at T+68 min.
  - Process CPU was 430–448 s/min (≈7.3 of 8 cores) for the whole 60-minute Listen phase. It was 295 in the interpreter phase and 122 at the start.
  - Hot threads:
    - Four threads named `ncFunctionQueue` (tids 20144–20148) ran at 59–64 s/min each. They were created from Expo's `AsyncFunctionQueue` at launch, and there are 6 of them, which matches `DEFAULT_CPU_THREADS` in `LlmEngine.kt`.
    - Tid 20161 ran at 67–69 s/min. Its Java name keeps climbing (Thread-3528 → 16721 → 20160), so a native thread re-attaches to the JVM ~3–4 times a second.
    - All of them went quiet (process 12.7 s/min) once the talk stopped. So the chat model is generating almost non-stop while people talk.
  - Prime suspect: the live conversation notes and kind passes (`conversation-notes.ts`, `askLlmInBackground`).
    - The Timeline had a "Conversation notes" entry every 1–3 min (e.g. 11:44, 11:46, 11:49 … 12:21, 12:23, 12:24, 12:24, 12:26).
    - The talk was 201 background lines in 60 min.
    - The logcat buffer had already rolled, so there are no per-pass timings.
  - Batterystats, 78 min: Sidekick ≈1249 mAh estimated.
    - cpu 954 mAh (6 h 52 m of CPU time), screen 190, audio 97, gnss 6.6.
    - GNSS was on for the whole 1 h 18 m.
    - Actual drain was 508–531 mAh, even with USB still supplying power.
  - Real level 89% → 65% in 78 min with USB connected. The charge counter fell 1 927 784 → 1 444 048 µAh (−484 mAh). current_now was −230 to −580 mA net, while charging.
- Battery test method: `dumpsys battery unplug` stops all battery updates. Level and temperature stayed frozen at 89% / 31.3 °C, so the ≤45 °C guard was blind. The real values (sysfs) were 65% at the end, with the CPU at 38–40 °C and the battery at 33 °C. Next time read `/sys/class/power_supply/battery/{capacity,temp}`.
- The USB link dropped at ~12:30 for ~9 min. The phone didn't reboot (uptime unchanged) and the app didn't crash (same pid since 10:17). This was probably on the host side; noted only because it cut the run.
- False wake: the bystander's "Hey sidekicks are useful in films." was answered ("Please provide more context…"). The owner-voice similarity was 0.18.
  - Wake lines skip the owner check: `mustCheck = ownerKnown && !ownerHeard && (commandsOnly || !byWake)` in `MicLoop.kt` `handleLine`.
- Short bystander line in the follow-up window: David's "Okay." was answered and labelled "You". The voiceprint is null for clips under 0.5 s, and `OwnerAsk.accepts` lets null through. His "Sure, sounds good." was rejected (0.19). PASS.
- The owner's short follow-up "Yes." worked 0 of 3 times. One was rejected at similarity 0.11. Two were dropped silently after smart turn (p=0.80), probably under `MIN_TRANSCRIBE_SEC` 0.4 (a silent return). "Yes, please." worked 1 of 2.
- Cold ask after force-stop: decide 29 956 ms. The short first-ask prompt from #167 wasn't used. The answer came ~39 s after send, 52 s from launch.
- Idle in front, keyboard hidden: process 5.06 s/min, main thread 4.72, USBMonitor 0.22, JS 0.1, 0 frames. The Settings screen is the same (main 4.60). In the background: 0.28.
- Interpreter, German → English (Parakeet v3, no language forcing):
  - Normalised clips:
    - Clip 2: CER 2.5%, correct sense.
    - Clip 1: CER 8%, partly wrong sense.
    - Clip 3: CER ~50%, mixes in English ("Der Sculpt of vier Hundertmäßig über Cabo in the Walker Syntra").
  - Quiet raw clips (~−30 dB) came out as English nonsense ("Is it bothered the inside?", "There's cut up here.").
  - Hear 1.9–3.2 s, translate 4.6–6.5 s.
- Receipt photo: the total (8.40) was right, but it first did `do:look`. The "live camera is off" reply showed first, and it called the receipt a menu. 29 s. Partial fail.
- Forget in the same chat, right after "Remember that my test locker code is 2468":
  - "Forget my test locker code." went to `do:remember`. It saved a new fact and replied "Got it, I'll remember that."
  - "Please forget the test locker code I told you." replied "nothing was forgotten".
  - In a new chat it works (see OK).

## Minor

- After BACK (activity gone) with Listen on, the mic still hears ("question ready" ×3), but nothing answers. After HOME it works.
- German interpreter: no German TTS voice on the phone, so the output is text only. "Get voice" opens Google's TTS install screen.
- Japanese → English: 群島 (archipelago) was translated as "Gunma".
- Sheets: answers were correct but slow. 55 s after a model reload (decide 35.4 s), then 21–24 s warm (decide 1.8 s, ask text 11–16 s).
- `question ready 407160 ms after the speech ended (speech-to-text 918 ms)` at 12:24:43, for an ask that was answered normally. The "speech ended" mark looks stale.
- A "Is this <contact name>?" match card appeared on a Listen-made person.

## OK

- The vc18 install was OK.
- Wake ask with the app in front: decide 2.2 s, voice after 6.6 s.
- Wake ask with the app in the background via HOME: decide 3.6 s, voice after 6.2 s.
- The bystander's real wake ask (weather) was answered, by design, labelled "TV or radio".
- Owner at speech rate −7: question ready 2.9 s after the speech ended (speech-to-text 1.24 s), decide 3.2 s, no stuck "Thinking".
- During the battery run, all 6 wake asks in Listen were answered, 2 of them through the calculator. Decide 1.65–4.1 s, voice after 6.0–10.3 s.
- Interpreter, Japanese (nemo_ctc ja):
  - JA → EN, human clips: CER ~0 / 0 / 2.5% (ピエトル). Hear took 14.8 s on the first, cold turn, then 1.5–2.8 s. Translate 3–6.5 s.
  - EN → JA: correct. Hear 1.8–2.6 s, translate 6.6–7.7 s, first sentence spoken at 5.2–5.7 s.
    - Four sentences: the first was spoken at 5.4 of 8.8 s, so early speech works.
    - The Japanese voice is ja-jp-x-multi-seanet (neural). Nobody listened to judge its quality.
  - The battery run did 11 turns back to back with no stall.
- Interpreter, English → German (human clips): CER 0, correct. Hear 1.2–1.5 s, translate 7.4–9.3 s.
  - Zira, 2 sentences: the first was spoken at 9.4 of 10.6 s.
- The German speech model download (487 MB) took ~5 min, including unpacking.
- New chat drops the attachment.
- 60-page PDF: "60 pages (From the first 6 pages of 60.)", 30 s.
- Sheets: the columns, the quantity total 618 and the top team (East 4991.29) were all correct.
- Forget in a new chat gives a card, then "Forgot 1 saved fact". Recall afterwards finds nothing.

## Not done

- The idle-in-front (20 min, Listen off) and background screen-off (~30 min) parts of the battery run. The run was stopped after the USB drop, and the fixing session asked not to restart it because a Listen CPU fix is coming.
- Battery % per 10 min: the reported level was frozen by `unplug` (see above). Charge-counter drop per ~10 min:
  - Interpreter: 41 mAh (9 min).
  - Listen: 66, 60, 57, 58, 65 mAh.
  - Last 19 min: 136 mAh (included the USB drop).

## Correction

- An earlier interim message called the English human-speech result ("But there are" truncated, "Didn't catch that" ×2) minor. Those clips were invalid: one was a truncated 1.2 s file and the other played at −58 dB. With valid normalised clips, English recognition was CER 0.

## Cleanup

- Listen off.
- Settings are back to the baseline: Online on, Suggest follow-ups on, Speak answers on, Stop listening by itself off, Understand other languages off, Instructions only off, Show conversation on, speed 100%, Natural voice, font 1.0, dark mode, auto-rotate on.
- Deleted from Memory: the Listen-made people, the TV/radio voices and today's Timeline entries. Dismissed 30 suggested to-dos.
- "Forget my voice" is done.
- `dumpsys battery reset` is done.
