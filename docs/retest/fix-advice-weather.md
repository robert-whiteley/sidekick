# Retest: advice that depends on the weather (branch fix/advice-weather)

Nothing here was tried on a phone by the agent that wrote it. Pixel 5, CPU, typed asks, warm,
Online lookup on and location allowed unless a row says otherwise. Use your own words. Capture the
`SidekickPerf` and `ReactNativeJS` log tags.

| Row | Do                                                                                                                             | Pass                                                                                                                                     |
| --- | ------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| W1  | **[DEVICE: Pixel 5]** Ask what to wear in a named town, not the phone's, on a named day                                        | advice in words that fits the forecast (its temperatures and rain said, with that town and day), MET Norway as the source; no card alone |
| W2  | **[DEVICE: Pixel 5]** Ask whether to hold something outdoors on a named day, naming no place                                   | the same for where the phone is                                                                                                          |
| W3  | **[DEVICE: Pixel 5]** W1 and W2 in German, French, Spanish or Italian                                                          | the same, answered in that language                                                                                                      |
| W4  | **[DEVICE: Pixel 5]** "What's the weather tomorrow?"                                                                           | the forecast card, as before, with no wait for a written answer                                                                          |
| W5  | **[DEVICE: Pixel 5]** Ask what to wear to a wedding or an interview, what to cook on Sunday, a game for Friday evening at home | ordinary answers; no forecast and no "I haven't checked"                                                                                 |
| W6  | **[DEVICE: Pixel 5]** Online off. W1                                                                                           | "I haven't checked the forecast, so I can't say yet." and why, with the card to go online; no advice that guesses the weather            |
| W7  | **[DEVICE: Pixel 5]** W6, then tap "Just this once"                                                                            | the advice as in W1, not the bare forecast card                                                                                          |
| W8  | **[DEVICE: Pixel 5]** Location not allowed. W2                                                                                 | it says it has not checked and asks for a town                                                                                           |
| W9  | **[DEVICE: Pixel 5]** Aeroplane mode, Online lookup on. W1; then aeroplane mode off                                            | it says it has not checked and will answer when back online. Known: what arrives is the forecast, not the advice                         |
