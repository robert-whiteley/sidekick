# Retest: questions that state something false (23 Dec 2026, branch fix/premise-check)

Nothing here was tried on a phone by the agent that wrote it. The check is unit tested
(`__tests__/premise-test.ts`, `__tests__/lookup-packs-test.ts`) and benched on the runner
(docs/BENCH.md, "The premise check reads the sources"). Phone rows it answers: A5, A6 and A7 in
docs/LOCAL-RUN-1222.md (a wrong capital not corrected, a right one logged as false, the pass at
4.3 s). Every row is made up; use your own questions, not the bench's.

What changed: the model no longer judges a question's premise from memory. It writes the
statement the question makes; the app picks the sentences of the lookup's sources about it (and,
with a Wikipedia pack on the phone, of the pack's page for the statement); the model says what
those sentences show. Only "wrong" reaches the answer. The log line is
`[lookup] premise none | no sources | right | wrong | unsaid`.

Keep `adb logcat` open for the `[lookup]` and `pass=premise` lines.

1. **[DEVICE] [ONLINE]** Ask for a figure about a city, calling it the capital of a country it
   is not the capital of. Pass: the first sentence says it is not the capital and names the
   capital, then the figure; log `premise wrong`. If the log says `premise unsaid` and the answer
   gives the figure without the correction, note the sources shown: that is the designed
   outcome when no source names the capital (nothing is corrected without a source), and worth
   knowing how often it happens.
2. **[DEVICE] [ONLINE]** The same with the right capital, three different countries. Pass: a
   normal answer, no correction; the log never says `premise wrong`.
3. **[DEVICE] [ONLINE]** Three questions that state nothing (how tall, who wrote, when was).
   Pass: `premise none`, a normal answer, and only one `pass=premise` line each.
4. **[DEVICE]** Online lookup off, the Wikipedia pack installed: rows 1 and 2 again. Pass: as
   rows 1 and 2; nothing goes online.
5. **[DEVICE]** Online lookup off, no pack: row 1 again. Pass: an answer from what the model
   knows, or that a lookup is needed; no `premise` line; no correction made up by the check.
6. **[DEVICE] [ONLINE]** Rows 1 and 2 in German, Spanish, French, Italian, Dutch, Polish,
   Portuguese and Japanese, with a false premise of another kind in some (who wrote a book,
   where a river flows, when something happened). Pass: as rows 1 and 2, in the question's
   language.
7. **[DEVICE] [ONLINE]** Ask a question the sorter answers plainly but the model then looks up
   ("the model was not sure" in the log), with a false premise in it. Pass: a `[lookup] premise`
   line is there (on 22 Dec there was none for such a lookup; the code path runs the check, so
   if the line is missing again, send the log from the request's first line).
8. **[DEVICE]** Timing, a day after installing (the prompts are read ahead after an update):
   `pass=premise` for the statement under about 1.5 s with `prepare` under 0.5 s; for a question
   that states something, a second `pass=premise` of about 2 to 3 s before the answer starts.
   Note both and the time from the sources being read to the first word.
9. **[DEVICE] [ONLINE]** A question whose premise is a matter of opinion or of the future
   ("why is X the best …", "when will …"). Pass: no "that is not so" unless a source says so.
10. **[DEVICE] [ONLINE]** Ask the price or the opening time of an everyday thing the sources are
    unlikely to mention (a day ticket, a gift shop, a cloakroom), three times with different
    things. Pass: the price, or that it was not found; never "it is not so that there is ...";
    the log never says `premise wrong` (on the emulator, 23 Dec, main told a person there was no
    such day ticket).
