# Retest: Pictures in answers (feat/answer-pictures)

Nothing here was tried on a real phone yet. Online lookup on for rows 1 to 4.

1. **[DEVICE: picture shown]** Ask a question that is answered from Wikipedia about a place, an
   animal or a painting (for example "When was the Sydney Opera House built?").
   Pass: under the answer, the article's picture, then a small credit line "author · licence ·
   Wikimedia Commons". The log has `[picture] lead picture N bytes in N ms`.
2. **[DEVICE: credit link]** Tap the credit line.
   Pass: the picture's page on Wikimedia Commons (or Wikipedia) opens in the browser.
3. **[DEVICE: screen reader]** With TalkBack (or VoiceOver) on, move through the answer.
   Pass: the picture is one stop, read as "Picture: <article title>"; the credit is read as a link.
4. **[DEVICE: setting off]** Settings › Privacy › Online lookup › turn off "Pictures in answers",
   ask the same kind of question again.
   Pass: no picture and no `[picture]` line; no request to `upload.wikimedia.org`.
5. **[DEVICE: Online off]** Turn Online lookup off and ask the question.
   Pass: the answer from the phone, no picture.
6. **[DEVICE: no free picture]** Ask about an album or a film whose Wikipedia picture is a cover
   (non-free).
   Pass: no picture, the answer as before.
7. **[DEVICE: large text, dark mode]** Repeat row 1 at the largest font and in dark mode.
   Pass: the picture fits the bubble's width, the credit wraps to at most two lines and stays
   readable.
8. **[DEVICE: after a restart]** After row 1, close Sidekick fully (swipe it away) and open it again.
   Pass: the answer comes back with the same picture and credit under it, and the credit still
   opens its page. No new `[picture]` line and no request to `upload.wikimedia.org`.
