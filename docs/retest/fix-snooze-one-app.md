# Retest: one app's notifications snoozed, never all of them unasked (branch fix/snooze-one-app)

Nothing here was tried on a phone by the agent that wrote it. The changes are unit tested
(`__tests__/notification-scope-test.ts`, `__tests__/approval-test.ts`) and benched on the runner
(docs/BENCH.md, "One app's notifications, never all of them unasked, 22 Dec 2026"). Capture the
`ReactNativeJS` log tag: the `[fill] whose notifications:` line says how the app was settled
(`named by the fill`, `name asked again`, `all, read twice`, or `asked which: …`). Android, with
notification access on. Use test notifications only (send yourself a few from two or three apps);
snoozed ones come back by themselves. Every row is made up.

| Row | Do                                                                                                                                                     | Pass                                                                                                                                                                                                         |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| S1  | **[DEVICE: notifications waiting from two apps]** Settings > "Ask before using other apps" **off**. Say "Snooze all my notifications for 20 minutes"   | a card "Snooze all notifications in Notifications" that says all N waiting notifications, from every app, for 20 minutes, with OK and Cancel. Nothing is snoozed before the tap. Tap Cancel: all still there |
| S2  | **[DEVICE]** The same request, tap OK                                                                                                                  | all are snoozed; the reply says how many and for how long; they come back after 20 minutes                                                                                                                   |
| S3  | **[DEVICE]** With the setting **off**: "Mute the WhatsApp notifications for half an hour" (an app that has some waiting), five times in your own words | each time only that app's are snoozed and the reply names the app; no "all notifications" card for any of them. If one shows the "Snooze all" card, Cancel it and note the `[fill]` line                     |
| S4  | **[DEVICE]** The same in two other languages (French, German, Spanish, Japanese…), naming an app that has notifications waiting                        | only that app's; the reply names it                                                                                                                                                                          |
| S5  | **[DEVICE]** Name the app loosely: a short form ("insta"), or an inflected form in a language that inflects names                                      | that app's notifications are snoozed; or "No notifications from … to snooze" naming what you said. Never all of them                                                                                         |
| S6  | **[DEVICE]** "Snooze the notifications from" an app that is installed but has none waiting, and from an app that is not installed                      | "No notifications from … to snooze." Never all of them, and no card for all                                                                                                                                  |
| S7  | **[DEVICE]** Setting **on**: "Clear my Gmail notifications"                                                                                            | the usual Allow card (Clear notifications, from: Gmail); after Allow only that app's are cleared                                                                                                             |
| S8  | **[DEVICE]** Setting **on**: "Read my texts and then snooze every notification for an hour"; on the first card tap "Allow for this request"            | the snooze of everything still shows its own OK / Cancel card                                                                                                                                                |
| S9  | **[DEVICE]** "Clear all my notifications"                                                                                                              | a card "Clear all notifications in Notifications" saying every waiting one, from every app; cleared only after OK                                                                                            |
| S10 | **[DEVICE]** If a request ever gets the reply "Which notifications should I snooze? Name an app or a person.", answer with the app's name              | that app's are snoozed (note the request that led to the question)                                                                                                                                           |
| S11 | **[DEVICE: an app whose label is not in Latin letters, or has accents]** "Open" that app by name; then snooze its notifications by name                | the app opens; its notifications are snoozed                                                                                                                                                                 |
| S12 | **[DEVICE]** "What did I miss?"                                                                                                                        | the summary as before: no new card, no extra wait                                                                                                                                                            |

## Cannot do

- A snooze of all notifications inside a routine runs without a card when the routine fires: the
  routine's own card, shown when it was made, is the approval (as for every proposal).
- The question "Which notifications should I snooze?" is in English, like the cards.
- A request that names two apps snoozes one of them, or asks which.
- A request for all notifications is now and then asked "Which notifications should I snooze?"
  (one Japanese request of 17 on the runner): say "all of them" and tap OK on the card.
- A request with no word for notifications, or about a person, was sometimes filled as a summary
  of what was missed (3 of 33 on the runner): nothing is snoozed and the reply is the summary.
- The one-app step costs one short model pass more when the argument pass leaves the app out (it
  did for 21 of 33 requests on the runner), and a request for all of them two more.
