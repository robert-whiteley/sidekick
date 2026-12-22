# Retest: voice edits of a waiting draft (feat/voice-draft-edits)

The changes are unit tested (`__tests__/readback-logic-test.ts`, `__tests__/readback-flow-test.ts`); the draft tool's routing and its arguments were benched (`new-draft-*` in the decide bench with a draft waiting, `new*:draft` in the fill bench, scored apart). Nothing here was tried on a phone. Never send to a real person: use test contacts ("Test Person A", "Test Person B") with numbers and addresses that are yours, set Sending to "Ask me first", and Cancel each card at the end.

## Android and iPhone

1. **[DEVICE: test contacts A and B]** Say "Text Test Person A that the test is moved". On the read-back, say "no, send it to Test Person B". Pass: the card now says Test Person B with B's number, it is read back again, and nothing is sent.
2. **[DEVICE]** Type "Email Test Person A the notes", then type "change the subject to test invoice". Pass: the card's subject is "Test invoice", the body is unchanged, the reply says "Changed. Email to Test Person A, subject Test invoice: …", and the countdown (if any) stopped.
3. **[DEVICE]** Say "Add a test review on Friday at 3", then "make it half past four". Pass: the card says Friday at 4:30 PM, still Friday, same length.
4. **[DEVICE]** With that event card waiting, say "move it to Saturday". Pass: Saturday at 4:30 PM.
5. **[DEVICE]** Say "put it in room 2". Pass: the card's place is Room 2.
6. **[DEVICE]** Say "Text Test Person A that I'm on my way", then "send it at 6pm instead". Pass: the card shows it scheduled for 6 PM today (tomorrow if past 6); after tapping Send it waits in the outbox until then (Cancel it before).
7. **[DEVICE]** With a text card waiting, say "change the subject to hello". Pass: "Only an email has a subject." and nothing changes.
8. **[DEVICE]** In French, with an email card: "change l'objet en réunion de lundi". Pass: the subject changes.
9. **[DEVICE]** With a text with a photo attached, say "send it tomorrow". Pass: "A message with files can only be sent now."
10. **[DEVICE]** After a card is sent or cancelled, say "change it to 5pm". Pass: no draft is changed (the draft tool is not offered without a waiting draft; the request is handled as any other).

11. **[DEVICE: test contact A, Sending "Ask me first"]** With a text card to Test Person A waiting (after its read-back window), say "send that one to Test Person A". Pass: no "Changed" read-back; it takes the usual send path for that setting. Then say "send it to Test Person B" with the card to A: Pass: the card changes to B and is read back, nothing is sent.

Known from the bench: with a draft waiting (after its read-back window), the sorter took 4 of 7 spoken edits to the draft tool; the rest went to message, event or move_event. Note which tool a missed one went to.

## Cannot do

- A reply to a notification keeps its person (it goes back where the message came from).
- Time words are read by the app's time reader, which reads English day and time words; in other languages the model's words are passed through, so a day or time the reader cannot read is asked again ("Say a day and time").
