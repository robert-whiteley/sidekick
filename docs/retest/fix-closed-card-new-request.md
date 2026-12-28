# Retest: a closed card takes no new request, saved tool prompts stay (fix/closed-card-new-request)

Not tried on a phone. Pixel 5, typed, Online off, spoken answers off. Allow nothing on a Clock card.
Capture `ReactNativeJS`, `SidekickLlm` and `SidekickPerf`. Before: `docs/retest/phone-results-1227.md`.

1. **[DEVICE]** New chat. "Wake me at 7"; with its card up, "Wake me at 7" again. Pass: a new alarm card for
   07:00, no "That card closed when you wrote again".
2. **[DEVICE]** With that card up, "Weck mich um 6". Pass: a new card for 06:00.
3. **[DEVICE]** With that card up, "Cancel that". Pass: "Cancelled. Nothing was done.", no Clock card.
4. **[DEVICE]** "How many legs does a spider have?", then "Cancel that". Pass: no card for an alarm in Clock.
5. **[DEVICE]** "Wake me at 7", tap Cancel, then "Make it 8". Pass: a card that sets an alarm for 08:00, never
   one that cancels.
6. **[DEVICE]** Set an alarm in the Clock app, then in a new chat "Turn off my alarm". Pass: the card to cancel
   it in Clock, as before.
7. **[DEVICE]** "Who wrote Hamlet?", then "Make it shorter". Pass: the answer in fewer words, no question for a
   text.
8. **[DEVICE: P15 again]** "Set a timer for 5 minutes" (Cancel), "What is 3 times 4?"; force-stop, open, wait 60 s,
   both again. Pass: the second time no `base read` of 411 or 240 characters with `savedMemory=saved`; write
   down the times.
