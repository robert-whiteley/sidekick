# Retest: the rest of the English-only audit (22 Dec 2026, branch fix/english-only-rest)

Nothing here was tried on a phone by the agent that wrote it. The readings are unit tested
(`__tests__/english-only-rest-test.ts`) and benched on the runner (docs/BENCH.md, "English-only
audit, the rest"). These rows need the phone: its own engine supplies the day, unit and
"last week" words and may know fewer than the test machine does. Every row is made up; use
your own words, not the bench's.

1. **[DEVICE]** In German, French, Dutch, Portuguese and Polish, ask for a reminder that
   repeats: every day at a clock time; every week on a named day; every month. Pass: the card
   says the repeat and the clock time each time (never a repeat with the time lost).
2. **[DEVICE]** In English, Japanese and Polish, ask for a reminder on one named weekday at a
   time, and one for tomorrow. Pass: no repeat on the card.
3. **[DEVICE]** In English: "every weekday at 7:30", "every Monday". Pass: as on main and no
   slower.
4. **[DEVICE]** In Dutch: a reminder "morgen om 14 uur", "om 17 uur", "over 2 uur", and an
   event "zaterdag om 11 uur". Pass: 14:00 tomorrow; 17:00 today (tomorrow if it is past);
   two hours from now; Saturday 11:00.
5. **[DEVICE]** In Japanese: a reminder in "2時間後" and one at "15時". Pass: two hours from
   now; 15:00.
6. **[DEVICE: some days of use]** In German, French, Spanish, Dutch, Portuguese, Polish and
   Japanese, ask what you did or who you saw: yesterday, last week, this week, last month. Pass:
   the answer or recap covers that stretch (the log line of the range shows its two ends), not
   the whole of memory.
7. **[DEVICE]** In German, French, Spanish and Dutch, with nothing said in the chat before, ask
   to be caught up after a meeting or a sleep. Pass: the notifications summary. Then ask for a
   summary of your morning in the same languages. Pass: a recap, as before.
8. **[DEVICE]** In German, Spanish, French and Dutch: ask it to forget the last ten minutes,
   the last hour. Pass: the "forget" card of the app's setting, nothing deleted before the tap.
   Then ask it to delete one calendar event and one note in those languages. Pass: as before.
9. **[DEVICE]** In English: "Recap today", "Sum up my day", "What did I miss?". Pass: as on
   main, and no slower (no extra pass in the log).
10. **[DEVICE]** Add an event "for 2 hours", "for 45 minutes" in three languages. Pass: the
    card's end is that long after its start.
11. **[DEVICE: an app showing a date with a month's name in German or French]** Use the assist
    key over it and ask to add it to the calendar. Pass: the date (and clock) on the card.
12. **[DEVICE]** Paste a shopping list of ten short lines in Japanese or Chinese. Pass: it is
    kept as a list (items one to a line), not answered as a story.

## Cannot do

- A catch-up on a named topic outside English ("what did I miss about the trip") can go to the
  notifications summary: the yes or no does not tell it from a plain catch-up.
- Italian "ieri" and other short words for yesterday are read only when the request has enough
  of its language's short words for the detector to be sure.
- Dutch "tot 16 uur" for a setting still goes to the world clock.
- "Until this evening" for a setting outside English, and counts written as words, are as
  they were.
