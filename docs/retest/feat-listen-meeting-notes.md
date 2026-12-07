# Retest: meeting notes when asked (feat/listen-meeting-notes)

Nothing here was tried on a phone. Android log: `adb logcat -s ReactNativeJS`. Listen (and so
these notes) is Android only; on an iPhone the reply says no conversation was heard.

1. **[DEVICE: a conversation with a second person, heard by Listen]** **Notes of a conversation just had.** Listen on, "remember conversations" on. Talk with one
   other person for two minutes: agree something ("let's launch on the twelfth") and say who does
   what ("I'll book the room", "I will send the deck by Friday"). Then ask "Give me the notes
   from that meeting".
   Pass: log `[decide] … recap` and `[meeting] notes written: N action(s), M unnamed voice(s)`
   (or `from the note kept` when the live note was already up to date); the answer is headed
   "Conversation with … and me (HH:MM–HH:MM)", then the summary, Decisions and Action items as
   lists. The same note is in Memory (one note, not two).
2. **[DEVICE: a conversation with a second person, heard by Listen]** **During the conversation.** While the talk still goes on, ask "What are the action items so
   far?".
   Pass: the answer has the items said so far; asking again a minute later after more was said
   includes the new ones; still one note in Memory.
3. **[DEVICE: a conversation with a second person, heard by Listen]** **Reminders from action items.** After step 1 a card reads "Add these N action items to your
   reminders?" with each item. Say "yes" (or tap Add reminders).
   Pass: nothing is in the to-do list before the yes; after it the chat says "Added N reminders
   from the meeting." and they are in Memory › To-dos (or Apple Reminders if chosen), "by
   Friday" as the due day. Saying "no" instead: "Cancelled. Nothing was changed."
4. **[DEVICE: a conversation with a second person, heard by Listen]** **Naming a speaker.** The other person has no page yet, so the notes call them "Person 2" and
   end with "Tell me who Person 2 is…". Say "Person 2 is Sam".
   Pass: log `[decide] … name_voice`; reply "Person 2 is Sam from now on, in the notes too…";
   the note in Memory and the People list now say Sam. In a later conversation with the same
   person, notes say Sam without asking.
5. **[DEVICE: a conversation with a second person, heard by Listen]** **Owner by voice.** In the answer and the note the owner's own lines are "me" and never a
   "Person N".
6. **[DEVICE: a conversation with a second person, heard by Listen]** **Notes off.** Settings › conversation notes off. Have a short conversation, ask for the
   meeting notes.
   Pass: the notes are shown in the chat; no conversation note is added to Memory.
7. **[EMU]** **Nothing heard.** Listen off all day, ask "Give me the notes from that meeting".
   Pass: "I haven't heard a conversation with anyone else lately. Meeting notes come from what
   Listen hears…" with no model wait.
8. **[EMU]** **A plain recap still works.** "Recap what I did yesterday".
   Pass: the usual recap, not meeting notes.
