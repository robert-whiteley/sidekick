# Retest: overlapping starts (perf/instant-races)

Not tried on a phone. Watch the log with `adb logcat -s ReactNativeJS`.

## 1. Listen switched off during its permission prompt

1. **[DEVICE: Play-installed permission prompt]** Result 7 Dec 2026 (Pixel 5): **PASS**. Done with `pm revoke … RECORD_AUDIO`. Afterwards the Listen switch still showed on until tapped (stale), then off. In Android settings, take the microphone permission from Sidekick (App info › Permissions › Microphone › Don't allow).
2. **[DEVICE: Play-installed permission prompt]** Result 7 Dec 2026 (Pixel 5): **PARTIAL**. Listen tap → "Allow Sidekick Replay to record audio?" prompt. Two taps on the Listen switch behind the prompt, then Allow. The modal prompt took the taps, so the race was not hit. Open Sidekick, tap Listen. While the permission prompt is up, tap Listen again (behind the prompt this may need a quick double tap), then tap Allow.
3. **[DEVICE: Play-installed permission prompt]** Result 7 Dec 2026 (Pixel 5): **NEEDS A PERSON**. The behind-the-prompt tap never reached the switch from adb (modal dialog), so no `[listen] switched off while it started` line; Listen ended on after Allow. Pass: Listen shows off and stays off after 5 s; no Listen notification. Log: `[listen] switched off while it started; stopped again`.
4. **[DEVICE: Play-installed permission prompt]** Result 7 Dec 2026 (Pixel 5): **PASS**. After Allow, Listen shows on and stays on. Tap Listen once more. Pass: it turns on and stays on as before.

## 2. Two shares in quick succession

1. **[EMU]** In Files, share a large PDF to Sidekick, then at once (within a second) share a small text file or photo.
2. **[EMU]** Pass: the composer shows the second one, not the first. If the first finished opening last, the log shows `[share] an earlier share opened after a later one; the later one is kept`. "Opening the file…" goes away once the second has opened.
