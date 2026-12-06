# Phone retest: several things at once, and whole long documents (branch feat/files-multi)

Nothing here was tried on a phone. Each step: what to do, then what means pass.

Logs: `adb logcat -s ReactNativeJS | grep -E "\[decide\]|\[inputs\]|\[read\]|\[save-as\]"`.

## 1. Several photos, one request

1. **[EMU]** Take or pick three photos of receipts, one after the other, without sending.
   - Three chips show above the field. The ✕ on any chip removes only that one.
2. **[EMU]** Type "Turn these into a spreadsheet" and send.
   - Log: `[decide] save_as …`, then `[inputs] 3 sent, 3 read, 0 left out, … ms`.
   - Status: "Looking at photo 1 of 3…" to "3 of 3", then "Reading…", then "Making the file…".
   - The .xlsx has one row for each receipt; totals are numbers (a sum shows when selected).
3. **[EMU]** Send three photos again with "Which of these cost the most?".
   - An answer in the chat that names one receipt; no file is made.
4. **[EMU]** Send two photos with no words: the bubble reads "What is in these?", and an answer
   describes each.
5. **[EMU]** Attach 20 things: the 21st is refused with "A message can carry up to 20 photos and files."

## 2. Files together, and a mix

1. **[EMU]** Attach two PDFs (two offers or contracts), ask "Compare these two".
   - The answer speaks of both by name. Log: `[inputs] 2 sent, 2 read, 0 left out`.
2. **[EMU]** Attach two CSV or Excel files with the same columns, ask "What is the total of both?".
   - The answer shows a formula and its result (worked out on the cells, exact).
3. **[EMU]** Attach a photo and a PDF, ask "Does the photo match the invoice?".
4. **[EMU]** Attach one file that cannot be read (a .bin) with a readable one.
   - The answer ends with "(I could not read “….bin”: it is left out.)".
5. **[EMU]** Follow-up questions after any of these are answered from the same set without re-reading
   (no new `[inputs]` line).

## 3. A whole book

1. **[EMU]** Attach a long PDF or EPUB (200+ pages). Ask "Summarise this book".
   - PDF: status counts pages while it reads them all, then "Reading part 1 of N (about … left)…".
   - Log at the end: `[read] parts=N read=N … ms`.
   - The summary covers the end of the book, not only its start.
2. **[EMU]** During "Reading part …", press Stop.
   - The reply is "Stopped after reading K of N parts." Log: `[read] … stopped`.
3. **[EMU]** Ask a look-up: "What does it say about <a name from the middle>?".
   - One short wait, an answer, and under it "(From the N passages that best match, of M. Ask me to read all of
     it for an answer from the whole text.)".
   - Log: `[read] parts=N read=0`.
4. **[EMU]** "Make flashcards from this as a CSV file".
   - Every part is read; the CSV has rows from the whole book (question, answer).

## 4. Unchanged

1. **[EMU]** One photo with a question, one file with a question, "Save that as a PDF" after an answer:
   all as before.
