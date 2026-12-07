# Typical assistant annoyances, and what Sidekick does about each

Research 7 Dec 2026. Web search only; the sources below are summaries seen in search results, not
full reads, and some are opinion or forum posts. Where nothing found backs a point, it says so.

## Sources

- Fast Company, why chatbots are so chatty (verbosity bias in training): https://www.fastcompany.com/91282577/why-ai-chatbots-are-so-unbearably-chatty
- Berkeley CMR, chatbot frustration (repetition, useless apologies, "chatbot loops", repeating back the request): https://cmr.berkeley.edu/2026/04/chatbot-frustration-is-real-hidden-costs-and-best-practices/
- NN/g, less chat, more answer (answers without preamble): https://nngroup.com/articles/less-chat-more-answer
- NN/g, accordion editing and apple picking (text-only back and forth): https://www.nngroup.com/articles/accordion-editing-apple-picking/
- arXiv, who's sorry now: apologies from LLM chatbots (rote apologies are disliked): https://arxiv.org/html/2507.02745v1
- OpenAI community thread, most annoying habit (anecdotal): https://community.openai.com/t/most-annoying-habit-can-i-make-it-stop/1265708.md
- Dataconomy, fixing ChatGPT's annoying habits (hedging, apologies): https://dataconomy.com/2025/04/28/6-techniques-to-fix-chatgpt-annoying-habits

## The list

| Annoyance                                                   | Applies? | Status in Sidekick                                                                                                                                                         | Ledger id                 |
| ----------------------------------------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| Always answering the last message only                      | Yes      | A message sent while answering waits above the box (send-queue.ts) and is answered in order; nothing is dropped. Already there.                                            | qol-annoy-queue           |
| Over-confirming / answering a plain action with a paragraph | Yes      | Settings changed at once now show a small fading line with Undo and no chat answer (tool result `quiet`). Approval cards stay only for what reaches other apps or people.  | qol-annoy-over-confirming |
| Repeating the question back                                 | Yes      | The same quiet result: no echo, no restatement; and the prompt sentence below.                                                                                             | qol-annoy-over-confirming |
| Long preambles, apologies                                   | Yes      | One sentence in the chat prompt: begin with the answer, no greeting or apology. Kept only if the model benches are no worse than main (see the ledger row).                | qol-annoy-prompt          |
| Unnecessary clarifying questions                            | Yes      | Same sentence: ask back only when it cannot answer without it.                                                                                                             | qol-annoy-prompt          |
| Ignoring a follow-up while generating                       | Yes      | The queue above, with Send now, Edit and Remove.                                                                                                                           | qol-annoy-queue           |
| Duplicate answers                                           | Yes      | A double tap on Send sends once (the box is emptied in the same step, AskScreen questionRef). Already there.                                                               | none                      |
| No way to stop or regenerate                                | Yes      | Stop button while answering, Try again with versions. Already there. New: stop and mute the voice (header speaker, tap the answer).                                        | qol-annoy-no-stop         |
| Losing input on error or app kill                           | Yes      | A failed answer keeps the question and a Retry. New: words typed and not sent are written to the phone a moment after the last key, so killing the app does not lose them. | qol-annoy-lost-input      |
| Losing a half-typed message                                 | Yes      | Same as above.                                                                                                                                                             | qol-annoy-lost-input      |

Nothing found in the search covered lost drafts or over-confirmation directly; those rows come from the
app's own review, not from a source.
