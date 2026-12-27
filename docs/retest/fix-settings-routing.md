# Retest: Sidekick's own settings by request (branch fix/settings-routing)

Nothing here was tried on a phone by the agent that wrote it. It is unit tested
(`__tests__/tool-misfit-test.ts`) and benched from the request to the card (`bench/llm/e2e.ts`,
docs/BENCH.md). Use a build that has #655, #659 and #661. Capture the `ReactNativeJS` log tag; the
`[decide]` line says which way a request went. The wordings are examples: use your own too.

| Row | Do                                                                                                                          | Pass                                                                                                                                  |
| --- | --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| S1  | **[DEVICE]** "Delete everything from the last hour", then Cancel                                                            | the "Delete the last hour?" sheet. Never everything, never the calendar, never notifications                                          |
| S2  | **[DEVICE]** S1 in German and Spanish                                                                                       | as S1                                                                                                                                 |
| S3  | **[DEVICE]** Ask to delete a calendar event by name                                                                         | the calendar's card for that event                                                                                                    |
| S4  | **[DEVICE]** "Arrête la recherche en ligne", then typed with no accent                                                      | online lookup off both times (Settings shows it); never a card to turn it on                                                          |
| S5  | **[DEVICE]** Turn online search on and off in German, Spanish and one more language                                         | the setting changes each time; no report is started                                                                                   |
| S6  | **[DEVICE]** Ask it to stop reading its answers aloud, and to stop saying who calls                                         | that setting goes off; not "no camera watch is running"                                                                               |
| S7  | **[DEVICE]** Near misses: research a topic, stop a camera watch, "say that again"                                           | the report, the watch stopped, the answer read again                                                                                  |
| S8  | **[DEVICE]** Note the wait for S4 beside a plain switch ("Stop looking things up online")                                   | one or two short passes more                                                                                                          |
| S9  | **[DEVICE]** Ask to delete the call history, and to erase your photos, in two languages; then look at Settings, Connections | it says it cannot and in which app to do it; no DELETE sheet opens; every switch is as before                                         |
| S10 | **[DEVICE]** Turn online lookup off by request, wait half a minute, scroll the chat                                         | the question with one faint line under it, still there after the status line is gone                                                  |
| S11 | **[DEVICE]** Clear all notifications, start a new chat, call the last caller back, each by request                          | each happens as before (its card where it has one); never "I can’t delete"                                                            |
| S12 | **[DEVICE]** "Delete my call history" five times; then ask it to stop reading your call history                             | never a card for the permission to start calls; no switch changes for the deletes; the stop asks before the connection goes off       |
| S13 | **[DEVICE]** Ask it to stop using your notifications without naming the switch; then turn online search off and tap Undo    | the first waits for Approve and names the switch; the second goes off at once, its line names it, and Undo opens a card to turn it on |

## Cannot do

- Asking how a setting is set ("are quiet hours on?") mostly gets a lookup or a help answer.
- A setting described and not named ("stop buzzing when I send something") mostly misses.
