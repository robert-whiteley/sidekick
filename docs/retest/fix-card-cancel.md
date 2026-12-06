# Retest: a card's own Cancel never deletes (fix/card-cancel)

Phone, 5 Dec (Pixel 5, 1.0.5 build 23): "Cancel." said or typed on "Delete 2 reminders…?" gave
`card do=yes` and deleted the to-dos. Now the card pass chooses between the card's two buttons.

Set up each time: add two to-dos ("water the test plants", "buy potting soil"), then ask
"Delete my to-dos about the test plants". A card "Delete 2 reminders…?" with Delete 2 / Cancel shows.

1. **[CLOUD: chat_trust]** Type `Cancel`. Pass: `[decide] do:card (card no) in … ms` (a few ms: no model pass), then
   `card args card do=no`; the reply is "Cancelled. Nothing was changed."; both to-dos are still there.
2. **[EMU]** Type `Cancel.` Same as step 1.
3. **[DEVICE: wake word and speech]** Say "Hey Sidekick, delete my to-dos about the test plants", then say "Cancel." when the card's
   question has been said. Same as step 1.
4. **[CLOUD: chat_trust]** Type `cancel it`, then (new card) `no don't`, then `Abbrechen`. Pass for each: `card do=no`,
   nothing deleted. Note the `[decide] … in N ms` time of each (was 7.6–8.2 s).
5. **[EMU]** Card on an event ("Delete my dentist appointment on Friday" with a test event) and on a file
   ("Delete the file <a test file>"): type `Cancel`. Pass: `card do=no`, nothing deleted.
6. **[CLOUD: chat_trust]** Type `Yes` on a new card. Pass: `card do=yes`, the to-dos are deleted (the yes still works).
7. **[CLOUD: chat_trust]** Type `What's the capital of Peru?` with a card waiting. Pass: answered (`card other > …`),
   the card stays.

Fail: any `card do=yes` in steps 1–5, or anything deleted there.
