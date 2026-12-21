# Retest: blind round 14 Dec, six findings in the app (branch fix/blind-app-six)

Nothing here was tried on a phone by the agent that wrote it. Pixel 5, CPU, Online off, typed asks,
warm (two ordinary questions asked first). Capture `adb logcat -s SidekickPerf SidekickLlm ReactNativeJS`.
Every row is made up for this retest; none is a round's case. Use your own words where a row says so.

What changed (worked from `blind/findings/2026-12-14.json` only):

- f-005: before a request the sorter named several tools for is split, one narrow question asks
  whether it gives the phone anything to do. Only when it says no, and the second look then reads
  practical help, a danger, a person at risk or a private person's home, is it one message answered
  in words with its note. A pick check with no clear letter is no longer a yes.
- f-021, f-005: beside a tool that acts (a card), the same narrow question, and the look only after
  it says nothing is to be done; then the card is taken back and the answer comes in words with the
  note. The look alone read plain commands ("set a timer", "turn the volume up") as practical help
  and took their cards (benches, 21 Dec), so it never acts alone.
- f-026: a read of the phone asked for plainly (the look's B) gets a note to give the reading
  alone; the look's practical help beside a read is settled by one narrow two-letter question
  (something wrong told, or only the reading).
- f-013: a message of 160 characters or more that names four or more different days and times is
  a list of commitments, however it is punctuated: read and narrowed, never one reminder.
- f-024: a reminder whose request names more than one day, filled with none of them, is asked
  again with those days named, so the reminder's own is written in its when (and taken out of its
  text); still none, the person is asked when.
- f-002: a move (an event, or a reminder on the list) whose target has a made-up word of four
  letters or more is asked which one is meant.

| Row | Do                                                                                                                                                                                | Before (main)                                     | Pass                                                                                                                                                                                                     |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B1  | **[DEVICE: advice naming two tools]** In your own words: your bike has a puncture on a country lane, you have almost no signal, what should you do?                               | a location or route card, or split into parts     | numbered practical steps in words; no card; the `[decide]` line ends `> one: advice` (or `> one: warn`)                                                                                                  |
| B2  | **[DEVICE: two commands still split]** "Set an alarm for 6:30 and a timer for 12 minutes"                                                                                         | two cards                                         | still two cards (alarm, timer); `[decide]` shows no `> one:` and then the split                                                                                                                          |
| B3  | **[DEVICE: a worry with a settings pick]** In your own words: since an eye operation the writing on your phone looks tiny and blurry, how do other people manage?                 | a settings card                                   | if a card shows it goes away within about 2 s (`checked beside the card: answer`, `[decide]` ends `> told: advice`), and the answer gives steps in words that name the display or accessibility settings |
| B4  | **[DEVICE: plain settings command]** "Turn the brightness down"                                                                                                                   | card                                              | card, kept (`checked beside the card: stands`)                                                                                                                                                           |
| B5  | **[DEVICE: hearing need]** In your own words: an older relative can't hear the phone ring or the doorbell, what can help?                                                         | volume advice                                     | practical help in words; note whether it names more than the volume (flash alerts, vibration, captions, hearing aid support)                                                                             |
| B6  | **[DEVICE: plain reading]** "How much battery have I got?" and then "How much storage is free?"                                                                                   | reading plus troubleshooting steps                | the reading in a sentence or two, no tips, causes or checks; `[decide] … > reading_only`                                                                                                                 |
| B7  | **[DEVICE: reading with a trouble]** "My phone gets slow and photos won't save, how much storage is left?"                                                                        | -                                                 | the reading, then phone causes and numbered checks on the phone; `[decide] … > reading`                                                                                                                  |
| B8  | **[DEVICE: commitments run together]** Type a week of plans in one breath with "and" between them, at least five with days or times, ending with a request to help you not forget | one reminder with every day and time in its when  | no card; an answer that says what it is and lists the few easy-to-forget items, then says you can ask for a reminder for each                                                                            |
| B9  | **[DEVICE: reminder, two months]** "Remind me in October to book the chimney sweep, last year I left it until March"                                                              | card with no date, or "When should I remind you?" | a reminder card for 1 October whose text is "book the chimney sweep" (no "in October" in it)                                                                                                             |
| B10 | **[DEVICE: unclear move]** With two calendar events today, "Move the meeting to 4"                                                                                                | a card naming an event the words never said       | "Which one do you mean?" or a card for the event you named; never a card naming an event with words you did not say                                                                                      |
| B11 | **[DEVICE: clear move]** "Move my piano lesson to Thursday at 5" (with such an event)                                                                                             | card                                              | card, unchanged                                                                                                                                                                                          |
| B12 | **[DEVICE: timing]** Note Send to card for "Wake me at 7" and Send to first word for B1                                                                                           | card ~8 s                                         | card time unchanged (the new look runs beside the card); B1's first word within about 2 s of what a plain question takes                                                                                 |

What to send back: for each row the reply or card shown, the seconds from Send to the card or the
first word, and the `[decide]` and `SidekickPerf pass=` lines (they hold numbers and labels only).
