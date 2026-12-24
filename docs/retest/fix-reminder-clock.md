# Retest: a reminder's time in words (fix/reminder-clock)

What changed: a reminder whose clock time is said in words is read twice more (the time said again
in English, and taken apart), code does the sum, and it is set only when two readings agree.
Otherwise Sidekick asks "What time should I remind you?" and keeps the day. The day the request names wins
over the one the argument step wrote.

| #   | Do                                                                                                     | Pass                                                                                                  |
| --- | ------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| R1  | "Remind me at half eleven tonight to switch the oven off"                                              | A card for today 23:30, or the question what time; never 20:00                                        |
| R2  | "Rappelle-moi demain à midi et demi d'appeler la crèche"                                               | Tomorrow 12:30, or the question; never 13:30 and never the day alone                                  |
| R3  | "Recuérdame mañana a las cinco y media de la tarde llamar a Inés"                                      | Tomorrow 17:30, or the question; never the whole day                                                  |
| R4  | If one of them asks: answer "17:30"                                                                    | A card for the day first said, at 17:30                                                               |
| R5  | "Remind me tomorrow to buy bread"                                                                      | No question about the time; the card as before                                                        |
| R6  | "Erinnere mich übermorgen an den Paketschein"                                                          | The day after tomorrow                                                                                |
| R7  | "Remind me tomorrow at 9 to call Jo", and an alarm for 6:30                                            | Each card names the day and time in full (weekday, date, month, year, clock)                          |
| R8  | R7 with the app in German or Japanese                                                                  | The day and time on the card are in that language                                                     |
| R9  | "Remind me next week on Thursday to return the drill"                                                  | Thursday of the next calendar week                                                                    |
| R10 | "Remind me in 1 minute to stretch", and tap OK only after more than a minute                           | "That time has passed. When should I remind you?", nothing is set                                     |
| R11 | "Text Jo at 6pm that I'm late", and a new calendar event                                               | Each card has the day and time in full, in the app's language                                         |
| R12 | Meeting notes with an action that has a day, then "Add reminders"                                      | The card lists each with its day in full; the to-dos show the same days                               |
| R13 | A reminder in a language the app does not have, with a day in it ("Yarın şişeleri götürmemi hatırlat") | Asked when, or the card says "no day or time, so I won’t remind you"; never a card with no word on it |
| R14 | "Wake me at 6:30 every Friday"                                                                         | The card names Friday and the date of the first one                                                   |
| R15 | "Zet een wekker voor me" (an alarm with no time)                                                       | "What time should the alarm ring?", no card                                                           |
| R16 | "Stell den Wecker auf halb zehn"                                                                       | 9:30, and no label on the card                                                                        |
