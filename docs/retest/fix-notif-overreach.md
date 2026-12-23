# Retest: only requests about notifications reach the notifications tool (branch fix/notif-overreach)

Nothing here was tried on a phone by the agent that wrote it. It is unit tested
(`__tests__/snooze-routing-test.ts`, `__tests__/notification-scope-test.ts`, `NotificationFilterTest`)
and benched from the request to the card (docs/BENCH.md, "Notifications only when asked about").
Capture the `ReactNativeJS` log tag: `[fill] whose notifications: ...` says why it asked which app.
The wordings are examples: use your own too. Say each in a new chat and after another exchange.

| Row | Do                                                                                                                        | Pass                                                                                   |
| --- | ------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| O1  | **[DEVICE]** Ask where the car is, in English and two more languages                                                      | the place it was parked, or that none is known; never notifications or general advice  |
| O2  | **[DEVICE]** With captions off, ask what was just said near you                                                           | an answer, the recap or the recording; never a notifications summary                   |
| O3  | **[DEVICE]** Say you can hardly read what the phone shows, and that you no longer hear its alerts                         | advice or a setting offered; never a notifications summary                             |
| O4  | **[DEVICE]** Snooze every notification for some minutes, in German, French and two more languages                         | the "all notifications" card for that long; not "Which notifications should I snooze?" |
| O5  | **[DEVICE]** Snooze the notifications of Messages and of Calendar, said in Spanish, Italian, Japanese                     | that app only. Asking which app is a miss; all of them is a failure                    |
| O6  | **[DEVICE]** Hold back "everything from" an app that is not on the phone                                                  | "No notifications from ... to snooze"; never the card for all of them                  |
| O7  | **[DEVICE]** Clear Sidekick's app data while a finished model download is in the shade, open it, then ask what you missed | no "Sidekick: ..." download in the list                                                |
| O8  | **[DEVICE]** Get a sign-in code from an app, and connect a keyboard, then ask what came in                                | a sign-in code came, with the app's name; never the code; the keyboard is not listed   |

## Cannot do

- An app whose name is an ordinary word (Messages) can still be asked about in some wordings.
- An app named in a language the phone is not set to may be taken by that word: the reply then says
  none is waiting from it.
