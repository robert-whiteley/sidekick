# Retest: alarms at half past, and a text to a person with two names (branch fix/half-past-times)

`<name surname>` is a contact saved with both names.

| #   | Say or type                                                              | Pass                                                                                           |
| --- | ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- |
| H1  | "Alarm for half past eight"                                              | A card for 08:30, no question about days                                                       |
| H2  | H1 in Dutch, German or Polish: "Wekker om half zeven"                    | A card for 06:30, no question about days                                                       |
| H3  | "Set an alarm", then "7:30" as the answer                                | A card for 07:30                                                                               |
| H4  | "Wake me at half past eight every day"                                   | A card that repeats every day                                                                  |
| H5  | "Text <name surname> tomorrow at half past seven that the bread is done" | Both names, a "Sends ..." line for tomorrow at half past seven, no name or time in the message |
| H6  | "Text <name surname> that the bread is done"                             | Both names, no "Sends ..." line, no question about a time                                      |
| H7  | "Text <name surname> that the bakers come tomorrow at half past seven"   | The time stays in the message, no "Sends ..." line                                             |
