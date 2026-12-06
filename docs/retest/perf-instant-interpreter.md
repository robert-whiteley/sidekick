# Retest: the interpreter's first turn (perf/instant-interpreter)

Not tried on a phone. Watch `adb logcat -s SidekickInterpret ReactNativeJS`.

1. **[CLOUD: chat_start]** Force-stop Sidekick. Open it and ask "help me talk to someone in German" (the German speech model already downloaded).
2. **[EMU]** Pass: as the interpreter screen opens, `SidekickInterpret: ahead of the first turn: canary de loaded, usual speech models in, N ms`.
3. **[DEVICE: speech timing on the Pixel]** Wait until that line shows, then do a first turn on each side. Pass: "hear" for the first line is about as fast as for later ones (4 Dec: 7.1 s first, 1.6–2.1 s after).
4. **[DEVICE: microphone]** Open the interpreter and tap a mic at once, speak and tap again before the line in step 2 shows. Pass: the turn is heard (it waits for the load); `loading canary …` is logged once, not twice.
5. **[EMU]** A language whose model is not downloaded yet: no "ahead of the first turn" line until the download ends, then one.
