# Retest: queued question survives a kill, older chat loads, database re-key (fix/queue-persist-chat)

Not tried on a phone. Watch the log with `adb logcat -s ReactNativeJS`.

1. **[DEVICE: Pixel 5]** Force-stop, open, send a question at once while "Getting ready" shows, force-stop 8 s later (before any words), open again. Pass: the question is in the chat as a waiting bubble, `[ask] 1 waiting messages from the last open`, and it is answered once when the model is ready.
2. **[DEVICE: Pixel 5]** Open after updating. Pass: no `[db] re-key undone` line. The first start after the update logs `[db] re-keyed to the raw key in N ms`; every later start logs `opened in N ms` clearly under the old 835 ms (no passphrase key derivation), schema kept.
3. **[DEVICE: Pixel 5]** With a chat of 50 or more exchanges, fling to the top and let go. Pass: older messages load above without the view jumping, again on the next fling, until there are none.
4. **[DEVICE: Pixel 5]** Send 18 typed questions one after another, each straight after the previous answer. Pass: each shows in the chat at once and is answered; no `[ask] send ignored` line. (A question sent while a photo description was still ending used to show only after up to 5 s.)
5. **[DEVICE: Pixel 5]** "Put lunch with Sam on Friday at 1 pm in my calendar" with Ask before using other apps ON (default). Pass: the card says "Tap Add when it looks right" (no countdown promised) and Add writes it. With it OFF, the card says "added in 5 seconds unless you tap Cancel" and it is added by itself.
6. **[DEVICE: Pixel 5]** Ask "Set an alarm for 7", force-stop right after the alarm tool runs, reopen. Pass: the question is not asked again (no second alarm), the chat shows "Interrupted — check before trying again.", log `[ask] an interrupted message with a started action is not asked again`.
