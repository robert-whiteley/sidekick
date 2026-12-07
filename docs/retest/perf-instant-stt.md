# Retest: speech-to-text ready with the mic (perf/instant-stt)

Not tried on a phone. Watch `adb logcat -s SidekickSpeech SidekickLlm ReactNativeJS`.

## 1. The mic used lately: the speech models load at the start

1. **[DEVICE: microphone and load times on the Pixel]** Result 7 Dec 2026 (Pixel 5): **PASS**. Mic used once (Talk button), then force-stopped and opened. Use the mic once (dictate anything). Force-stop Sidekick and open it.
2. **[DEVICE: microphone and load times on the Pixel]** Result 7 Dec 2026 (Pixel 5): **PASS**. `speech models at start: loaded in 2724 ms` at +3.8 s; `sorter prompt at start: prefill done` at +43.6 s (`model loaded at start in 4029 ms`). Pass: `SidekickSpeech: speech models at start: loaded in N ms`, logged before `SidekickLlm: sorter prompt at start: prefill done` (it does not wait for the chat model). Note N, and the `model loaded at start in … ms` beside it: if the chat model's load got clearly slower than 3 s, say so.
3. **[DEVICE: microphone]** Result 7 Dec 2026 (Pixel 5): **PARTIAL**. Tapped as soon as the Talk button showed (+7.6 s after the launch; nothing to tap before that). The whole sentence came out right with no first words missing, but no words showed in the box 3.5 s into speaking. Force-stop, open, tap the mic within 2 s and speak. Pass: the words show in the box while speaking, and none of the first words are missing.
4. **[DEVICE: microphone, 4 minutes idle]** Result 7 Dec 2026 (Pixel 5): **PASS**. `speech-to-text released (idle 180 s)` (13:56). Leave the app open and silent for 4 minutes. Pass: `speech-to-text released (idle 180 s)`.

## 2. The mic not used lately, or a first press before the load

1. **[EMU]** Clear the app's note of the mic (fresh install, or 15 days without the mic). Force-stop and open.
2. **[EMU]** Pass: `speech models at start: the mic was not used lately; they load at the first mic press`.
3. **[DEVICE: microphone]** Tap the mic. Pass: `speech models at the mic press: loaded in N ms`; the words appear after that, with nothing said lost.

## 3. Listen on

1. **[DEVICE: Listen and the microphone]** Result 7 Dec 2026 (Pixel 5): **PASS**. `speech models at start: loaded in 3449 ms`, then `speech models ready for the mic in 77 ms`: one load. With Listen on, force-stop and open. Pass: `speech models at start: already loaded` or one `loaded in` line; never two loads.
