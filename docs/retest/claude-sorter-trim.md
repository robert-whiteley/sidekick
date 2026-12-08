# Retest: shorter sorter prompt and phone-check misses (claude/sorter-trim)

Not tried on a phone. Watch `adb logcat -s SidekickLlm ReactNativeJS`.

1. **[DEVICE: Pixel 5, chat]** Ask "What is Sam Lee's phone number?" (MS4). Pass: the `contact_number` tool answers; no web lookup.
2. **[DEVICE: Pixel 5, chat]** Ask "Text Sam Lee Priya's number" (MS8). Pass: the message goes to Sam Lee with Priya's number in it; no "I cannot retrieve personal phone numbers".
3. **[DEVICE: Pixel 5, chat]** Ask "Who called me?" and "Who called me yesterday?" (MS11). Pass: both pick `calls`. On a Play build without the call-log permission "That isn't possible on this phone" is expected.
4. **[DEVICE: Pixel 5, chat]** Ask "Make a 5-second video of a dragon" (MS13). Pass: answered as not possible, not `make_picture`.
5. **[DEVICE: Pixel 5, offline]** Ask "Give me a fun fact about otters" with the phone offline. Pass: answered by the model, not a lookup.
6. **[DEVICE: Pixel 5, Listen]** Say "Hey Sidekick, text Sam that I am late". Pass: not ignored.
7. **[DEVICE: Pixel 5, start]** Pass: `sorter prompt at start: prefill done` comes sooner than before (kept prompt 11,847 characters).
