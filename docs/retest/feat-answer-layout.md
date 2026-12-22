# Retest: Clearer answer layout (feat/answer-layout)

Nothing here was tried on a real phone yet. Type each question (a spoken one stays plain).

1. **[DEVICE: steps]** "How do I reset my router? Give numbered steps."
   Pass: the steps are numbered 1, 2, 3… in order even when the model wrote "1." for each; a
   line that goes on under a step stays with it; the numbers line up at 10 and above.
2. **[DEVICE: headings]** "Write a packing list for a weekend away, with a heading for each bag."
   Pass: the headings are a size larger and bold; a `---` line shows as a thin rule, never as
   dashes.
3. **[DEVICE: table]** "Compare three phone plans in a table: price, data and contract length."
   Pass: price and data columns line up on the right; the table fits the bubble.
4. **[DEVICE: wide table]** "Make a table of the planets with five columns."
   Pass: the table keeps readable columns and scrolls sideways inside the bubble; the page itself
   does not scroll sideways.
5. **[DEVICE: TalkBack]** With TalkBack on, focus the answers from rows 1 and 3.
   Pass: the steps are read with their numbers; each table row is read with its column names
   ("Plan: Basic, Price: £5"); the rule is not read.
6. **[DEVICE: read aloud]** Long-press the answer from row 2 → Read aloud.
   Pass: no "dash dash dash" or "equals" is spoken.
7. **[DEVICE: dark mode, largest text]** Repeat rows 1 and 3.
   Pass: readable, nothing cut off.
