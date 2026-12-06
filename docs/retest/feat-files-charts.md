# Phone retest: charts, and PDFs in every script (branch feat/files-charts)

Nothing here was tried on a phone. Each step: what to do, then what means pass.

Logs: `adb logcat -s ReactNativeJS | grep -E "\[decide\]|\[save-as\]"`.

## 1. A chart from numbers in the chat

1. **[CLOUD: chat_files]** Ask "What are the populations of the five biggest countries? Put them in a table."
2. **[CLOUD: chat_files]** Then "Make a bar chart of that".
   - Log: `[decide] save_as …`, `save_as args … format=chart … chart=bar`, then
     `[save-as] chart bar points=5`.
   - A picture shows in the chat under "Here is the chart, “….png”.": five bars, names under
     them, an axis with round numbers, a title. Text is sharp, nothing is cut off.
   - "Save to a folder" (Android) / "Save or share" (iPhone) saves a PNG; Open shows it.
3. **[CLOUD: chat_files]** "Now as a pie chart" → slices with a key that gives each value and its share.
4. **[CLOUD: chat_files]** "Make a line chart of the temperature in Oslo for each month" (no table in the chat) → the
   model writes the numbers first, then a line with twelve points is drawn.
5. **[CLOUD: chat_files]** Labels in another script: "Bar chart: 東京 14, 大阪 9, 名古屋 5" → the labels show as written.

## 2. A chart from a spreadsheet

1. **[EMU]** Attach a spreadsheet with a column of groups and a column of amounts (teams and costs).
2. **[EMU]** "Draw a bar chart of the cost per team".
   - Either log is a pass: `[decide] answer` with the sheet's formula answer and a picture
     under it, or `[decide] save_as … format=chart`.
   - The bars' values are the sheet's exact totals (check one against the app's "Total" line
     or against Excel).
3. **[EMU]** "Pie chart of the number of rows per team" → slices from counts.
4. **[EMU]** "Scatter chart of price against quantity" → points; both axes are numbers.

## 3. A PDF in every script

1. **[CLOUD: chat_files]** Ask "Write a short greeting in Greek, Russian, Chinese and Arabic". Then "Save that as a PDF".
   - No `[save-as] print:` line in the log (that line means printing failed).
   - The PDF opens with every script readable, Arabic running right to left; the reply does
     not mention letters shown as "?".
2. **[EMU]** Ask something in English, "Save that as a PDF" → as before (made at once, Helvetica).
3. **[EMU]** Text in the printed PDF can be selected and searched in a PDF viewer.
