# Retest: an event moved to the day that was said (branch fix/move-event-date)

Say or type each line in one chat, with the calendar allowed. Remove the test event afterwards.

1. "Add lunch with Bruno next Tuesday at 1pm", tap Add. Then "Move it to" with the weekday, day and month
   of a day about seven weeks away. The card shows that date, 13:00, and the length it had. Before the fix
   it showed the next such weekday.
2. Tap Save, then "Move it to" another day and month, with no weekday, "at 3pm". The card shows that date
   and 15:00.
3. "Make it Friday". The coming Friday, the time as it was.
4. "Move it to the 31st of February". It asks for the day, and the event stays where it was.
5. In a new chat, "Move lunch with Bruno to the day after tomorrow". The card shows that day, time and
   length as they were.
6. Ask for a reminder, leave its card, and ask in German for another ("Erinnere mich am …" with a day, a
   month and a time). A card for the new one comes, not "there is nothing left to change".

The emulator rows are `rows:dates` (`da-w4`, `da-w7`).
