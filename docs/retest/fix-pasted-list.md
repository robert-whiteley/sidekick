# Retest: a pasted list is offered as list items (branch fix/pasted-list)

Nothing here was tried on a phone by the agent that wrote it. Unit tested (`__tests__/pasted-list-test.ts`) and
scored with the app's model on a computer (docs/BENCH.md, 27 Dec, "A pasted list").

| Row | Do                                                                                         | Pass                                                                        |
| --- | ------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------- |
| P1  | **[EMU]** Paste a Japanese shopping list, a thing a line (phone row re-r12)                | a card to add to the to-do list, each thing on it as written; no talk of it |
| P2  | **[EMU]** Paste four jobs with bullets in another language, then tap to add                | each job is its own to-do, without its bullet                               |
| P3  | **[EMU]** Paste a short poem, then an address, a line each                                 | no list card; answered as before                                            |
| P4  | **[EMU]** Paste three foods with a last line that asks which is cheapest, no question mark | the question is answered; no list card                                      |
| P5  | **[DEVICE]** Time P1 on a slow phone, first and second time                                | the seconds to the card, written down                                       |
