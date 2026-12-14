# Retest: screen polish (claude/polish-screens)

Every page except the chat, seen on an emulator at 360 dp wide with the system text at 130% and 200%, light and dark (flow `screens_large`, `scripts/android-emu.sh`). Jest passes (`__tests__/polish-screens-test.ts`); the rows below need the real phone.

1. **[DEVICE: docked bar]** Phone text size at the largest, open Settings, then any sub-page. Pass: the page's own content has more room than the Ask Sidekick bar; the bar is one field high until a question is asked, and an answer or card in it never covers more than a third of the screen (scrolls inside). The "Make Sidekick your phone's assistant" offer is in the chat only.
2. **[DEVICE: header titles]** Text size at the largest, open Settings › Backup and restore. Pass: the title in the top bar is whole or ends in "…" no earlier than the phone's own apps do, and the back arrow is unchanged.
3. **[DEVICE: captions at large text]** Text size at the largest, open Live captions from the chat's menu. Pass: the title "Live captions" is on its own line with Back; A−, A+ and Contrast wrap beneath it; the note at the bottom reads as lines of words, not letter by letter; Keep and Source are tappable.
4. **[DEVICE: erase without a photo]** Open the Erase page with no photo (for example from a link). Pass: a sentence says to ask about a photo and tap "Brush over it"; no empty canvas with a dead Erase button.
5. **[DEVICE: licences]** Settings › About › Licences. Pass: no file names or folders (docs/, scripts/) are shown in the text.
6. **[DEVICE: text sizes]** Walk Settings, Memory (all tabs), Storage, Routines, Smart home, Backup at 130% and 200% in dark and light. Pass: nothing is cut off mid-word, no two texts overlap, every row and button can be tapped without hitting its neighbour, and the screenshots from flow `screens_large` match what the phone shows.
7. **[DEVICE: translated buttons]** Phone language German. Open Memory › Timeline, delete a memory: the confirmation, its buttons and the sheets' "Cancel" are in German.
