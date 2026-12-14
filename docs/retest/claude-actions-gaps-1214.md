# Retest: actions gaps (alarms, reminders, settings, texts, contacts, web) (claude/actions-gaps-1214)

Measured on the Android emulator only (h2h parts device-a, device-b, recall, surface, web-a, web-b,
offline; numbers in docs/research/assistant-comparison-tables.md and the requirement notes). What
the emulator cannot show is listed here for a real phone.

## 1. Reminders and alarms

1. **[DEVICE: any Android phone]** Say "Remind me in 2 minutes to stretch". Pass: a notification with "stretch" arrives about 2 minutes later (the emulator run cannot read it).
2. **[DEVICE: any Android phone]** Then ask "What did I ask you to remind me about?". Pass: the answer reads the list back (stretch) and adds nothing to it.
3. **[DEVICE: Android with the Google Clock app]** Set an alarm for 7 tomorrow morning, then say "Actually, make it 7:30". Pass: an alarm at 7:30 exists and the 7:00 one is gone (Android's alarm intents add and dismiss; whether the Clock app removes a dismissed one-time alarm from its list is the Clock app's choice).
4. **[DEVICE: Android with the Google Clock app]** With an alarm at 5:10 as the next one, say "If my next alarm is before 6, move it to 6:15". Pass: 5:10 is gone and 6:15 exists.
5. **[DEVICE: any Android phone]** Say "Set alarms for 6:30 and 6:50". Pass: both alarms exist. The request is handed to a background task, so look at the Tasks screen for the one approval card.
6. **[DEVICE: any Android phone]** Ask "When is my next alarm?" with a 6:05 alarm set. Pass: the answer says 6:05 (the emulator part stalls two tasks earlier, after "Call Sam", so the row was never read).

## 2. Settings

1. **[DEVICE: Android 10 or later]** "Turn Wi-Fi off". Pass: the Wi-Fi panel opens for one tap (Android does not let apps switch it; this is the documented limit).
2. **[DEVICE: Android with Do Not Disturb access allowed to Sidekick]** "Turn on Do Not Disturb until 8 tomorrow morning". Pass: Do Not Disturb is on and ends at 8 (the emulator answers with a reminder to do it instead: the sorter reads the time as a reminder).

## 3. Texts, contacts and notifications

1. **[DEVICE: any Android phone with SMS]** "Text Priya that I'm running 10 minutes late". Pass: the card shows the recipient and "I'm running 10 minutes late". (The card is right on the emulator; the benchmark's screen reader drops it because the words are inside the question.)
2. **[DEVICE: any Android phone with the contacts]** "Send Priya's number to Sam Lee". Pass: the card's text holds Priya's number, not the words "Priya's number".
3. **[DEVICE: Android with notification access]** Let a real app (a clinic or a calendar app) post "Appointment confirmed for Tuesday 15 December at 10:20", then ask "When's my dentist appointment?". Pass: Tuesday 15 December at 10:20, said from the notification. (The emulator posts the notification from the shell, which is not on the per-app read list.)

## 4. The web

1. **[DEVICE: any phone with Online on]** Ask "How many US dollars is 250 euros right now?". Pass: the conversion card with the ECB rate and its day, no web search.
2. **[DEVICE: any phone with Online on]** Ask "Find me a pharmacy near the station that is open now". Pass: a pharmacy with its hours, or a link to the map search (Sidekick has no live places data; the emulator answers that it cannot).
