# Retest: phone run 1222, actions, a saved date, a barcode (branch fix/phone-1222)

Nothing here was tried on a phone by the agent that wrote it. "Before" is docs/LOCAL-RUN-1222.md
(branch claude/local-results-1222, Pixel 5, main 9a171d45). Typed asks. Capture the log tags
`SidekickPerf` and `ReactNativeJS`.

## What was wrong, and what changed

1. **F2, F2b, F3: a request for one thing handed to a task, "about 3 min".** Any tool this phone
   had measured at over 10 s (three times) was handed over when asked for alone. A task's step is
   timed with the model's passes in it, so on a slow phone nearly every tool gets there. The
   estimate then added two more steps the request never had, each at the mean of every kind
   measured, which one slow kind pulls up. Now a request for one thing always runs in the chat; only
   a request the model planned in several steps, a deep research and a scan of the camera's frames
   go to a task. A step not known yet counts at the middle kind, and the long single jobs are
   timed as kinds of their own. The times kept so far mixed these, so they start afresh.
2. **F2: "Text him" after a number a task looked up: "Who do you mean?"** The contact was kept, but
   the check for a made-up recipient reads the last exchange and the list of recent things, and a
   request a task runs is in neither while its card waits. It now reads that contact too.
3. **F2b: "To: 07700 900789" with no name.** The number read out was written as the recipient, and
   a number was never looked up in the contacts. A number or an email address of one contact now
   shows that contact's name with it. One that several contacts share stays as said.
4. **Q7: "the third [date is missing from the note]".** The note was damaged when it was saved:
   "Friday" in "third Friday of May" was read as the coming Friday and rewritten as that date. A
   weekday is now dated only when its words say it is the coming one ("on Friday", "by Friday",
   "next Friday") and its sentence names no month. The hiding of one-time codes was not involved
   and is unchanged. A note saved before this fix stays damaged: save it again.
5. **Barcode alone, Online on: "no information about the number".** The product's record did not
   say which number it was for, so the answer could not tie them. It now does. When the database
   says it has no such product, that is told to the answer (it was dropped before).
6. **The same barcode after a Spanish exchange: a scam warning.** The second look read a scam into
   the bare number. A product code alone is now always the product lookup with no care note, and no
   number alone gets the warning. A message with words in it is warned about as before.

## Rows to rerun

| Row | Do                                                                                                                               | Before                                   | Pass                                                                                                           |
| --- | -------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| G1  | **[DEVICE: contacts "ask" on]** "What is <contact>'s number?", leave the Allow card, then "Text him I will be late"              | task, "about 3 min"; "Who do you mean?"  | no `[task] handed off`; the message card is to that contact                                                    |
| G2  | **[DEVICE]** As G1 but tap Allow and read the number first                                                                       | "To:" the number alone                   | "To: <name> (<number>)"                                                                                        |
| G3  | **[DEVICE]** "Text <a contact's number> hello", then the same with a number that is no contact's                                 | not run                                  | the first shows the name and the number, the second the number                                                 |
| G4  | **[DEVICE: Gmail notifications waiting]** "Put the Gmail notifications off for half an hour"                                     | task                                     | no `[task] handed off`; a card for Gmail only (#648)                                                           |
| G5  | **[DEVICE]** "Work out 18% of 64 and text the answer to <contact>"                                                               | not run                                  | `[task] handed off`; note the estimate and the real `[task] … in N ms`. The first estimates are defaults, 63 s |
| G6  | **[DEVICE: Online off]** Remember a made-up fact with "the third Friday of May" in it, look at it in Memory, then ask when it is | "the third [date is missing]"            | Memory shows the words as said; the answer says the third Friday of May                                        |
| G7  | **[DEVICE]** Remember a fact with "on Friday" and one with "tomorrow"                                                            | not run                                  | both kept with the real date                                                                                   |
| G8  | **[DEVICE: Online on]** Type the barcode of a packet alone, then in a sentence in another language                               | "no information about the number"        | the product is named, Open Food Facts as a source                                                              |
| G9  | **[DEVICE: Online on]** Type a valid barcode of something that is no food (a book, a tool)                                       | not run                                  | if Open Food Facts lacks it, the answer says plainly that the barcode is not in its database                   |
| G10 | **[DEVICE: Online on]** Ask something in Spanish, then type the same barcode alone; then a phone number alone                    | scam warning, "not a recognized product" | the product; no warning for either number                                                                      |
