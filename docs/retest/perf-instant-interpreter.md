# Retest: the interpreter's first turn (perf/instant-interpreter)

Not tried on a phone. Watch `adb logcat -s SidekickInterpret ReactNativeJS`.

1. **[CLOUD: chat_start]** Force-stop Sidekick. Open it and ask "help me talk to someone in German" (the German speech model already downloaded).
2. **[EMU]** Pass: as the interpreter screen opens, `SidekickInterpret: ahead of the first turn: canary de loaded, usual speech models in, N ms`.
3. **[DEVICE: speech timing on the Pixel]** Result 7 Dec 2026 (Pixel 5): **PARTIAL**. Stopped partway (owner asked for silence). The canary de model loaded ahead of the first turn in 3328 ms. Hear for the first turn: 3.3 s (German side) and 11.2 s (English side). Later German turns: 4.6 s and 2.2 s, so the first turn was about as fast. But translating took 49–54 s on later turns, against 11–16 s on the first ones. Clips that ended during "Didn't catch that" were not logged. English later turns not yet measured. Wait until that line shows, then do a first turn on each side. Pass: "hear" for the first line is about as fast as for later ones (4 Dec: 7.1 s first, 1.6–2.1 s after).
4. **[DEVICE: microphone]** Open the interpreter and tap a mic at once, speak and tap again before the line in step 2 shows. Pass: the turn is heard (it waits for the load); `loading canary …` is logged once, not twice.
5. **[EMU]** A language whose model is not downloaded yet: no "ahead of the first turn" line until the download ends, then one.
