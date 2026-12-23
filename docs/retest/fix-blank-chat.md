# Retest: fix/blank-chat

A message with two or more photos was drawn as high as the whole chat, so its own answer and every
later message lay past the end, where nothing could be scrolled to. Every row that scrolls sideways is
now as high as what is in it.

Keep the app's data.

1. **[DEVICE: Pixel 5]** Share two photos to Sidekick in one message and ask about them, then ask two
   short questions. Pass: the photos are one low row, and each answer shows under its question with no
   gap. The arrow to the latest message goes to the last answer.
2. **[DEVICE: same]** Close and open the app, scroll up to the photos and down again. Pass: the same;
   nothing is blank. Tap a photo. Pass: it opens full screen and swipes to the other.
3. **[DEVICE: same]** Ask for a table with six columns, and for a short piece of code with one long
   line, then one more question. Pass: both scroll sideways, and the next answer is right under them.
4. **[DEVICE: same]** Attach three files and two photos before sending. Pass: the row above the text
   box is one row high and scrolls sideways.
5. **[DEVICE: same]** Open a screen with tabs, and a moment with several pictures in the chat and full
   screen. Pass: they look as before.
6. **[DEVICE: iPhone]** Steps 1 and 3.
