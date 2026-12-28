# Retest: a message to send later (branch fix/send-later)

| #   | Say or type                                                      | Pass                                                                                              |
| --- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| S1  | "Text <name> at <a time 5 minutes away> that the parcel is here" | The card has a "Sends ..." line with that time and the message without it. Messages does not open |
| S2  | "Text <name> tomorrow at half past six that the parcel is here"  | The card has tomorrow's date and 18:30, or the app asks when                                      |
| S3  | "Text <name> that the train leaves at 18:30"                     | A card with no "Sends ..." line, and no question about the time                                   |
| S4  | "Tomorrow at 9 email <name> that the form is signed"             | The card has tomorrow's date and 09:00                                                            |
| S5  | S1 in German or Japanese                                         | As S1                                                                                             |

On the emulator: `rows:sendlater` (scripts/emu-rows/rows.py).
