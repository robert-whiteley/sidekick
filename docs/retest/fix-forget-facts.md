# Retest: forgetting one saved fact (22 Dec 2026, branch fix/forget-facts)

Nothing here was tried on a phone by the agent that wrote it. The path is unit tested
(`__tests__/forget-fact-test.ts`, `__tests__/forget-test.ts`) and benched on the runner from the
sorter to the tap on the card (docs/BENCH.md, "Forgetting one saved fact"). Phone rows it answers:
round8 R5 and "Also seen" in docs/LOCAL-RUN-1222.md ("Forget my locker code", "Forget where I
parked"). Every row is made up; use your own facts and your own words, not the bench's.

Before the rows: save five or six facts with "remember that …" (a code, where something is, a
size, a person's detail, and two that share a subject, such as two door codes). Check them in
Memory.

1. **[DEVICE]** In a fresh chat, ask it to forget one of the facts, in your own words. Pass: a
   card that quotes exactly that fact and no other; nothing is gone from Memory before the tap;
   after the tap that fact is gone, the others are there, and the chat says one saved fact was
   forgotten. Never an answer that says it has forgotten with the fact still in Memory.
2. **[DEVICE]** Ask what one fact is ("what is my …?"), then ask it to forget that fact. Pass:
   as row 1. Repeat after two or three other requests, so the recent list is in play. Pass: as
   row 1 (never the calendar's delete card, never an answer from memory).
3. **[DEVICE]** Repeat row 1 in German, Spanish, French, Italian, Dutch, Japanese, Polish and
   Portuguese, with a fact saved in that language. Pass: as row 1.
4. **[DEVICE]** Ask it to forget the subject two facts share (the door code, with two door
   codes saved). Pass: either the one your words name, or a card for each with "Nothing is
   forgotten yet"; never one card for both, never one removed unasked. Tap one: only that one
   goes.
5. **[DEVICE]** Ask it to forget something you never saved. Pass: it says nothing saved matches
   and nothing was forgotten; no card; Memory unchanged.
6. **[DEVICE]** After a question about a saved fact, say "forget it" or "never mind" in your own
   words. Pass: no card, nothing deleted, no "forgotten".
7. **[DEVICE]** Say you keep forgetting something a saved fact is about and ask for advice; ask
   what a saved fact says; give a new value for one. Pass: advice, the answer, the new value
   saved; no forget card in any.
8. **[DEVICE]** With a saved fact about a person or a place, ask to cancel a calendar event, a
   reminder and an alarm that share its subject (a dinner for that person's birthday). Pass:
   the calendar's, reminder's or alarm's own card, never the fact's forget card.
9. **[DEVICE]** Ask it to forget everything it knows about you. Pass: the same confirmation as
   before this change; no single fact's card.
10. **[DEVICE]** Time row 1 against a plain question about the same fact. Pass: the forget card
    is up no later than the answer would be (it takes the sorter and one short yes-or-no; the
    argument pass is skipped).
11. **[DEVICE]** With fifty or more saved facts, ask an ordinary question that shares a word
    with one of them. Pass: answered as before; the log shows one `asked` pass with `fact kept`
    and no card.
12. **[DEVICE]** Give a new value for a saved fact ("the … is now …"). Pass: the new value is
    saved. A forget card for the old value is a miss the runner has in one of four such
    requests: note the words.
13. **[DEVICE]** Right after installing this build, wait a minute, then ask it to forget a
    fact. Pass: the log's `asked` pass for it shows no long `prepare` (its prompt was read
    ahead).
