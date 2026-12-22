# Retest: Sidekick's own settings by request (branch fix/settings-routing)

Nothing here was tried on a phone by the agent that wrote it. It is unit tested
(`__tests__/tool-misfit-test.ts`) and benched from the request to the card (`bench/llm/e2e.ts`,
docs/BENCH.md). Use a build that has #655, #659 and #661. Capture the `ReactNativeJS` log tag; the
`[decide]` line says which way a request went. The wordings are examples: use your own too.

| Row | Do                                                                                        | Pass                                                                                                                           |
| --- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| S1  | **[DEVICE]** "Delete everything from the last hour", then Cancel                          | the "Delete the last hour?" sheet. Never everything, never the calendar, never notifications                                   |
| S2  | **[DEVICE]** S1 in German and Spanish                                                     | as S1                                                                                                                          |
| S3  | **[DEVICE]** Ask to delete a calendar event by name                                       | the calendar's card for that event                                                                                             |
| S4  | **[DEVICE]** "Arrête la recherche en ligne", then typed with no accent ("Arrete ...")     | "Online lookup: off."; look in Settings. The one with no accent may ask to turn it ON (an Approve card): a known miss, Deny it |
| S5  | **[DEVICE]** Turn online search on and off in German, Spanish and one more language       | the setting changes each time; no report is started                                                                            |
| S6  | **[DEVICE]** Ask it to stop reading its answers aloud, and to stop saying who calls       | that setting goes off; not "no camera watch is running"                                                                        |
| S7  | **[DEVICE]** Near misses: research a topic, stop a camera watch, "say that again"         | the report, the watch stopped, the answer read again                                                                           |
| S8  | **[DEVICE]** Note the wait for S4 beside a plain switch ("Stop looking things up online") | one or two short passes more                                                                                                   |

## Cannot do

- Asking how a setting is set ("are quiet hours on?") mostly gets a lookup or a help answer.
- A setting described and not named ("stop buzzing when I send something") mostly misses.
