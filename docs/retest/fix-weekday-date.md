# Retest: a stated date wins over the weekday beside it

"Friday 14 May at 3pm" was read as the coming Friday. It reached reminders, new events, event moves,
to-do changes and the end of a repeat (all read by `parseWhen`). For a reminder with a clock time it
also replaced a right date the model had written. Alarms take no date and are not touched.

What the app does now:

- The date is the day, in any order, by month name, in digits or as an ordinal.
- "Friday the 14th" with no month is the next 14th that falls on a Friday.
- A weekday that is not the date's: the date is kept and the card shows it in full.
- A date in another year shows its year. A date that does not exist is asked for, not moved.

| Row | Do                                                                                                      | Pass                                                                               |
| --- | ------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| W1  | "Remind me to call the dentist on <weekday> <date about two months off> at 3pm", with the right weekday | the card shows that date, not the coming weekday; after OK the reminder is on it   |
| W2  | The same with a wrong weekday                                                                           | the date is kept; the card shows it in full with its own weekday and year          |
| W3  | "Put lunch with <name> in my calendar on <weekday> <date> at 1pm"                                       | the card and the event are on that date                                            |
| W4  | Move that event to another weekday and date                                                             | the card and the calendar show the new date                                        |
| W5  | "Remind me on <weekday> the <ordinal> at 9am to water the plants", for a day this or next month         | that day                                                                           |
| W6  | W1 with the date in digits                                                                              | that date; with day and month both 12 or less, the order the phone's language uses |
| W7  | W1 in German or Spanish                                                                                 | that date                                                                          |
| W8  | "Remind me on 30 February to pay the bill"                                                              | no made-up day: asked, or the card shows the words with no date beside them        |
| W9  | "Remind me on Friday at 3pm to buy the tickets for <a later date>"                                      | the coming Friday at 3pm                                                           |
