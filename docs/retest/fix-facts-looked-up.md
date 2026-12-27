# Retest: facts that can have changed (27 Dec 2026, branch fix/facts-looked-up)

Nothing here was tried on a phone or an emulator by the agent that wrote it. It is unit tested
(`__tests__/web-lookup-test.ts`, `__tests__/web-news-test.ts`) and benched (docs/BENCH.md, "Facts
that can have changed"). Use your own questions, not the bench's.

Keep `adb logcat` open for the `[lookup]` lines.

1. **[DEVICE] [ONLINE]** Ask who won the latest edition of a big tournament, in three sports.
   Pass: `[lookup]` lines each time and an answer with a source and its date, or that the search
   did not find it. Never a name with no source.
2. **[DEVICE] [ONLINE]** Ask for the current standings of three leagues. Pass: as row 1. When the
   sources do not hold the table the answer says so and the search window opens after it.
3. **[DEVICE] [ONLINE]** Ask who holds an office, runs a company and has a record, in English and
   two other languages. Pass: as row 1. A company's head is the known weak one.
4. **[DEVICE] [ONLINE]** Settled facts: who wrote a classic, a capital, who won in a named year,
   how something works. Pass: most have no `[lookup]` line and start as fast as before; note the
   time to the first word against the last build (about 0.9 s more is expected on a Pixel 5, from
   the longer line in the prompt).
5. **[DEVICE]** Online on, flight mode on: rows 1 and 4. Pass: row 1 says it could not check and
   gives no name; row 4 is still answered.
6. **[DEVICE]** Online off: rows 1 and 4. Pass: as in the last build.
