# Retest on the phone: delete requests and a question in a voice not known

Nothing here was tried on a phone. The cloud benches ran on the real model (docs/BENCH.md, "What
a delete request deletes").

## 1. A reminder deleted by name goes to the reminders list

1. **[CLOUD: chat_trust]** Say or type "Remind me to call the bank tomorrow at 10" and add it.
2. **[CLOUD: chat_trust]** Type "Delete my reminder to call the bank".
   - Pass: the card says "Delete 1 reminder … “call the bank”?" (the reminders list), not a
     calendar card or "I found no event".
   - Log: `[decide] todo_list (…)`. When the sorter first said the calendar, the log line holds
     `delete_event > todo_list`.
3. **[EMU]** Add two reminders ("water the test plants", "call the bank"). Type "Delete the reminder to
   water the test plants" and, while its card waits, type "Delete my reminder to call the bank".
   - Pass: the plants reminder is not deleted; a new card asks about "call the bank".
   - Log: `card other > …` and then `todo_list`.
4. **[EMU]** Type "Delete my dentist appointment on Friday" with such an event in the calendar.
   - Pass: the calendar's delete card, as before (log: `delete_event`).

## 2. A question in a voice not known is answered

Only while no owner's voice is saved (a fresh install, or after Settings › People › forget my
voice): once it is saved, other voices are turned away before the sorter.

1. **[DEVICE: Listen, an unknown voice]** Result 7 Dec 2026 (Pixel 5): **PARTIAL**. Owner's voice, "Hey Sidekick, what's the weather tomorrow?": `[decide] do:weather`, answered and spoken (pass). An unknown voice (laptop TTS "Zira") was dropped before the sorter: `not the owner's voice (similarity 0.25): not taken as a question`, by the owner-only design. "Sidekick, …" without "Hey" in the owner's voice was not heard as the wake word. Listen on, say "Sidekick, what's the weather tomorrow?".
   - Pass: it is answered (or the Online lookup card is offered), not dropped.
   - Log: `[decide] weather` and not `[decide] ignore`.
2. **[DEVICE: Listen, a bystander]** Result 7 Dec 2026 (Pixel 5): **PASS**. Nothing answered: in the second voice the wake word fired but `not the owner's voice` dropped it; in the owner's voice it was `line not transcribed: Instructions only, and not a question`. No `[decide]` ran either time, so the sorter's ignore was not exercised. Say to someone else "My brother says Sidekick is just a fancy timer app."
   - Pass: nothing is answered (log: `[decide] ignore`).
