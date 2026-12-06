# Retest: the model knows what the app showed (fix/chat-notes-in-context)

Nothing here was tried on a real phone. Android and iPhone unless a step says otherwise.

| Do                                                                                            | Pass                                                                      | Where     |
| --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- | --------- |
| Update the app, open the chat, ask "What did that notice say?"                                | Names the version and "see what's new".                                   | **[EMU]** |
| "What's new in this version?" on a version with no changelog entry                            | Gives the newest entry, says it is the latest one.                        | **[EMU]** |
| Get a card (a suggested to-do), tap a button, ask "What did that card say?"                   | Quotes the card and says which button you tapped.                         | **[EMU]** |
| Make an answer fail (stop the model mid-load, or run out of memory), ask "Why did that fail?" | Gives the reason, with no file paths or private text.                     | **[EMU]** |
| Ask something else, then "What was that notice?" the next day                                 | Says it has nothing recent (notes older than 12 hours are not told).      | **[EMU]** |
| Ask a question from Settings › Camera & audio                                                 | The answer can say you are on that screen.                                | **[EMU]** |
| Ask "How big is the model download?" while one downloads                                      | Gives the progress.                                                       | **[EMU]** |
| Turn Off the record on, trigger a notice, ask about it                                        | Not known: nothing from Off the record is kept.                           | **[EMU]** |
| Settings › Delete all data, then ask "What did that card say?"                                | Nothing recent.                                                           | **[EMU]** |
| Restore from a backup                                                                         | The record is kept in the backup list; asking works as before.            | **[EMU]** |
| A normal question ("What time is it in Tokyo?") after a notice                                | Answered normally; the note is told once, not again on the next question. | **[EMU]** |
