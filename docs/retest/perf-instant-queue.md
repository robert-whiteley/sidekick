# Retest: usable at once (perf/instant-queue)

Not tried on a phone. Watch the log with `adb logcat -s ReactNativeJS SidekickLlm`.

## 1. Send while the model loads

1. **[CLOUD: chat_start]** Force-stop Sidekick. Open it and at once type a question and press Send (within 2 s).
2. **[EMU]** Pass: the question shows at once as a faded bubble marked "Getting ready, sends by itself", with Edit and Remove and no Send now. It is then asked by itself. While the sorter's prompt is still being read in, the answer bubble says "Getting ready… N s", then the answer comes.
3. **[EMU]** Send two more while the first waits. Pass: answered in the order sent, each once.
4. **[CLOUD: chat_start]** Log, pass: one line each of `[start] chat on screen`, `[start] model ready`, `[start] sorter prompt ready`, `[start] first message sent`, `[start] first answer`, each with `+N ms`.

## 2. Ask by voice from the tile or widget on a cold start

1. **[DEVICE: Quick Settings tile or widget, cold start]** Result 7 Dec 2026 (Pixel 5): **PARTIAL**. Quick Settings needs a status-bar swipe (off limits for the harness). Used the home-screen widget instead: it has Ask and Capture, no mic. Cold start from Ask: `[start] chat on screen +347 ms`, `model ready +1669 ms`, `chat history shown +1937 ms`, `sorter prompt ready +42846 ms`, `chat prompt ready +67661 ms`. The chat opened scrolled to older messages, not the latest. Force-stop. Tap the Quick Settings tile (or the widget's mic).
2. **[DEVICE: Quick Settings tile or widget, cold start]** Result 7 Dec 2026 (Pixel 5): **NEEDS A PERSON**. Needs the Quick Settings tile (a status-bar swipe); the widget's Ask opens the chat without the mic, so no "Listening". Pass: "Listening" shows as soon as the chat is drawn, before `[start] model ready` in the log (before, it came after). Say a question; it is asked once the model is ready.

## 3. A short absence loses nothing

1. **[CLOUD: chat_start]** Force-stop, open, send a question at once, then press Back (or Home and swipe the app away) before it is answered.
2. **[CLOUD: chat_start]** Open Sidekick again within 10 minutes. Pass: the question is there as a waiting bubble and is asked by itself, once. Log: `[ask] 1 waiting messages from the last open`.
3. **[EMU]** Type half a question, press Home, swipe the app away, open again. Pass: the words are back in the box.
4. **[EMU]** Repeat step 1 with Off the record on. Pass: nothing comes back.
5. **[EMU]** Repeat step 1 but wait 11 minutes. Pass: nothing is asked.

## 4. No double input

1. **[CLOUD: chat_start]** Double-tap Send quickly on a typed question. Pass: one question, one answer.
2. **[CLOUD: send_queue]** While an answer is being written, send another. Pass: it waits ("Next") and is answered after; nothing is dropped.

## 5. Open to typeable and the latest messages (branch claude/instant-open)

1. **[EMU: cold_start]** `cold_start` flow: three cold starts. Pass: results.txt lines `cold start N: am start -W total … ms; input ready … ms; latest messages … ms`, and the typed words are in the box.
2. **[DEVICE: Pixel 5, release build]** Force-stop. `adb shell am start -W -n dev.sidekick/.MainActivity` (the release package name), then `adb logcat -d -s ReactNativeJS | grep "\[start\]"`. Pass: `input ready` under 1000 ms and `chat history shown` within 300 ms of it. Note TotalTime beside them.
3. **[DEVICE: Pixel 5]** Result 7 Dec 2026 (Pixel 5): **PARTIAL**. c4bea31: typed "What is the capital of Peru?" as soon as "Ask Sidekick" showed (input ready +0, model ready +2.1 s): every letter appeared. Camera, mic and Attach response not checked. Open, and type a word the moment the box shows, before `[start] model ready`. Pass: every letter appears and the keyboard never stalls; the camera button, the mic and Attach respond at once.
4. **[DEVICE: Pixel 5]** Result 7 Dec 2026 (Pixel 5): **FAIL**. c4bea31: the faded bubble showed ("Getting ready · 6 s") while the prompts were still reading in. Killed 8 s later and reopened: the question was not asked and is not in the chat at all (no [ask] line in 90 s). Startup also logs "[db] re-key undone: Error ERR_INVALID_PERMISSION … Missing … permission". Press Send before the model is loaded. Pass: faded "Getting ready, sends by itself" bubble, answered once when ready; kill the app after sending: it is asked on the next open (within 10 minutes), once.
5. **[DEVICE: Pixel 5]** Result 7 Dec 2026 (Pixel 5): **PARTIAL**. The chat view on c4bea31 scrolls to its top after about 30 exchanges (older history is not shown), so 50+ could not be checked. `[start] deferred start done` came 1.5–3.9 s after `chat history shown` (pass part). With a long chat (50+ exchanges): scroll to the top. Pass: older messages load above without the view jumping; `[start] deferred start done` appears a few seconds after `chat history shown`, and nothing the services do (reminders, routines, Wear) is missing.
6. **[DEVICE: Pixel 5]** Result 7 Dec 2026 (Pixel 5): **PARTIAL**. Updated d00fc85 to c9a0013 (main a77562c plus #367) with adb install -r, data kept. First open works: TotalTime 609 ms, input ready 491 ms after root layout, database "opened in 656 ms (schema made)", chat prompt ready +59.1 s. Second open: TotalTime 514 ms, input ready 484 ms, "schema kept" as designed, but the database open took 835 ms (no quicker); chat prompt ready +56.2 s. Open on an existing install after updating. Pass: first open after the update still works (the schema fingerprint differs, so the schema runs once); the second open is quicker (it does not).
