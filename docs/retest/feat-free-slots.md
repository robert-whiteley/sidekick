# Retest: "When am I free?" (feat/free-slots)

The gaps are worked out in code (`calendar-logic.ts` `freeSlots`, unit tests in `__tests__/calendar-logic-test.ts`) from the events the calendar tool already reads; the sorter and the argument pass were benched (`new-free-*` in the decide bench, `new*:calendar` in the fill bench, scored apart). Nothing here was tried on a phone. Use a test calendar with made-up events only.

## Android and iPhone

1. **[DEVICE: a test calendar with two timed events tomorrow, 10:00 to 11:00 and 14:00 to 15:30]** Ask "When am I free tomorrow?". Pass: the reply lists 08:00 to 10:00, 11:00 to 14:00 and 15:30 to 20:00 with their lengths, says "between 08:00 and 20:00", and the card under it shows the same three rows ("Free until …"). The log has `[calendar] free: 2 events, 3 gaps`.
2. **[DEVICE: same calendar]** Ask "Find me a free two hour slot tomorrow". Pass: only gaps of 2 h or more (08:00 to 10:00 and 15:30 to 20:00), and the reply says "of 2 h or more".
3. **[DEVICE: same calendar]** Ask "Am I free tomorrow afternoon?". Pass: only time after 12:00 is listed (12:00 to 14:00, 15:30 to …).
4. **[DEVICE: add an all-day event tomorrow]** Ask question 1 again. Pass: the all-day event does not take the day away; the same gaps are listed.
5. **[DEVICE]** In Settings → Assistant → Calendar, turn Working hours on with 09:00 to 17:00. Ask question 1 for a weekday. Pass: the gaps run from 09:00 and end at 17:00, and the reply says "within your working hours (09:00 to 17:00)". Ask for Saturday: 08:00 to 20:00 is used.
6. **[DEVICE]** Say "Set my working hours to start at 8:30". Pass: the setting changes (Undo offered) and the Working hours start box shows 08:30.
7. **[DEVICE]** Ask in Spanish "¿Cuándo tengo tiempo libre el jueves?" and in German "Wann habe ich morgen Zeit?". Pass: free time is listed, not the day's events.
8. **[DEVICE: calendar permission not granted]** Ask question 1. Pass: Sidekick asks for the calendar permission, as for "What's on my calendar?".

## Cannot do

- Busy or free as marked on an event (the event's "show as" field) is not read: every timed event counts as busy and every all-day event as free.
- Working hours are Monday to Friday; other working weeks are not set.
