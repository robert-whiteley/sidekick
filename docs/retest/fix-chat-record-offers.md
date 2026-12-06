# Retest: the model knows the buttons under an answer (fix/chat-record-offers)

Nothing here was tried on a real phone.

| Do                                                                                              | Pass                                                                 |
| ----------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Lookup on; ask something the model cannot answer; then "What is that button under your answer?" | Names "Look it up online" and says one tap asks again with a search. |
| Lookup off, same question; ask about the link under the answer                                  | Names "Search the web in your browser".                              |
| Ask something answered from a memory note; ask "Where did that come from?"                      | Says it came from the note, the "From your memory" line.             |
| Select text in another app, ask Sidekick; ask "What can I do with that?"                        | Replace in the app, Copy, Share.                                     |
| The same with Off the record on                                                                 | Nothing known about the buttons.                                     |
