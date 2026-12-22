# Retest: read the screen aloud in parts (feat/read-aloud-parts)

The parts and the moves are unit tested (`__tests__/read-aloud-test.ts`, `__tests__/reading-now-test.ts`); the `reading` tool's routing and its action were benched (`new-read-*` in the decide bench with a reading going, `new*:reading` in the fill bench, scored apart). Nothing here was tried on a phone. Use a test page (a settings screen or a long article), not anyone's messages.

## Android, release build (assist screenshot)

1. **[DEVICE]** Open a long article, open Sidekick with the assistant gesture, tap Read aloud on the screenshot bar. Pass: the bar under the chat says "Reading 1 of N"; the headings and buttons of the page are read with a pause between them, not run together.
2. **[DEVICE]** While it reads, tap Skip, then Back, then Pause and Resume. Pass: each moves to the next or previous part, or pauses and goes on from the same part.
3. **[DEVICE]** While it reads, hold the mic and say "skip to the next part". Pass: the voice pauses as soon as the mic opens, then goes on from the next part; no answer bubble and nothing said over it. The bar's number goes up by one.
4. **[DEVICE]** Hold the mic and say "go back, I missed that", then "pause", then "carry on". Pass: back one part, paused (the bar shows the play button), then it goes on from that part.
5. **[DEVICE]** Say "read that part again". Pass: the same part from its start.
6. **[DEVICE]** Say "stop reading". Pass: the voice stops and the bar goes.
7. **[DEVICE]** App language French: say "passe à la suite" while reading. Pass: the next part. Spanish "para la lectura": stops.
8. **[DEVICE]** While it reads, ask "what's the weather tomorrow?". Pass: the reading pauses (bar shows play), the weather answer comes; tapping play goes on from the paused part.
9. **[DEVICE]** With nothing being read, say "next part". Pass: no reading tool is used; the usual answer (nothing breaks).
10. **[DEVICE]** Music playing in another app and a screen being read: say "pause". Pass: the reading pauses, the music does not.

Known from the bench: the sorter took 4 of 7 spoken moves to the reading tool; the rest went to repeat (a French stop, a German "go on", a Spanish "again"). Note which tool a missed one went to.

## Android, SIDEKICK_A11Y=1 build (screen-text service, not in release)

11. **[EMU]** With the screen-text service on and consent given, say "read this screen to me" over another app. Pass: read in parts as above, and the voice moves of 3 to 6 work the same.

## Cannot do

- Hands-free voice chat: the native voice chat's own barge-in decides when the mic opens; a spoken "next" during the reading is heard only when it interrupts the voice.
- iPhone: other apps' screens cannot be read (ADR 0006).
