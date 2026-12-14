# Retest: the first words after the wake word are kept (fix/wake-preroll-1214c)

Nothing here was tried on a phone. Android, Pixel 5. Phone result on b80f74c: after "Hey Sidekick" the first words of the question were lost ("delete the" was missing).

What changed (14 Dec): two places where speech said straight after the wake word could be cut off.

- The spotter fires after the wake word ends. A question's audio began only 400 ms before the voice detector noticed speech, so first words said in the gap between the detection point and the detector (its minimum speech, its threshold) were not in the audio. A line that begins after the detection now reaches back to the detection point, up to 1.5 s before its speech, never into the line before it (`PreRoll.startAfterWake`). The log says `wake handover: the line began N ms after the wake word was heard; its audio starts M ms before its speech`.
- A line that ended before the spotter fired was dropped without speech-to-text as "the wake word alone", however long it was. A line over 1.5 s holds more than "Hey Sidekick" and is transcribed, and the words after the wake word are kept (`WakeCut.ONLY_WAKE_MAX_SAMPLES`).

1. **[DEVICE: Listen, wake word, replay or debug build]** Say, at normal speed with no pause, "Hey Sidekick, delete the [name of a to-do]", ten times. Pass: the question as heard (`question ready`) starts with "delete the" in at least 9 of 10.
2. **[DEVICE: Listen, wake word]** Same with a pause of about half a second after "Hey Sidekick", and with a quick start (the question begins before the cue sound ends). Pass: the first word is kept; a `wake handover` line is logged for each.
3. **[DEVICE: Listen, wake word]** Say "Hey Sidekick." and nothing else. Pass: `wake word alone; the question comes next`; no question is asked.
