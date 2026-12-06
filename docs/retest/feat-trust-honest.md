# Retest on a phone: fewer invented answers (feat/trust-honest)

Nothing here was tried on a real phone. Android and iPhone.

1. **[CLOUD: chat_trust]** **It says when it does not know (Online off).** Ask "What is the phone number of Leeds Central
   Library?". Expect no number made up: it says it does not have it, with the "Search the web in
   your browser" link under the answer, as before.
2. **[EMU]** **Look it up online (Online on).** Turn Online on. Ask something the sorter answers itself but
   the model cannot say (try "How many seats does the Leeds Grand Theatre have?"). Either it looks
   it up at once (pages shown under the answer), or the answer says it does not know and has a
   **Look it up online** button. Tap it: the same question is answered again from the web and the
   answer shows its pages.
3. **[CLOUD: chat_trust]** **Where a memory answer came from.** Tell it "Remember that my locker code is 4417". Later ask
   "What is my locker code?". Expect the answer with a line under it: **From your memory · …**.
   Tap it: the note's own text shows, with "Open saved facts".
4. **[CLOUD: chat_trust]** **No line when memory was not used.** Ask "What is the capital of Australia?". Expect no
   "From your memory" line.
5. **[DEVICE: Listen, a heard line]** **A heard line.** With Listen on, after a conversation, ask what someone said. The line under
   the answer names the heard line; its clip plays as before.
6. **[CLOUD: chat_trust]** **Sums and dates.** "What is 4817 times 3926?", "How many days until 14 March 2027?", "What
   day of the week was 9 August 1974?": each answered by a tool, not written by the model.
7. **[DEVICE: how it feels on the Pixel]** **Speed.** With Online on, note whether answers feel slower than before (one more short check
   runs after an answer that looked nothing up).
