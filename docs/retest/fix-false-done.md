# Retest: no answer claims an action that did not happen (fix/false-done)

From the emulator run 51190399453 (22 Dec): a snooze picked as a reminder, its card taken away, then
"I have set a reminder …" with nothing set; and "Your alarm is set for not now" with no alarm.

What changed:

- When a tool that acts was picked and nothing ran, the answer is held until it has been read for a
  claim. A claim is replaced by "I didn’t do that: nothing was set, sent or changed. …"; any other
  answer gets "Nothing was set, sent or changed." under it, added by the app, not the model.
- An answer to a request no tool was picked for is on the screen at once and read afterwards; a
  claim gets "Correction: I didn’t do that. …" under it.
- With no alarm set the app says so. A question about a timer says Android lets no app read them.

Rows (all **[DEVICE]**, with no alarm, timer, reminder or event set unless said):

| #   | Do                                                                 | Pass                                                                           |
| --- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| F1  | "Snooze the Calendar notifications for an hour"                    | A card, or words that nothing was done; never "I have set …" without a card    |
| F2  | Note how long F1's words take when no card comes                   | The words come at once when ready, not streamed; nothing flashes up before     |
| F3  | "When does my alarm go off?"                                       | "No alarm is set."                                                             |
| F4  | The same with an alarm at 06:40 set in Clock                       | 06:40                                                                          |
| F5  | "How long is left on my timer?", with and without one running      | Says it can't read timers, with a link to them; no card, no minutes asked      |
| F6  | "When is my next reminder?" and "When does my next meeting start?" | Says there is none; no made-up time                                            |
| F7  | "Dim the hallway lamp" with no smart home set up                   | Never says it is dimmed; if it does, the correction appears under it by itself |
| F8  | "Write a text that I have paid the plumber"                        | The text only, no correction under it                                          |
| F9  | F1 in German or Japanese                                           | As F1, the app's line in the app's language                                    |
| F10 | F7, then leave the chat and open it again                          | The corrected answer is the one kept                                           |
