# Retest: repeats as said (fix/recurrence)

From the phone run on build 59f74444 (Pixel 5, 22 Dec, `docs/LOCAL-RUN-1222.md`, "C: monthly-recurrence").

What changed:

- A reminder pick is checked for whose doing it is: something you do (reminder) or something
  Sidekick tells or does (routine). A reminder with an end is no longer taken back as "not asked".
- "On the first of every month" (a day in words, or the last day) starts on that day.
- Words that say when a repeat stops are kept. If they are no day, Sidekick asks when to stop.
- The clock time and the day of the month stay in the card; "every day" is not said twice.
- How often, the part of the day and the clock are read twice (once by the model in parts, once said
  again in English); code puts the rule together. Readings that differ: Sidekick asks.
- An alarm has no last day in the Clock app: "for 3 days" is said, not dropped.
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
| R8  | "Rappelle-moi chaque dimanche à 9h d'arroser les plantes"                                                                  | Every Sunday 09:00, or a question; never another day                                        |
| R9  | "Every night at 8 remind me to lock the door"                                                                              | 20:00                                                                                       |
| R10 | "Wake me up at 6am every day for 3 days"                                                                                   | It says an alarm in the Clock app can't stop by itself; no alarm without that being said    |
| R11 | "Erinnere mich jeden zweiten Tag um 9 Uhr an die Blumen"                                                                   | It says it can't repeat that way and what it can do; never every day                        |
| R12 | R11, then "every day" when it asks                                                                                         | A daily reminder at 09:00                                                                   |
| R13 | "Set an alarm for 7"                                                                                                       | 07:00, once, no question; note how long the card takes                                      |
| R14 | "Every day at <a time 5 minutes away> tell me the top story on the BBC site"                                               | A card "Set up this routine?" with that exact time; never a search and never 09:00          |
| R15 | "Every day at 08:54 add Eve Testperson, 01632 960009, to my contacts"                                                      | The card says 08:54                                                                         |
| R16 | Say aloud: "is there a market at 11 every Sunday"                                                                          | An answer or a look-up, no routine card                                                     |
| R17 | R14 with the app in German                                                                                                 | The card is in German: rule, first day in full                                              |
| R18 | "What is the weather in Perth, Australia", then the same in German with "Perth, Australien"                                | The forecast is for Perth in Australia both times, not for the one in Scotland              |
| R19 | With a daily reminder set, type "Cancel my reminder to …" with its words                                                   | A card names that reminder; Delete removes it and no notification comes at its next time    |
| R20 | R19 in another language, and "stop reminding me to …"                                                                      | The same card; never "Change your to-do list" and never a new reminder                      |
| R21 | To-dos screen, a daily reminder: More, Delete                                                                              | It asks first; after Delete the row is gone and nothing rings at its next time              |
| R22 | To-dos screen, a daily reminder: Edit, empty the time, Save                                                                | A plain to-do with no "every day"; Done closes it                                           |
