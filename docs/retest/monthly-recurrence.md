# Retest: monthly recurrence and end dates for routines and reminders (feat/monthly-recurrence)

Nothing here was tried on a phone yet. Built and unit-tested only (`__tests__/monthly-recurrence-test.ts`,
`__tests__/repeat-end-tools-test.ts`, `__tests__/routines-tool-test.ts`). Plan audit 21 Dec, item 15
(ROADMAP "Monthly recurrence and end dates for routines and reminders").

What changed:

- Routines have a monthly schedule (a day of the month at a time; the 29th to 31st fall on the last
  day of a shorter month). A rule the routine reader does not read ("on the 1st of every month") is
  read the way a reminder's is (repeat-logic.ts).
- Routines (scheduled and triggered) and repeating reminders can end: the reminder and routine tools
  have an `until` argument the argument step fills ("until June"); it is read by the same time
  reader as a start, a day alone ending at the end of that day. Its words are never read as the start.
  Words the reader cannot read are asked once more, then asked about ("When should it stop?"); an end
  before the first time is asked about.
- Cards show the end: the approval card's `until:` line with the day it reads as, the routine card
  ("Every month on the 1st at 09:00 until …"), the routines list in Settings, the reminders list.
- Scheduling: an ended routine has no alarm, message rule or trigger (routines-store plan). A
  repeating reminder with an end is scheduled as its next 12 dated alerts up to the end (a repeating
  OS trigger never stops); the times after are added at the next sync (app start or any reminder
  change). A repeating reminder whose next time is past its end is closed (done).
- iPhone: routines do not exist there (ADR 0006). Reminders in Apple Reminders get the repeat (it was
  dropped before when it came as its own argument) and the end as the recurrence's end date;
  Sidekick's own reminders end through dated notifications as on Android.

Rows (Android, Pixel 5 unless said; type or say each, with spoken answers on for the spoken rows):

1. **[DEVICE: Pixel 5]** Say "Hey Sidekick, on the first of every month at 9am tell me my budget".
   Pass: the card says "Set up this routine? Every month on the 1st at 09:00: tell me my budget."; after
   Set up, Settings → Assistant → Routines lists "Every month on the 1st at 09:00".
2. **[DEVICE: Pixel 5]** Type "Every day at 7am until 31 January, tell me the weather". Pass: the card
   says "Every day at 07:00 until Sun 31 Jan …" and the action has no "until" words; after Set up the
   routines list shows the end.
3. **[DEVICE: Pixel 5]** Set up "every 15 minutes until today, tell me the time" (or a daily routine
   ending today), wait past midnight, and read logcat (`[routines]` lines): Pass: no alarm for it the
   next day and it does not run; the list still shows it with its end.
4. **[DEVICE: Pixel 5]** Say "Remind me to pay rent on the 1st of every month at 9am until June". Pass:
   the reply says "… on day 1 of every month at 09:00 until Wed 30 Jun 2027" (the first time is 1 Jan,
   not 1 June); the reminder card's `until:` line shows the day; the to-dos list shows the repeat and
   the end. A month alone counts to its last day, so June's rent is still in: the last alert is 1 June.
5. **[DEVICE: Pixel 5]** Say "Remind me to take my pills every day at 8am until next Friday", then run
   `adb shell dumpsys alarm | grep -c sidekick` before and after (or open Settings → Apps → Sidekick →
   Notifications). Pass: one dated alert per day up to Friday and none after; after Friday's alert the
   reminder is done in the to-dos.
6. **[DEVICE: Pixel 5]** Say "Remind me to stretch every day at 3pm until whenever". Pass: Sidekick asks
   "When should the reminder stop? Say a day, e.g. 31 March." and sets nothing.
7. **[DEVICE: iPhone]** With Settings → Reminders in: Apple Reminders, say "Remind me to pay rent on the
   1st of every month until June". Pass: the Reminders app has it repeating monthly with an end date in
   June; Sidekick's reply says "on day 1 of every month until …".
8. **[DEVICE: iPhone]** With Sidekick's own list, say "Remind me to water the plants every Sunday at 6pm
   until the end of January". Pass: the reply names the end; Settings → Notifications → Sidekick shows
   scheduled alerts only up to the end (or none fire after it).
