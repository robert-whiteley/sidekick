# Retest: calendar, contacts, reminders, clock depth (feat/int-pim)

Nothing here has been tried on a real phone. Steps for the owner.

## Android

1. **[DEVICE: a real Google account (the invitation)]** "Add dinner with Sam on Friday at 7pm, every week, remind me an hour before, in my Work calendar." The card lists the repeat, the reminder, the calendar and the invitee with their email. Tap Add: the event is in that calendar, repeating weekly with a reminder, and Sam is an attendee (Google Calendar sends the invitation: check Sam gets it).
2. **[EMU]** Same with a name that has two emails: Sidekick asks which. With a name not in contacts: it asks for the email. Pass: no invitation is made at a guessed address.
3. **[EMU]** "Add a calendar entry called Test on a calendar called Holidays": the card fails with a message listing your calendars.
4. **[EMU]** Switch Calendar permission off in system settings, then "Add lunch tomorrow at 1". Pass: the calendar's own new-event screen opens filled in (no permission asked); log line shows no permission error.
5. **[EMU]** "Set an alarm for 6:45 on weekdays": Clock shows a 06:45 alarm repeating Mon to Fri.
6. **[EMU]** "Remind me on the 1st of every month to pay rent", "remind me every year to renew the passport": listed as "on day 1 of every month" and "every year" in the to-dos; the notification fires at the time (MONTHLY/YEARLY triggers; a 29th to 31st one is a dated alert renewed when Sidekick runs).
7. **[EMU]** "Add Priya Shah, 07700 900123, birthday 12 March, address 1 High Street Leeds": the Contacts form opens with the birthday and address filled. "Change Sam's birthday to 3 May": the card says "Birthday: 3 May (replaces a birthday already there)"; after Change the contact shows it.

## iPhone

1. **[DEVICE: iPhone]** "Set a timer for 1 minute": the reply says it is Sidekick's own notification; it arrives after a minute with a sound (lock the phone). "Cancel the timer" before it ends: no notification arrives.
2. **[DEVICE: iPhone]** Event with an invitee: the Calendar event screen opens with the title, time, repeat and reminder filled in; Sidekick says to add invitees there. Pass: nothing is saved until you tap Add.
3. **[DEVICE: iPhone]** Allow only "Add events only" calendar access (iOS 17+): a new event still works through the event screen.
4. **[DEVICE: iPhone]** Repeat, reminder, contact birthday as on Android (Apple Reminders list: monthly and yearly recurrences appear in the Reminders app).

## Cannot do

- iPhone: no alarms (no public API), no inviting people from the app, timers can be muted by the silent switch.
- Android: events cannot repeat "every weekday" (the calendar provider through expo-calendar takes only daily, weekly, monthly, yearly).
- Not built: contact groups, contact vCard sharing (Share work), the contact picker for "which Sam", location reminders on iPhone.
