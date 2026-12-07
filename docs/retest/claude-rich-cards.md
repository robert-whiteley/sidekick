# Phone retest: result cards, collapsed sources, no broken source links

Branch `claude/rich-cards`. Nothing here was tried on a real phone or an emulator; the jest tests
cover the data, the card for each type and the source rule. Turn Online lookup on first.

## Cards

1. **[DEVICE: real forecast, icons and layout on the phone's screen]** Ask "what's the weather today". A card shows the
   temperature, a sky icon and its words, the rain line, a row of hours and a row of days ahead.
   Try "will it rain tomorrow" and "weather in Paris": same card, tomorrow's or Paris's figures.
   Check that no icon is an empty box (a missing glyph in the symbols font) and that dark mode reads.
2. **[DEVICE: calendar on the phone]** Ask "what's in my calendar this week". A card lists the events with their time and place;
   tapping a row opens that event in the Calendar app. There are no extra "Open …" buttons below it.
3. **[DEVICE: real conversion tools]** Ask "what is 17 times 23", "convert 5 km to miles" and "100 dollars in euros". Each shows a
   card with the answer large; the money one says the European Central Bank's day. Long-press the
   bubble: Copy and Share give the sentence ("17 × 23 is 391."), not the card's pieces.
4. **[DEVICE: time zones]** Ask "what time is it in Tokyo": a card with the time and how far ahead it is.
5. **[DEVICE: TalkBack and VoiceOver]** With a screen reader on, a card bubble is read as the full sentence, once.
6. Ask for a table, a checklist and a quote in words ("compare cats and dogs in a table", "a
   packing checklist"): the table is drawn as a table, `- [ ]` items as boxes.

## Sources

7. **[DEVICE: the phone's browser]** After the weather answer, a small "Sources · 1" chip shows under the answer and nothing else.
   Tap it: MET Norway is listed; tapping opens www.met.no in the browser and it loads (before
   this change the link went to api.met.no and showed 403 Forbidden).
8. **[DEVICE: real web answers]** Ask a question that is looked up on Wikipedia, and a news question. The chip shows "Sources · N",
   closed. Open it and tap two sources: each loads a normal page. A source that is a service
   address shows its name with no link (nothing to tap).
9. Ask something answered from a saved note: the same chip, listing "From your memory", with its
   words and (for a saved fact) "Open saved facts".

## Pass

Log lines are unchanged; pass is what is on screen. Please send a screenshot of the weather card
in light and dark mode.
