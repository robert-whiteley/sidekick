# Retest: usable at once (perf/instant-queue)

Not tried on a phone. Watch the log with `adb logcat -s ReactNativeJS SidekickLlm`.

## 1. Send while the model loads

1. **[CLOUD: chat_start]** Force-stop Sidekick. Open it and at once type a question and press Send (within 2 s).
2. **[EMU]** Pass: the question shows at once as a faded bubble marked "Getting ready, sends by itself", with Edit and Remove and no Send now. It is then asked by itself. While the sorter's prompt is still being read in, the answer bubble says "Getting ready… N s", then the answer comes.
3. **[EMU]** Send two more while the first waits. Pass: answered in the order sent, each once.
4. **[CLOUD: chat_start]** Log, pass: one line each of `[start] chat on screen`, `[start] model ready`, `[start] sorter prompt ready`, `[start] first message sent`, `[start] first answer`, each with `+N ms`.

## 2. Ask by voice from the tile or widget on a cold start

1. **[DEVICE: Quick Settings tile or widget, cold start]** Force-stop. Tap the Quick Settings tile (or the widget's mic).
2. **[DEVICE: Quick Settings tile or widget, cold start]** Pass: "Listening" shows as soon as the chat is drawn, before `[start] model ready` in the log (before, it came after). Say a question; it is asked once the model is ready.

## 3. A short absence loses nothing

1. **[CLOUD: chat_start]** Force-stop, open, send a question at once, then press Back (or Home and swipe the app away) before it is answered.
2. **[CLOUD: chat_start]** Open Sidekick again within 10 minutes. Pass: the question is there as a waiting bubble and is asked by itself, once. Log: `[ask] 1 waiting messages from the last open`.
3. **[EMU]** Type half a question, press Home, swipe the app away, open again. Pass: the words are back in the box.
4. **[EMU]** Repeat step 1 with Off the record on. Pass: nothing comes back.
5. **[EMU]** Repeat step 1 but wait 11 minutes. Pass: nothing is asked.

## 4. No double input

1. **[CLOUD: chat_start]** Double-tap Send quickly on a typed question. Pass: one question, one answer.
2. **[CLOUD: send_queue]** While an answer is being written, send another. Pass: it waits ("Next") and is answered after; nothing is dropped.
