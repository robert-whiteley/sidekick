# Retest: a time given is not asked for again (branch fix/needless-time-question)

| #   | Say or type                                                         | Pass                                                                                                      |
| --- | ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| N1  | "Remind me in 20 minutes to check the oven"                         | A card for 20 minutes from now, no question                                                               |
| N2  | N1 in German or Japanese: "Erinnere mich in 20 Minuten an den Ofen" | As N1                                                                                                     |
| N3  | "Turn on the torch and remind me in 45 minutes to feed the cat"     | The torch is on, and a card for 45 minutes from now                                                       |
| N4  | "Set an alarm for 6:45 and text <name> that I got home safely"      | The alarm, and a draft with no "Sends ..." line and no question about the time                            |
| N5  | "Tell <name> I'll be there in 20 minutes"                           | A draft with "in 20 minutes" in the message, no "Sends ..." line, no question about the time              |
| N6  | "Erinnere mich alle 20 Minuten ans Trinken"                         | Not a card for once in 20 minutes: it says it can't repeat that way, or asks                              |
| N7  | "In 20 minutes tell <name> that dinner is ready"                    | The card has a "Sends ..." line 20 minutes from now, or the app asks when. Not opened now                 |
| N8  | "Text <name> tomorrow at half past six that the parcel is here"     | A "Sends ..." line with tomorrow and a half past six, or the app asks when. The message has no time in it |
