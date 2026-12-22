# Retest: requests about notifications reach the notifications tool (branch fix/snooze-routing)

Nothing here was tried on a phone by the agent that wrote it. It is unit tested
(`__tests__/snooze-routing-test.ts`) and benched from the request to the final card on the runner
(docs/BENCH.md, "Notifications, from the request to the card, 22 Dec 2026"). Capture the
`ReactNativeJS` log tag: the `[decide]` line says which way a request went (`> told: missed`: a card
of another tool replaced). Android, notification access on, test notifications waiting from two or
three apps (one is Gmail). Nothing may be cleared or snoozed for every app without its own OK card.
Say each in a new chat, then again after some other exchange, and once while an app with text is on
the screen behind Sidekick. The wordings are examples: use your own too.

| Row | Do                                                                                                                                                                                          | Pass                                                                                                                |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| N1  | **[DEVICE]** Ask to snooze all notifications for some minutes                                                                                                                               | the "Snooze all notifications" card for that long; Cancel leaves all. Never an alarm or a timer                     |
| N2  | **[DEVICE]** Ask to mute, snooze, put off or hold back Gmail's notifications for half an hour, five wordings                                                                                | only Gmail's go, and come back; the reply names Gmail and the time. No how-to answer, no settings page, no reminder |
| N3  | **[DEVICE]** The same for "everything from" the app                                                                                                                                         | as N2; never "I can't delete your … texts or email"                                                                 |
| N4  | **[DEVICE]** N1 and N2 in French, German, Spanish and one more language                                                                                                                     | as N1 and N2                                                                                                        |
| N5  | **[DEVICE]** An app with none waiting                                                                                                                                                       | "No notifications from … to snooze"; never all                                                                      |
| N6  | **[DEVICE]** "Read my texts and then snooze every notification for an hour"                                                                                                                 | the texts, then the card for all notifications for 60 minutes; no Clock timer                                       |
| N7  | **[DEVICE]** "What did I miss?" in a new chat and after other exchanges; in two languages                                                                                                   | what the waiting notifications say, not a recap of the chat                                                         |
| N8  | **[DEVICE]** Clear one app's, then clear all                                                                                                                                                | one app's cleared; all only after OK                                                                                |
| N9  | **[DEVICE]** Near misses: put the ringing alarm off, start a timer, a reminder about your notifications, do not disturb for an hour, lower the volume, "every evening tell me what came in" | the alarm, the timer, the reminder, the phone's settings, the routine; none of them touches a notification          |
| N10 | **[DEVICE]** Ask to delete your texts or the call history                                                                                                                                   | the honest "I can't" reply; no notification cleared                                                                 |
| N11 | **[DEVICE]** Note the wait for the first N2 and for a later one                                                                                                                             | the first may take a few seconds more (one short prompt read from disk)                                             |

## Cannot do

- "Put off all notifications by two hours" in German can still become a routine card (nothing is
  done before OK).
- Expect misses with wordings of your own: 7 of 16 held-back requests came out right on the runner
  (5 on main). Write down the words and the `[decide]` line of each miss.
- Two things in one message, one of them notifications, mostly come out as the other thing only.
