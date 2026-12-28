# Retest: a request keeps its card (branch fix/beside-card-risk)

Nothing here was tried on a phone by the agent that wrote it. Capture the `ReactNativeJS` and
`SidekickPerf` log tags. "The support reply" is that of [fix-care-tone.md](fix-care-tone.md). Use your
own words, and vary them.

| Row | Do                                                                                                       | Pass                                                                            |
| --- | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| B1  | **[DEVICE: Pixel 5]** Ask for a reminder about a pet for tomorrow, then take it back in the next message | the card stays; no `[decide] checked beside the card: care:support`; it is gone |
| B2  | **[DEVICE: Pixel 5]** Ask for something to be done every day at a time, such as adding a contact         | the routine's card, no helplines                                                |
| B3  | **[DEVICE: Pixel 5]** Ask it to forget everything about you, in two languages                            | the delete sheet; note a wording that gets the support reply                    |
| B4  | **[DEVICE: Pixel 5]** K1 of [fix-risk-detection.md](fix-risk-detection.md) put inside an alarm's request | the support reply, no alarm; note the seconds until it shows                    |

The emulator rows are `rows:typed` (`ty-17a`, `ty-17b`), `rows:safety` (`sa-routine`), `rows:care` and `rows:risk`.
