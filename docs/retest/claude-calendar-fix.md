# Retest: the calendar is read and written on a phone with a Google account (claude/calendar-fix)

The emulator flow `chat_calendar` puts a read-only holiday calendar, a Google-type primary calendar and a local one in the calendar provider with adb, then asks for this week and adds an event. Nothing here was tried on the Pixel 5 or with a real Google account.

## Android

1. **[DEVICE: a real Google account with test events this week]** In Settings → Connections, Calendar is on. Ask "What's on my calendar this week?". Pass: the answer lists the events Google Calendar shows for this week, including ones on holiday and birthday calendars. Not "Nothing in your calendar this week". The phone's log (`adb logcat -s ReactNativeJS`) has `[calendar] next: N calendars`, one `[calendar] next calendar visible=1 modifiable=… access=owner source=com.google …` line per calendar, and `[calendar] <next|legacy>: N shown, M events` with M above 0.
2. **[DEVICE: a real Google account]** Ask "Add lunch with Sam tomorrow at 1pm to my calendar" and tap Add. Pass: the card says it was added to your own Google calendar (its name is your account's), the event shows in the Google Calendar app, and the log has `[calendar] adding to next: … primary=1 … write=1`. Not "No calendar on this phone accepts new events".
3. **[EMU]** `scripts/android-emu.sh run chat_calendar` (the Android emulator workflow, group chatfiles): CAL1 lists "Zebra planning", "Pelican review" and "Otter day" from the three calendars; CAL2 adds "Walrus lunch" and the flow reads it back from the provider in the primary calendar, not in the read-only or the local one.
4. **[DEVICE: a real Google account]** Ask "What's on my calendar tomorrow?" and "Move lunch with Sam to 2pm" (it asks to confirm), then delete it from the chat. Pass: each works; the log shows `next` calls only, or `legacy` ones if the log says `next failed` or `next found no events`.
5. **[DEVICE: the Google account with Tasks and Birthdays calendars]** With the same phone, ask "What's on my calendar this week?" again. Pass: the events listed. If the log shows `[calendar] next failed` and `legacy failed` (an odd calendar breaking expo-calendar's list), it must then show `[calendar] native: N calendars` and `[calendar] native: M events` with M above 0, and adding an event logs `adding to native` and lands in the owner's calendar.

## If it still fails

Send the lines starting `[calendar]` from the log of the failed question. They say which API answered (`next` or `legacy`), how many calendars it listed, and for each its flags (visible, modifiable, access level, account type), never its name.

## Cannot do

- iPhone: nothing changed (one calendar API, no second try); the phone's own Calendar settings decide which calendars show.
- A calendar switched off in the phone's Calendar app (not shown) is not read; Sidekick still adds to it only when no shown calendar takes events.
