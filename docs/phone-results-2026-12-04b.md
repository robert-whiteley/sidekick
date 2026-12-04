# Phone results, 4 Dec 2026 (b): vc22 (1.0.4, sha b0b2d97)

Measured on the owner's Pixel 5 over adb, using the Play-signed APK from play-apk run 47438268448 (artifact sidekick-22), installed with `-i com.android.vending`.
Voices came from the laptop's Windows TTS and from FLEURS human clips (CC BY 4.0, loudness-normalised to −14 LUFS).
These are measurements only. No chats, contacts or other personal content are recorded here.

## OK

- Interpreter speech plays (#193/#196).
  - German output was spoken through Google TTS (AudioTrack about 6 s). No "not bound to TTS engine" errors.
  - No "Get voice" prompt showed, because a German voice is already installed, so the prompt itself wasn't seen.
  - Spanish and French output were spoken too: first sentence at 5560 and 5027 ms.
- Canary German (#195).
  - The Canary download (154 MB) showed and finished.
  - Normalised clips: clip 1 CER 0, clip 2 CER 0 ("Kennzeichnung" right), clip 3 close ("Der Skotap Bus fährt regelmäßig über Cabo Daroka nach Sintra").
  - No German clip was flagged as "came out as English".
  - Quiet raw clips (~−30 dB) were understood: `clip canary de: -53.0 dBFS, gain 28.0 dB, speech pieces 2` and `-59.3 dBFS, gain 30.0 dB, speech pieces 1`.
  - Silence: `speech pieces 0`, then "Didn't catch that. Tap the mic and try again." No made-up text.
  - Hear 1.7–4.1 s (Parakeet was 1.3–1.6 s), translate 5.2–6.6 s.
- Italian (Parakeet, new language test): 6 of 6 clips right, normal and quiet, none flagged. Download 487 MB.
- English → German, Spanish and French: correct.
- Cold first decide (#194), force-stop then ask at once:
  - `sorter prompt at start: prefill start (10418 chars, +3200 ms)`, `prefill done in 31723 ms (+34924 ms)`.
  - `[decide] answer (answer) in 1708 ms (sorter prompt: hit)`.
  - The ask was sent at +11 s and answered at +44 s (vc21: +62 s).
- Listen `[bg]` budget (#198): highest seen was 47 of 90 s. No overshoot, and nothing held back. Only a short Listen stretch ran (see "Not done").

## Fails

- Idle in front, keyboard hidden: still 4.86 s/min (main thread 4.52), 0 frames.
  - Same profile as vc21: `Choreographer.doFrame` 58.7%, `FabricUIManager$DispatchUIFrameCallback.doFrameGuarded` 36.8%, then `schedule → requestNextVsync`.
  - Cause: React Native 0.88.1 `FabricUIManager.java`, `DispatchUIFrameCallback.doFrameGuarded` ends with `finally { schedule(); }`, so it re-posts every vsync while resumed, even with nothing to mount.
  - Fix: patch it (patch-package) to re-post only when mount items or animations are pending, and to schedule again when new work arrives.
- Cold first prefill of the 10 kB sorter prompt takes 32 s. It is now done before the first ask, but an ask sent within 30 s of launch still waits for it.
- Italian translation: "Africa del Sud Ovest" came out as "Sub-Saharan Africa".

## Not done

- "Stop" barge-in (#197), card question spoken and answered by voice, and "Ja, lösch es" on a card (#190).
  - Blocked: the tests ran after 23:00, and "Quiet at night" (on, the default) kept answers silent: `[ask] asked aloud, not answered aloud: quiet hours or Do Not Disturb`. That setting was not changed.
- 60 min Listen CPU run (#198). Same reason; it needs spoken answers and the day time.

## Cleanup

- Listen off. Laptop volume back to 16%. Phone lock released.
