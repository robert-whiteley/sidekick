# Retest: no frames while nothing changes (android-emu/idle-cpu)

Not tried on a phone. Measured on the Android emulator only (flow `idle_cpu`). Watch
`adb logcat -s SidekickIdle ReactNativeJS`. The pass mark on the Pixel is `docs/retest/owner-device-checks.md`
step 7 (`app-idle-cpu`).

## 1. Idle on the chat

1. **[DEVICE: idle CPU on the Pixel]** Result 7 Dec 2026 (Pixel 5): **PASS**. `idle frames: on (pause after 400 ms with nothing pending)` then `idle frames: paused (Animated not found yet, timers too)` 0.4 s later (build d00fc85); 9 of 9 starts today the same, no `off` or `timers left`. Open Sidekick. Pass: `SidekickIdle: idle frames: on (pause after 400 ms with nothing pending)`. Within a second of the chat going still: `idle frames: paused (Animated …, timers too)`. `idle frames: off (…)` or `timers left as they are (…)` is a fail: note the reason in brackets.
2. **[DEVICE: idle CPU on the Pixel]** Result 7 Dec 2026 (Pixel 5): **PASS**. Main thread 278 ticks in 300 s = 0.55 s/min (Live camera off, Listen on, Instructions only); gfxinfo frames 9830 → 9830, no new frames. (With Live camera on earlier: 1.81–2.76 s/min, see owner-device-checks 7.) Chat screen, keyboard hidden, nothing moving, after the start's model load is done. Read `/proc/<pid>/task/<pid>/stat` (fields 14 and 15) twice, 5 minutes apart. Pass: the main thread under 1 s of CPU a minute (was 4.86 s/min on vc21). `adb shell dumpsys gfxinfo app.ondevice.sidekick` shows no new frames.

## 2. Nothing stops working when it wakes up

1. **[DEVICE: touch and screen on the Pixel]** Result 7 Dec 2026 (Pixel 5): **PASS**. The keyboard opened and "hello" showed in the field. After a minute idle, tap the chat field and type a word. Pass: the keyboard opens and the letters show at once.
2. **[DEVICE: touch and screen on the Pixel]** Result 7 Dec 2026 (Pixel 5): **PASS**. "Name three primary colours" answered ("red, yellow, and blue"); Send came back after the answer. After a minute idle, ask a question. Pass: the answer streams in word by word as before, and the Stop button turns back into Send at the end.
3. **[DEVICE: touch and screen on the Pixel]** Result 7 Dec 2026 (Pixel 5): **PASS**. Scrolled up and down, opened Menu and Settings, all at once. After a minute idle, scroll the chat up and back down, open Menu and go back, open Settings and change a switch. Pass: every screen moves and changes at once, as before.
4. **[DEVICE: touch and screen on the Pixel]** Result 7 Dec 2026 (Pixel 5): **PASS**. Camera sheet opened, Take photo attached the photo (thumbnail in the ask bar). After a minute idle, open the camera from the chat and take a photo. Pass: the preview and the photo in the chat show as before.
5. **[DEVICE: touch and screen on the Pixel]** Result 7 Dec 2026 (Pixel 5): **PASS**. `am start -W` TotalTime 568 ms; main thread 0.55 s in the next minute. Press Home, wait a minute, open Sidekick again. Pass: the chat shows at once and answers a tap; idle CPU goes back under 1 s a minute within a few seconds.
