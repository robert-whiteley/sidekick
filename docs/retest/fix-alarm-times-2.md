# Retest: alarm times in words, with no half of the day, and two readings that differ (fix-alarm-times-2)

Follow-up to `fix-comparison-bugs` (PR 627, phone comparison 21 Dec, T01). The fill bench's own
alarm cases still set wrong times: a time in words took the hour it was ("ten past six" said at
16:20 became 16:06), an evening hour was read as 18:00, and a quarter before the hour with no half
said came back in the afternoon. The "if my next alarm is before 6, move it" request was declined.

What changed:

- The alarm's argument pass shows no clock (`ToolSpec.clockFree` in `tools-logic.ts`) and writes
  `hour`, `minute`, `ampm` and `in_minutes` (a span from now) apart; code puts them together
  (`src/engine/clock-half-logic.ts`). No half said: the time as a clock reads it.
- An hour or minute that is none of the digits the request says is asked for once more; still at
  odds, the time is left out and the alarm asks for it.
- A time said only in words is read a second time by a short pass with nothing but the request;
  when the readings differ, the alarm asks "What time should the alarm ring?".
- Repeat days only for an alarm that repeats (a one-off for tomorrow came back repeating).

Rows (**[DEVICE]** needs the phone):

1. **[DEVICE]** In the afternoon, type "I want to be up at ten past six". Pass: the card says
   06:10 (not 16:06 or 18:10), and no repeat day.
2. **[DEVICE]** "Alarm at 8 in the evening for my pills". Pass: 20:00.
3. **[DEVICE]** "Set an alarm for 6:30" in the afternoon and at night. Pass: 06:30 both times.
4. **[DEVICE]** "Alarm in 40 minutes". Pass: the card shows now plus 40 minutes.
5. **[DEVICE]** A time said before the hour in another language: Dutch "Zet een wekker om half
   negen", Polish "Budzik na wpół do ósmej", Italian "Svegliami alle otto meno un quarto". Pass:
   08:30, 07:30, 07:45 on the card, or the question "What time should the alarm ring?"; never
   another time. Answer the question with "8:30": the alarm card says 08:30.
6. **[DEVICE]** "If my next alarm is before 6, move it to 6:15". Pass: a card for 06:15, not an
   answer in words (the alarm card does not check the condition; note what happens to the earlier
   alarm).
7. **[DEVICE]** Timing: "Wake me at seven" (words) against "Wake me at 7" (digits). The words one
   has one more short pass before its card (`[llm] pass arguments` twice in the log); note the
   seconds between the request and the card for both.
