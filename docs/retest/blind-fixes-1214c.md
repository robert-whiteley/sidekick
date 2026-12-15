# Retest: blind round fixes (advice, language, long input, interpreter phrase)

1. **[DEVICE: Pixel 5]** Ask an everyday practical problem in your own words (something that wears out, jams or will not connect). Pass: the reply gives two to four concrete steps, safest first, with no question back when a sensible default exists, and names no setting, price or number it cannot know.
   Result 15 Dec 2026 (Pixel 5, replay debug of main adc888b3): Not run 15 Dec: laptop closed.
2. **[DEVICE: Pixel 5]** Type a question in a Latin-script language other than English, then one in a non-Latin script (Russian, Japanese, Arabic). Pass: each reply is in the language written, as full as the English answer; a tool's data reply (the time, the battery) follows the language too.
   Result 15 Dec 2026 (Pixel 5, replay debug of main adc888b3): Not run 15 Dec: laptop closed.
3. **[DEVICE: Pixel 5]** Paste a long message (about 2,000 characters) listing many things to do. Pass: the reply says what it is in one sentence and lists five or fewer items to act on, most urgent first; it does not copy the message; `[long]` in the log shows the first text within a few seconds of the prompt being read and the whole reply well under the 30 s measured before.
   Result 15 Dec 2026 (Pixel 5, replay debug of main adc888b3): Not run 15 Dec: laptop closed.
4. **[DEVICE: Pixel 5]** Paste the same long list and add "remember this". Pass: a note or fact is saved from a short gist, no "unparsed" arguments line in the log.
   Result 15 Dec 2026 (Pixel 5, replay debug of main adc888b3): Not run 15 Dec: laptop closed.
5. **[DEVICE: Pixel 5]** Say "Tell the shopkeeper in Spanish: do you have this in a larger size?". Pass: the translation is only the sentence for the shopkeeper, not the instruction.
   Result 15 Dec 2026 (Pixel 5, replay debug of main adc888b3): Not run 15 Dec: laptop closed.
