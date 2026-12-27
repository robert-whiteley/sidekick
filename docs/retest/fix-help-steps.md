# Retest: how something is done (branch fix/help-steps)

Nothing here was tried on a phone by the agent that wrote it. It is unit tested and benched
(`bench/llm/howto.ts`, docs/BENCH.md). Capture the `ReactNativeJS` log tag. The wordings are
examples: use your own too.

| Row | Do                                                                                         | Pass                                                                      |
| --- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------- |
| H1  | **[DEVICE]** Ask how to change one of Sidekick's settings, in English and another language | the answer names the page it is on, and a button under it opens that page |
| H2  | **[DEVICE]** Ask where a routine is set up in Sidekick                                     | an answer about Sidekick's own routines; never another app                |
| H3  | **[DEVICE]** Ask how the phone's screen lock is changed                                    | the phone's own page opens; no steps are made up, nothing is switched     |
| H4  | **[DEVICE]** Ask how something is done that the phone has no page for                      | it says it is not sure and opens the phone's settings                     |
| H5  | **[DEVICE]** Ask what Sidekick can do, and what version it is                              | as before                                                                 |
