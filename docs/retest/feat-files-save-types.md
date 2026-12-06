# Phone retest: files of every kind (branch feat/files-save-types)

Nothing here was tried on a phone. Each step: what to do, then what means pass.

Logs: `adb logcat -s ReactNativeJS | grep -E "\[decide\]|\[save-as\]"`.

## 1. A file with new content, no answer in the chat

1. **[CLOUD: chat_files]** New chat. Type: "Make me a spreadsheet of the planets and how many moons each has".
   - Log: `[decide] save_as …` then `[decide] save_as args save_as format=spreadsheet content=new …`.
   - Status line "Writing what goes in the file…", then "Making the file…".
   - Android: the folder picker opens; pick a folder. Reply: "Saved “….xlsx” in <folder>." with Open.
   - iPhone: reply "“….xlsx” is ready…" with "Save or share" and Open.
   - Open it in Excel or Sheets: one row per planet, the moons column is numbers (select the
     column: the app shows a sum).
2. **[CLOUD: chat_files]** "Make slides about the water cycle" → a .pptx that opens in PowerPoint / Keynote / Slides
   with a title on each slide and bullet points.
3. **[CLOUD: chat_files]** "Make a calendar file for my exams: maths on 3 June at 9, physics on 5 June at 14:00" → an
   .ics; opening it offers to add two events at 09:00 and 14:00 on those days. Reply says
   "It holds 2 events."
4. **[CLOUD: chat_files]** "Save Priya Shah, 07700 900123, as a contact file" → a .vcf that the Contacts app imports.

## 2. The last answer in another kind

1. **[CLOUD: chat_files]** Ask "Plan a three day trip to Rome with a cost table". Then, one after the other:
   "Save that as a PDF", "as a web page", "as Markdown", "as JSON", "as rich text", "as CSV".
   - Each log line: `save_as args … content=last_answer` (or no content).
   - Each file opens; the CSV holds the cost table with plain numbers.
2. **[CLOUD: chat_files]** "Put that in a zip as a PDF and a Word file" → a .zip with two files of the same name.
3. **[CLOUD: chat_files]** "Zip those files" → a .zip holding the files made in this chat.

## 3. From an attached file

1. **[EMU]** Attach a spreadsheet (.xlsx). "Convert this to CSV" → `content=attached`, no "Reading…"
   status, a .csv with the same cells (dates as 2026-01-03).
2. **[EMU]** Attach a short document. "Make flashcards from this as a CSV file" → status "Reading…",
   then a .csv with a question column and an answer column.
3. **[EMU]** Attach a document. "Summarise this" → still a plain answer in the chat (no file).
4. **[EMU]** Attach a spreadsheet. "Add a column with the price including 20% VAT" → still the sheet's
   own answer (a new column), not a file picker.

## 4. Must not change

**[EMU]**

- "Write me a packing list for skiing" → an answer in the chat, no file.
- "Write a note: buy stamps" → a note.
- With a PDF made from text in another script (Greek, Japanese): the reply says how many
  characters are shown as "?" (unchanged until the font work lands).
