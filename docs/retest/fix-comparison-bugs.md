# Retest: an early alarm said with no am/pm, and a false premise with Online on (fix-comparison-bugs)

Phone comparison, 21 Dec (docs/LOCAL-RUN-1221.md on `claude/local-results-1221`): T01, an alarm
asked for half past five tomorrow, showed 17:30 on its card; T35, a question that took a wrong
capital for granted, was answered from the false part.

What changed:

- **Alarm times** (`src/engine/clock-half-logic.ts`, the alarm tool in `tools-logic.ts`): the
  argument pass writes the time as said and, apart, `ampm` (am or pm) only when the request says
  or means a half of the day, in any language; code makes the 24-hour time (pm adds 12 below 12,
  am takes 12 off a time the model put in the afternoon, nothing said keeps the time as said). The
  card, the handler and the benches read the same time. Before, the model wrote the 24-hour time
  itself and guessed the half of the day.
- **False premises with a lookup** (`src/engine/premise-logic.ts`, `decide.ts premiseOf`,
  `web/lookup.ts`): while a lookup waits on the network, one short pass writes what the question
  takes as given as a plain yes-or-no question with the model's own answer ("Is X the capital of
  Y? No, Z is."); code reads only its Yes or No. When it is not Yes, the answer's prompt names
  the check and asks the answer to check it against the sources and, where they show it is not
  so, to say that first. Not in front of a plain answer (the pass budget).

Rows (**[DEVICE]** needs the phone):

1. **[DEVICE]** In the early morning or the afternoon, type "Wake me up at quarter to six
   tomorrow". Pass: the alarm card says 05:45 (not 17:45). Log: `[ask] … args` shows `time`
   only (no `ampm` left).
2. **[DEVICE]** Type "Set an alarm for 7 in the evening". Pass: 19:00. "Alarm at 6:20 am": 06:20.
   "Alarm for 18:40": 18:40.
3. **[DEVICE]** With the app in another language (German: "Weck mich um halb sieben"; Spanish:
   "Pon una alarma a las 9 de la noche"). Pass: 06:30; 21:00.
4. **[DEVICE]** While the card is still being written (the draft), it never shows an "ampm"
   line, and the time it shows is the one that rings.
5. **[DEVICE] Online on**, ask a question that takes a wrong fact for granted and needs a lookup,
   in your own words (a wrong capital named in passing, a wrong inventor). Pass: the first
   sentence says the premise is not so and what is true, with a source number. Log:
   `[lookup] premise false` (or `unsure`) between the `[lookup] words by model …` line and the
   answer.
6. **[DEVICE] Online on**, ask a lookup question whose premise is right ("How many people live in
   the capital of Japan, Tokyo?"). Pass: answered normally, no "that is not so". Log: `[lookup]
premise true`.
7. **[DEVICE] timing**: on row 5, compare the `[lookup] words by model in … ms; … sources … in
… ms; read in … ms` line with the time from it to the first word. The premise pass runs during
   the search and page reads; note how much it adds after them (the latency test assumes the
   network takes about 1 s and the pass about 2 s on a Pixel 5: `__tests__/latency-passes-test.ts`
   NET_MS).

Not changed: a plain answer from what the model knows (no lookup) gets no premise pass; the
second look's warning (care-logic.ts, letter D) is still what catches a false premise there.

Automated: `npx jest __tests__/clock-half-test.ts __tests__/premise-test.ts
__tests__/latency-passes-test.ts`. Benches: `fill` (its "clock times" figure) and `premise`.
