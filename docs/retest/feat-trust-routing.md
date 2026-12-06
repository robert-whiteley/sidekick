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

1. **[DEVICE: Listen, an unknown voice]** Listen on, say "Sidekick, what's the weather tomorrow?".
   - Pass: it is answered (or the Online lookup card is offered), not dropped.
   - Log: `[decide] weather` and not `[decide] ignore`.
2. **[DEVICE: Listen, a bystander]** Say to someone else "My brother says Sidekick is just a fancy timer app."
   - Pass: nothing is answered (log: `[decide] ignore`).
