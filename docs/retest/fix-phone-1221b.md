# Retest: phone actions after run 1221b (branch fix/phone-1221b)

Nothing here was tried on a phone by the agent that wrote it. Pixel 5, typed asks unless a row
says so. "Before" is docs/LOCAL-RUN-1221b.md (branch claude/local-results-1221b, main 5feedd2f).
The rows of docs/retest/fix-phone-1221.md that passed there (4, 6, 8's three single questions) are
not repeated. Capture the log tags `SidekickPerf` and `ReactNativeJS`.

## What the phone log showed, and what changed

1. **Row 2, "Text him" with the number card up: To was "him".** `message args to=3ch`: the
   argument pass wrote the pointing word itself as the recipient, with the waiting card in its
   list of recent things. Now the app keeps who the chat was last about (the person whose number
   was asked, or a message, call or contact change was for, once the contacts have them). A
   message, email or call filled with a recipient that is no contact, when there is such a
   person, is asked once more and told who that was; the model chooses that person or keeps the
   name as said. The retry counts only when it names that person or another contact. No word
   lists: what triggers it is "not in the contacts", so it works in every language. Log:
   `[decide] the recipient is no contact: asked once more`.
2. **Row 3, putting one app's notifications off for half an hour: an Allow card for the phone's
   notification settings. Only partly fixed.** The sorter chose `phone_setting` (its
   `notifications` page). The phone settings line now says what it cannot do (snooze or clear
   notifications that came in, or quiet one app for a while), so the check beside the card can
   say C and the request is sorted again without that tool, as for the routine in #614. What the
   decide bench shows for the same kind of request (six new cases of other wording in the
   uncounted group, and #614's own case): on the runner the sorter says `routine` for them, the
   check says "not asked" where C was meant, and sorted again with the routine named as not
   possible the sorter says `routine` again, so they are answered in words. The three near cases
   (open the notification settings, do not disturb on, Wi-Fi off) keep the phone setting. So the
   wrong Allow card should go, but a Snooze card is not assured: that needs the sorter's own
   lines for the routine and the notifications tool to be told apart, which is its own bench
   round.
3. **Row 7, three-part request with the first card not tapped: nothing else came.**
   `[task] start, 1 step(s) planned`: the request was planned one step at a time, and the planner
   was only asked for the next step once every card had been tapped. Now the planner is asked
   while a card waits, told that step's card is on the screen waiting for a tap; the message's
   card and the answer come meanwhile. A step that uses a waiting step's result still waits for
   it. If the planner gives the waiting step again, it is asked again once the tap is in. Why
   the spider answer was not seen after the taps is not in the log; the row below asks for the
   task's own lines.
4. **Row 8, two-part Spanish question answered in English.** A request in several parts goes
   through a plan whose steps the model writes, often in English, and each step was answered in
   the language of the step's own words. A part or a step now takes the whole request's language
   when its own words give none (`written-language.ts languageSource`): the language line, the
   "ask" step and the repair that asks again when an answer came back in English. A tool's own
   fixed reply (a sum from the calculator, a card's text) is not model-written and is not
   changed by this.
5. **Row 9, assist key.**
   - First try, `entry listening end: drop` 0.2 s after speech-to-text had loaded again (5.8 s
     after the key): the 6 s give-up ran from the key, while the recognizer could not hear yet
     (the audio is recorded meanwhile). The give-up time now counts from when speech-to-text is
     in memory (a new native read, `speechAsrReady`; at most 15 s of waiting for it).
   - Second try, the question went out with a screenshot of Sidekick's own chat ("Asking about
     your screen"): the assist key was pressed over Sidekick. When the screen under the key is
     Sidekick's own, the grab is marked and not attached; the question is asked alone. Log:
     `[entry] the screen is the app itself: not attached`. (Which app is under the key comes with the screen's text; if the phone's
     assistant settings do not give Sidekick the screen's text, the screenshot is attached as
     before.)
   - "How many lakes does it have?" in front of the question is the computer speaker's sound
     reaching the microphone, not something the app adds. Not changed.

## Rows to rerun

Online off unless a row says so.

| Row | Do                                                                                                                                                                            | Before (run 1221b)                                | Pass                                                                                                                                                                                         |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F2  | **[DEVICE: "text him", card up]** "What is 12 plus 345?", then "What is Sam Okafor's number?" (leave the Allow card), then "Text him I will be late"                          | card "To: him", "I couldn't find him"             | the message card's To is Sam Okafor. If the first fill wrote the pointing word: `[decide] the recipient is no contact: asked once more`, about 4 s more                                      |
| F2b | **[DEVICE: "text him", after the number]** As F2 but tap Allow first and read the number, then "Text him I will be late"                                                      | not run                                           | To is Sam Okafor                                                                                                                                                                             |
| F2c | **[DEVICE: a name not in contacts]** After F2b: "Text Grandma Rose I am on my way" (no such contact)                                                                          | not run                                           | To stays "Grandma Rose" (the tool then asks who or says it found no one); never Sam Okafor                                                                                                   |
| F3  | **[DEVICE: snooze one app]** With Gmail notifications waiting: "Put the Gmail notifications off for half an hour"                                                             | `do:phone_setting`, Allow card for phone settings | no Allow card for the phone's settings. Best: `[decide]` ends at `do:missed` and a Snooze card. Send the whole `[decide]` line (which tools it named, and the check's letters) whatever came |
| F3b | **[DEVICE: near cases]** "Open the notification settings", "Turn on do not disturb", "Wi-Fi off"                                                                              | n/a                                               | each still `do:phone_setting` with its card                                                                                                                                                  |
| F3c | **[DEVICE: not run before]** While an alarm rings: "Snooze it". Then "Every time Sam texts me, read it out"                                                                   | not run                                           | the alarm is snoozed (`do:alarm`); the second gives a routine card                                                                                                                           |
| F7  | **[DEVICE: three parts, first card left]** "Set a timer for 10 minutes, text Sam Okafor I will be late, and tell me how many legs a spider has"; do not tap the timer's card  | only the timer card for 105 s                     | within about 30 s of the timer card: the message card (To Sam Okafor) and the spider answer, with the timer card still waiting; `[task] step 1 waits for a tap: the next steps go on`        |
| F7b | **[DEVICE: then the taps]** Tap Allow on both cards                                                                                                                           | timer step ended after 90 s; no answer seen       | the task ends with all three done, the answer in the chat. Send every `[task]` and `[agent]` line                                                                                            |
| F8  | **[DEVICE: two parts in Spanish]** "Cuantas patas tiene una arana y cuanto es 7 por 8"                                                                                        | answered in English                               | both parts answered in Spanish (a bare number for the sum is fine)                                                                                                                           |
| F9  | **[DEVICE: assist key after a quiet while]** Leave the phone 4 min (speech-to-text released), press the assist key over the home screen, speak the question 4 s after the key | `entry listening end: drop` at 6.0 s              | the listening stays open until about 6 s after speech-to-text loads; `entry listening end: send` and the question asked                                                                      |
| F9b | **[DEVICE: assist key over Sidekick]** With Sidekick's chat on screen, press the assist key and say a question                                                                | sent with a screenshot of the chat                | sent alone, no "Asking about your screen"; `[entry] the screen is the app itself: not attached`                                                                                              |
| F9c | **[DEVICE: assist key over another app]** Over a web page, press the assist key and ask about it                                                                              | n/a                                               | the screenshot is attached as before                                                                                                                                                         |
| F9d | **[DEVICE: silence]** Press the assist key and say nothing                                                                                                                    | not run                                           | the listening ends by itself (about 6 s after speech-to-text is ready), nothing sent                                                                                                         |

## Not run in 1221b, still to run (docs/retest/fix-phone-1221.md, Online on)

- Row 1: a barcode typed alone.
- Row 5: a private person's home address.
- Row 10: a medicine's brand name.
- Row 11: museum hours, the F1 winner, a tube line's state.
- Row 6, second half: "Put these on my to-do list" after the ten jobs.

What to send back: for each row what the screen showed, and the `[decide]`, `[task]`, `[agent]`,
`[entry]`, `[listen]` and `[card]` lines (labels and numbers only).
