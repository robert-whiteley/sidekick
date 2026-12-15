# Retest on a phone: Remember this, catch me up and the meeting brief (claude/capture-1213)

Android. Rows marked EMU run in the `capture_inbox` emulator flow (screenshots in the run). The
rest need a phone: the system pickers, the clipboard, the microphone, notification access and a
calendar with real events do not exist on the emulator.

1. **[EMU]** **Write and keep.** Memory, Remember tab, type a line with a date in it, tap Keep. Expect "Kept.",
   the line in the list, then in the chat "What did I keep about it?" answered from it.
2. **[EMU]** **Share a text.** Share a text from another app to Sidekick. Expect the chat to open with the text in
   the box and a row "Keep it to ask about later?"; "Remember this" keeps it and says so.
3. **[DEVICE: Android phone]** **Share a link and a picture.** Share a web page link from Chrome, and a photo from the gallery. Both offer
   "Remember this". The picture shows as a small image in the Remember tab and its words (OCR) are
   found by asking about them.
   Result 14 Dec 2026 (Pixel 5, replay debug of main b80f74cf): **PARTIAL**. Link: an adb share of a web page (`am start -a SEND -t text/plain`) → "Shared to Sidekick. Keep it to ask about later?" with Remember this / Not now; Remember this → "Kept. You can ask me about it later." and a "Web page · en.wikipedia.org" attachment: PASS. Picture: sharing a picture from Files by Google (with a date and address in it) listed only the store build "Sidekick" in the share sheet, not the replay build; the store build (old 8 Dec build) took it as a chat attachment with no "Remember this" offer. An adb `SEND image/png` with a file:// uri to the replay build showed no offer either (the real content:// uri from Files could not be sent to the replay build). Not tried from Chrome's own Share menu.
4. **[DEVICE: Android phone]** **A screenshot you choose.** Remember tab, Choose a screenshot, pick one that holds a time
   and place. Expect it listed with its first words, and within a minute or two a suggested
   reminder under it when the model is free (Approve or Dismiss; one with no time opens To-dos).
5. **[DEVICE: Android phone]** **Clipboard only on a tap.** Copy some text in another app. Nothing appears in Sidekick until
   "Paste what I copied" is tapped. With Settings, Connections, Clipboard off it says so instead.
6. **[DEVICE: Android phone]** **Say it.** Remember tab, Say it: the mic opens; say "Remember this: the plumber is Dan,
   07700 900123". Expect it kept (Remember tab) and found by "what is the plumber's number".
   Result 14 Dec 2026 (Pixel 5, replay debug fb8d947f): **FAIL**, fixed in robert-whiteley/sidekick#518. Remember tab → Say it: the mic opened and "Remember this: the plumber is Dan, 07700 900123" (owner voice, sim 0.80) was kept as a saved fact ("Got it, I'll remember that.", Open saved facts), not on the Remember tab. The arguments pass took 21 s. "What is the plumber's number" → `contact_number name=Dan` → Contacts Allow card → "I couldn't find a phone number for Dan in your contacts.": the saved fact was never looked at.
   Result 14 Dec 2026 (Pixel 5, replay debug of main b80f74cf): **FAIL again** on the build with #518 (b80f74cf). "What is the plumber's number?" → `[decide] lookup`, "I do not have the plumber's number in your contacts. I cannot find it in your phone's contacts." The saved line ("the plumber is Dan, …") was made on 9 Dec/14 Dec on an earlier build and was not re-saved here; if it is still stored, the fallback to saved facts is not reached from `lookup`.
7. **[DEVICE: Android phone]** **From the chat.** Send a photo in the chat, then say "remember this". Expect it kept
   with a button that opens the Remember tab.
8. **[DEVICE: Android phone]** **Off the record.** Turn Off the record on: every route above refuses with a line saying so;
   nothing is added to the list.
9. **[DEVICE: Android phone]** **Catch me up.** Settings, Your data, Notifications on (and Notification access allowed). Receive
   a few notifications, dismiss some, then ask "catch me up". Expect a short summary that includes the
   dismissed ones; asked again at once: "Nothing new since ...". "What did I miss since this morning"
   reaches back to the morning. With the source off only the unread ones are summarised.
10. **[DEVICE: Android phone]** **Nothing unasked.** With the above on, nothing is said or shown about notifications until asked.
11. **[DEVICE: Android phone]** **Delete and backup.** Settings, Your data, delete the notifications: "catch me up" finds none.
    A backup restored on another phone holds the kept items (Remember tab) but not where the last
    catch-up ended.
12. **[DEVICE: Android phone]** **Meeting brief.** With a calendar event in the next hours whose title appears in something you
    kept, ask "brief me before my 3 o'clock" (the time of the event). Expect the meeting, when and
    where, and the kept lines that relate. Calendar read off: the usual "reading is off" reply.
