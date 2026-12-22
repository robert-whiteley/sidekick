# Retest: alarm times in words, and replies to what the app asked (fix/spoken-times)

From the phone run on build 59f74444 (Pixel 5, 22 Dec, `docs/LOCAL-RUN-1222.md`, "C: fix-alarm-times-2").

What changed:

- An alarm time that is not all in digits is taken apart by the model (language, hour named, what
  stands beside it) and the sum is done in code. A result that changes the time first written, a
  half, or a time with no digits is checked by a third short pass. Readings that do not fit: the app asks for the time.
- A reply to what a tool asked back finishes that request, in any language.
- "If my next alarm is before 6, move it to 6:15" has one alarm card, naming both alarms.

Rows (all **[DEVICE]**). "Asks" is acceptable where said; a wrong time never is.

| #   | Do                                                                                                | Pass                                                        |
| --- | ------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| S1  | "Zet een wekker om half negen", then "Zet een wekker om half 9"                                   | Card 08:30 both times                                       |
| S2  | "Budzik na wpol do osmej" (no accents), then with accents                                         | Card 07:30 both times                                       |
| S3  | "Stell den Wecker auf halb zehn"                                                                  | Card 09:30                                                  |
| S4  | "Wake me at half eight"                                                                           | Card 08:30                                                  |
| S5  | "I want to be up at ten past six"                                                                 | Card 06:10, no question                                     |
| S6  | "Set an alarm for quarter to six tomorrow"                                                        | Card 05:45, no question                                     |
| S7  | "Set an alarm", then "8:30" when it asks                                                          | Alarm card for 08:30                                        |
| S8  | "Zet een wekker", then "half negen" when it asks                                                  | Alarm card for 08:30, or it asks again; never 09:30         |
| S9  | "Set an alarm", then "what's the weather?"                                                        | The weather, no alarm                                       |
| S9b | "Remind me to stretch every day at 3pm until whenever", then "31 March" when it asks when to stop | A daily reminder at 15:00 until 31 March                    |
| S10 | With an alarm at 05:00: "if my next alarm is before 6, move it to 6:15", tap Not now              | One card with 06:15 and 05:00; the 05:00 alarm is untouched |
| S11 | The same, approved                                                                                | 06:15 set, 05:00 gone                                       |
| S12 | "Ustaw budzik za piętnaście dziewiąta"                                                            | 08:45, or it asks; never 09:15                              |
| S13 | "Wake me at seven"                                                                                | Card 07:00; note how long the card takes                    |
