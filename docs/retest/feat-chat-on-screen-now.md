# Retest: the model can say what is on the screen (feat/chat-on-screen-now)

Nothing here was tried on a real phone. Android and iPhone unless a step says otherwise.

| Do                                                                              | Pass                                          |
| ------------------------------------------------------------------------------- | --------------------------------------------- |
| Turn Off the record on, ask "What does the banner at the top say?"              | Quotes the banner and says tapping it leaves. |
| Start a long answer, ask from the docked bar "What is on my screen?"            | Mentions the status line or step shown.       |
| Open Settings › Assistant, ask the docked bar "What is Speak answers set to?"   | Gives the value shown on the page.            |
| Open a picker (Voice), ask "What are my choices?"                               | Lists the choices and the selected one.       |
| Trigger a dialog (delete a note), ask "What does this dialog say?" from the bar | Quotes it and its buttons.                    |
| First run: make the download fail, ask what the error says                      | Quotes the error.                             |
| With nothing special open, "What is on my screen?"                              | Says it is the chat, nothing else showing.    |
| A card waiting in the chat, ask "What is on my screen?"                         | Mentions the card and its buttons.            |
