# Retest: chat polish

1. **[DEVICE: Pixel 5, large system font]** Type a paragraph in the chat box, in the docked Ask bar, and in a note on the Memory page. Pass: each box grows line by line with every line fully visible, then scrolls; the last chat message stays visible above it.
   Result 14 Dec 2026 (Pixel 5, replay debug of robert-whiteley/sidekick#514 on main e43bc1b7, font size 1.3): **PARTIAL**. Chat box only: grows line by line, then scrolls. With the keyboard up at font 1.3 the box takes all the room between the Listen panel and the keyboard, so the last chat message is not visible above it. The docked Ask bar and Memory note were not tried.
2. **[DEVICE: Pixel 5]** Queue two messages while an answer is written. Pass: Send now, Edit and Remove are each easy to hit with a thumb and wrap to a second line at a large font.
3. **[DEVICE: Pixel 5, Arabic or Hebrew system language]** Open the chat. Pass: the header, answer actions, attachments and cards mirror; nothing is cut off at either edge.
4. **[DEVICE: Pixel 5]** Open Ask about a page with a long answer at font size 2.0. Pass: the answer block scrolls inside, the field below it stays fully visible with the keyboard up.
