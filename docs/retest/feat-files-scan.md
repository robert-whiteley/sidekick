# Phone retest: photos of pages into a scanned PDF (branch feat/files-scan)

Nothing here was tried on a phone. Each step: what to do, then what means pass.

Logs: `adb logcat -s ReactNativeJS | grep -E "\[decide\]|\[scan\]|\[save-as\]"`.

## 1. Several pages, one PDF

1. **[EMU]** Lay a printed page on a darker table. Take a photo of it at a slight angle, then of two more
   pages (three chips wait above the field).
2. **[EMU]** Type "Scan these into one PDF" and send.
   - Log: `[decide] save_as …`, `save_as args … format=pdf content=attached`, then
     `[scan] pages=3 straightened=3 lines=… … ms`.
   - Status "Scanning page 1 of 3…" to "3 of 3".
   - The PDF has three pages; on each the sheet fills the page with straight edges, paper is
     white, print is dark. The reply says "…, 3 pages."
   - In a PDF viewer, search for a word from a page: it is found (Latin letters).
3. **[EMU]** If the log says `content=new` instead: the PDF holds typed-out text, not the pictures. Note
   it; "Make a PDF of these photos" is the other wording to try.

## 2. One page

1. **[EMU]** One photo of a letter, "Scan this document" → a one-page PDF as above.

## 3. When no page edge can be found

1. **[EMU]** A page on a white table (no edge to see), or a photo that is not a document.
   - The page goes in as photographed, and the reply says "On 1 page I found no page edge: it
     is in as photographed."

## 4. Text reading not downloaded (Android)

1. **[EMU]** With the photo-text files not downloaded, scan a page.
   - The PDF is made; the reply says it cannot be searched.

## 5. Other scripts

1. **[EMU]** Scan a page printed in Greek, Cyrillic or Chinese.
   - The page picture is right; the reply says words in those scripts are not searchable.

## 6. Unchanged

1. **[EMU]** A photo with "What does this letter say?" → an answer in the chat, no file.
2. **[EMU]** A photo with "Turn this into a spreadsheet" → a spreadsheet, as before.
