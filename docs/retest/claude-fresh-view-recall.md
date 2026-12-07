# Retest: a clean chat after a gap, recall with a jump, search (claude/fresh-view-recall)

Not tried on a phone. Logic is covered by `__tests__/fresh-view-test.tsx`; the screen wiring (scroll,
highlight, the keyboard) has only been type-checked. Needs a phone with a few days of chat in it.

## 1. A clean chat after a gap

1. **[DEVICE: clean chat after a gap on the Pixel]** Chat with Sidekick, close the app, wait four hours (or move the phone's clock on four hours and reopen). Pass: the chat opens at once to "How can I help?" with the box ready; no old messages show; `[start] chat history shown` appears in the log with no `[chat] history` query before it; a small grey "Earlier conversation" and "Search chat" sit at the top.
2. **[DEVICE: clean chat after a gap on the Pixel]** Ask "What did I just ask you before this?" Pass: it can still answer from the earlier conversation (the model's context was kept).
3. **[DEVICE: clean chat after a gap on the Pixel]** Tap "Earlier conversation", or scroll up. Pass: the last exchanges appear above, with a grey day heading ("Yesterday", "Mon 3 Nov") before each new day; what you were reading stays in place; scrolling further loads more.
4. **[DEVICE: clean chat after a gap on the Pixel]** Leave the app for 20 minutes and come back. Pass: the chat is as you left it (no clean view). After four hours: clean again.

## 2. Recall with a jump

1. **[DEVICE: recall jump on the Pixel]** Ask Sidekick how to cook something, wait for the clean view (as above), then ask "What did you tell me about cooking chicken?" Pass: the answer names it and a small grey line under it quotes the old answer with its day; the log has `[source] answer drawn from a note`.
2. **[DEVICE: recall jump on the Pixel]** Tap that line. Pass: the chat scrolls to the original answer, loading older history if needed, and it is marked for about two seconds. The ↓ button brings you back to the end.

## 3. Search chat

1. **[DEVICE: search chat on the Pixel]** Tap "Search chat", type "chicken". Pass: matching exchanges list newest first with their day, your question and the matching words; nothing is listed under two letters.
2. **[DEVICE: search chat on the Pixel]** Tap a result. Pass: the search closes and the chat jumps to that exchange as in 2.2.

## 4. Emulator flow

`fresh_view` (scripts/android-emu.sh, by name only; `Emu-Flows: fresh_view` on an android-emu/ branch): asks a question, moves the emulator's clock 29 hours on, reopens, and checks the clean view, "Earlier conversation" with a day heading, and Search chat opening its result. It moves the clock and puts it back at the end.
