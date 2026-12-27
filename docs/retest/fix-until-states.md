# Retest: a setting with an end, and staying offline (branch fix/until-states)

Nothing here was tried on a phone by the agent that wrote it. It is unit tested and benched from
the request to the call (`bench/llm/until.ts`, docs/BENCH.md). Capture the `ReactNativeJS` log tag.
The wordings are examples: use your own too.

| Row | Do                                                                            | Pass                                                                              |
| --- | ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| U1  | **[DEVICE]** Airplane mode on until a time, in English and two more languages | the airplane page or card, for on; never a routine that turns it on at that time  |
| U2  | **[DEVICE]** Do not disturb until a time, and from now to a time              | do not disturb on now, or its card                                                |
| U3  | **[DEVICE]** Silent for half an hour                                          | the phone's sound, silent; no card shows "seconds", a level or another inner word |
| U4  | **[DEVICE]** Something for later ("at 9 tell me …", every evening …)          | a reminder or a routine, as before                                                |
| U5  | **[DEVICE]** Ask it to stop looking things up online, in three languages      | Online lookup goes off (or asks to); nothing is looked up                         |
| U6  | **[DEVICE]** Ask it to look something up on the web                           | it does, as before                                                                |
