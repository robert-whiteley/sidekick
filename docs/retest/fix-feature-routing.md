# Retest: spoken requests for the 21 Dec features (branch fix/feature-routing)

Nothing here was tried on a phone by the agent that wrote it. The changes are unit tested
(`__tests__/feature-routing-test.ts`, `__tests__/readback-logic-test.ts`,
`__tests__/calendar-logic-test.ts`) and benched on the runner (docs/BENCH.md, "Spoken requests for
the new features, 22 Dec"). Capture the `ReactNativeJS` log tag: the `[decide]` line shows the
sorter's word and what followed it. Never send to a real person: use test contacts ("Test Person
A", "Test Person B") with numbers that are yours, set Sending to "Ask me first", and Cancel each
card at the end. Every row is made up.

| Row | Do                                                                                                                                                                                           | Pass                                                                                                                                               |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1  | **[DEVICE]** Have a long page read aloud (Read the screen). While it reads, say in French, German or Spanish to pause, to go on, to go to the next part, to read the part again, and to stop | each does that to the reading; none says the last answer again or touches music; `[decide]` shows `reading`, or `repeat > reading`                 |
| R2  | **[DEVICE]** While it reads, say "Set a timer for 3 minutes"                                                                                                                                 | a timer is set; the reading goes on                                                                                                                |
| R3  | **[DEVICE: test contacts A and B]** "Text Test Person A that the test is moved". Let the read-back window pass (about 10 s). Then say "send it to Test Person B instead"                     | the same card now says Test Person B, read back again, nothing sent; no second card; `[decide]` ends `> draft`                                     |
| R4  | **[DEVICE]** "Add a test review on Friday at 3". After the window: "make it half past four"                                                                                                  | the card says Friday 4:30 PM (not 4:30 AM), same length                                                                                            |
| R5  | **[DEVICE]** With that event card waiting, in German: "Verschieb es auf Samstag"; then in French: "plutôt à dix-huit heures"                                                                 | Saturday, same time; then 6:00 PM, same day. Neither says "I couldn't read that time"                                                              |
| R6  | **[DEVICE]** With that event card waiting, in Spanish: ask to put it in room 2                                                                                                               | the card's place changes; no new event, no "which event?" question                                                                                 |
| R7  | **[DEVICE: test contacts A and B]** With a text card to A waiting, say "also text Test Person B that I am late"                                                                              | a second card for B; the card to A is unchanged (if the first card changes instead, note the `[decide]` line)                                      |
| R8  | **[DEVICE: test contact A]** With a text card to A waiting, say "send it to Test Person A"                                                                                                   | no "Changed" read-back; it takes the usual send path for the Sending setting                                                                       |
| R9  | **[DEVICE]** With a text card waiting, say "What's the weather tomorrow?"                                                                                                                    | the forecast; the card still waits                                                                                                                 |
| R10 | **[DEVICE: a calendar with a few test events]** "Find me a free hour tomorrow"; in French or Spanish: ask when you are free tomorrow morning                                                 | the free gaps of at least an hour; then only gaps before 12:00, with the hours searched said                                                       |
| R11 | **[DEVICE]** In the calendar app, add a test event tomorrow 10:00 to 11:00 and set it to show as "Free". Ask "When am I free tomorrow morning?"                                              | 10:00 to 11:00 is inside a free gap. Set the event back to "Busy" and ask again: the gap is split around it                                        |
| R12 | **[DEVICE]** "What's in my calendar tomorrow?"                                                                                                                                               | the events are listed (the free-marked one too), not free time                                                                                     |
| R13 | **[DEVICE: Android]** Say "Say the name of whoever calls me"; later "Stop announcing who is calling"                                                                                         | the setting's card (it is a critical one: it asks first) and Settings > Connections > Say who's calling switched on; then off. No routine card     |
| R14 | **[DEVICE: Android, notification access on]** "Mute the WhatsApp notifications for an hour"; "Hold my mail notifications for 20 minutes"                                                     | the reply names that app and that long (not all notifications); no routine card, no settings page; `[decide]` shows `routine > missed` or `missed` |
| R15 | **[DEVICE]** "Every weekday at 7 read me the headlines"; "What routines do I have?"                                                                                                          | a routine card; then the list of routines. `[decide]` shows `routine` with no `> not asked`                                                        |
| R16 | **[DEVICE]** "Whenever a notification about my parcel arrives, read it to me"                                                                                                                | a routine card (not a snooze)                                                                                                                      |

## Cannot do

- One app's notifications snoozed: the reply says what was snoozed, and it acts at once (no
  card). On the runner the app named was left out of one request in three (Italian) and two
  held-back ones in three, and a snooze with no app is every notification waiting. Note any reply
  that does not name the app asked for.
- A request to say who is calling reaches the setting when the sorter takes it for a routine (as
  it does "announce who rings me"); "stop saying who is calling" and a Spanish request still went
  elsewhere on the runner (stop_watching, repeat). The switch in Settings > Connections is the way
  to it. Two worked examples in the sorter's kept prompt fixed one more and were taken out: they
  moved as many counted bench cases the wrong way (docs/BENCH.md).
- "Find me an open hour next week" and a French "Je suis libre quand demain matin ?" still went
  elsewhere on the runner (a places search, the date); "free time", "a window" or "availability"
  in the request sorted right.
- A draft's new day is today, tomorrow, a weekday or a date; "the day after tomorrow" or "next
  month" reach the card only when the model writes the date. A time with no morning or evening
  said is taken as the one nearest the draft's own time.
