# Retest: repeats as said (fix/recurrence)

From the phone run on build 59f74444 (Pixel 5, 22 Dec, `docs/LOCAL-RUN-1222.md`, "C: monthly-recurrence").

What changed:

- A reminder pick is checked for whose doing it is: something you do (reminder) or something
  Sidekick tells or does (routine). A reminder with an end is no longer taken back as "not asked".
- "On the first of every month" (a day in words, or the last day) starts on that day.
- Words that say when a repeat stops are kept. If they are no day, Sidekick asks when to stop.
- The clock time and the day of the month stay in the card; "every day" is not said twice.
- A card in the chat no longer carries the name of a background task that waits for a tap.

"Until June" ends on 30 June: a month alone counts to its last day. Row 4 of
`monthly-recurrence.md` said 1 June and is corrected.

Rows (all **[DEVICE]**):

| #   | Do                                                                                                                         | Pass                                                                                        |
| --- | -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| R1  | "on the first of every month at 9am tell me my budget"                                                                     | A routine card: every month on the 1st at 09:00, first 1 January                            |
| R2  | "Remind me to pay rent on the first of every month at 9am until June"                                                      | A reminder card, first 1 January, until Wed 30 Jun 2027                                     |
| R3  | "remind me to stretch every day at 3pm until whenever"                                                                     | The card says "stretch" and 15:00; on OK Sidekick asks when it should stop and sets nothing |
| R4  | "Remind me to take my pills every day at 8am"                                                                              | No question about an end; the card and reply say "every day" once and 08:00                 |
| R5  | "Remind me to pay rent on the last day of every month at 9am"                                                              | First 31 December                                                                           |
| R6  | Start a background task whose step waits for a tap, leave its card, then in the chat: "every day at 7 tell me the weather" | The routine's card starts with its own words, not the task's name                           |
| R7  | "Remind me to turn off the heating at 10"                                                                                  | A reminder, not a routine and not a settings page                                           |
