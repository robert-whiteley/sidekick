# Retest: a snooze is a snooze, and a change is said once (branch fix/snooze-ends)

Nothing here was tried on a phone by the agent that wrote it. It is unit tested and benched from
the request to the card (docs/BENCH.md). Capture the `ReactNativeJS` log tag. The wordings are
examples: use your own too.

| Row | Do                                                                                        | Pass                                                                              |
| --- | ----------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| N1  | **[DEVICE]** Snooze all notifications for some minutes, in English and two more languages | the card for all of them; never a reminder, routine, alarm or timer               |
| N2  | **[DEVICE]** Snooze one app that has notifications waiting                                | that app's are put off                                                            |
| N3  | **[DEVICE]** Snooze an app with nothing waiting, and one that is not installed            | it says there are none waiting from it; no other app is touched                   |
| N4  | **[DEVICE]** Snooze the notifications of the Clock or Calendar app, with a length         | those notifications, or the question which; no alarm is set and no event moved    |
| N5  | **[DEVICE]** Near misses: snooze a ringing alarm, set a timer, a reminder in half an hour | each as before                                                                    |
| N6  | **[DEVICE]** Turn a setting off by request and watch for half a minute                    | first only the status line with Undo, then one faint line in the chat; never both |
| N7  | **[DEVICE]** N6, then tap Undo                                                            | the setting is back; no line in the chat says it is off                           |
| N8  | **[DEVICE]** Clear all notifications, in English and two more languages                   | the card says they are cleared, never snoozed                                     |
