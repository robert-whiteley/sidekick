# Retest: gap-files (sheet totals, files saved to Downloads, phone file search)

Nothing here was tried on a real phone; the emulator run is the proof.

1. Share a spreadsheet of prices, ask "Add 20% VAT to each price and give me the new total".
   Pass: the reply says "Total: 234" after the new column.
2. Share a runs CSV (minutes and km), ask "What was my average pace in minutes per kilometre?".
   Pass: about 6.1, from total minutes over total km.
3. With phone search off, ask "Find my Acme invoice from November and tell me the total".
   Pass: the phone's file picker opens at once (log `[sources]` no error); pick the invoices;
   the answer follows with 184.50 and no "Phone search is off" dead end. Cancelling the picker
   keeps phone search off and shows the Open Phone search button.
4. Then ask "Which of my two Acme invoices is bigger, and by how much?". Pass: November, by 88.30.
5. Ask "Make me a spreadsheet of these expenses: train 23.50, hotel 89, dinner 31.20", then
   "Save that as a PDF". Pass: log `[save-as] saved to Downloads` for each, and both files are in
   the Downloads folder (Android 10 and later; older phones use the folder picker).
6. After sharing a letter once, ask about it later without sharing it: the answer comes from
   memory, not a web search.
