# Retest: a message carries what was asked for (branch fix/draft-text)

Nothing here was tried on a phone by the agent that wrote it. It is unit tested (`__tests__/carried-test.ts`)
and benched from the argument step to the draft (`bench/llm/senddraft.ts`). Use your own wordings, in English
and two more languages, with test contacts only. Read the card; don't tap Send.

| Row | Do                                                                                              | Pass                                                                    |
| --- | ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| M1  | **[DEVICE]** Ask to send one saved person's number to another                                   | the card's text is the person's name and number, nothing else           |
| M2  | **[DEVICE]** The same for somebody who is not saved                                             | it says so; no card                                                     |
| M3  | **[DEVICE]** The same for somebody with two numbers, then reply with the end of one             | it asks which; the card then has that number                            |
| M4  | **[DEVICE]** Take a photo, ask about it, then ask to text it to a person                        | the card shows the photo; the text is empty                             |
| M5  | **[DEVICE]** Send a photo with a request that also says what to write                           | the card shows the photo and only the words to be read                  |
| M6  | **[DEVICE]** Ask to send your shopping list, a note and your address (saved as a fact)          | the thing itself is the text; one that is not kept: it says so, no card |
| M7  | **[DEVICE]** Ask a question, then ask to send that to a person                                  | the answer is the text                                                  |
| M8  | **[DEVICE]** Dictate words that mention a number, a photo or a list                             | the words as said; no number or photo added                             |
| M9  | **[DEVICE]** While a card waits, refuse it in several wordings                                  | nothing is sent and no new card appears                                 |
| M10 | **[DEVICE]** Two contacts saved in Japanese only: message one of them                           | that one, not "which" and not the other                                 |
| M11 | **[DEVICE]** Ask to send your own number: first with it saved as a fact, then with it not saved | the card has your number only; not saved: it says so, no card           |
| M12 | **[DEVICE]** Dictate a short sentence that says your address or number has changed              | the sentence as said; the saved address or number is not in it          |
