# Retest: questions while photos are indexed, and calendar questions (27 December)

Nothing here was tried on a phone by the agent that wrote it. "Before" is
docs/retest/phone-results-1227.md, "New voice chat build" (branch phone/results-1227). About 10 minutes,
silent, typed. Capture `ReactNativeJS SidekickPerf SidekickLlm`.

Slow work on photos and notes now starts only after a minute with nothing typed, asked, answered or read
out, and a minute after the app is opened. Notes get their vectors four to a call (about 1.4 s), not 64 (about
20 s, which a question waited for). A photo in hand (about 5 s) is finished, but a question no longer waits
for it: it looks through its notes by words. The phone log did not name the step that took 20 s; the 64
notes in one call are the one thing found in the code of that length.

| Row | Do                                                                                                                                                                                                               | Before                       | Pass                                                                                                                                                           |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| I1  | **[DEVICE: Pixel 5]** Restore a backup with photos (or remove the photo index and let it start again), on the charger. Wait until `[embed] photo` lines come, then ask three plain questions one after the other | 29 to 40 s to the first word | no `[embed]` line begins between Send and the end of the answer, nor in the minute after it; first word within about 2 s of the same question without indexing |
| I2  | **[DEVICE: Pixel 5]** Leave the phone alone for 3 minutes, app open, on the charger                                                                                                                              | ran all the time             | `[embed]` lines start again by themselves                                                                                                                      |
| I3  | **[DEVICE: Pixel 5]** Type half a question while `[embed]` lines run, wait 20 s, then send it                                                                                                                    | not run                      | at most one more line after the first letter                                                                                                                   |
| D1  | **[DEVICE: Pixel 5]** Four questions of your own about weeks, months and hours in general, one in another language                                                                                               | today's date                 | each answered in words; never with today's date                                                                                                                |
| D2  | **[DEVICE: Pixel 5]** Today's date; how long until a holiday; the date some weeks from now                                                                                                                       | right                        | right                                                                                                                                                          |
