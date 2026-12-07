# One continuous chat, resumed after a gap

Owner request (7 Dec 2026): Sidekick is one continuous chat with whole-life memory. Opening it after
a while should not drag yesterday's conversation back onto the screen, yet nothing should be lost: it
stays in the model's context and in memory, can be reached by scrolling or a button, and a question
like "what did you tell me about cooking chicken" should answer with the original message quoted and
tappable, taking you to that point in the chat. As useful and as intuitive as the current AI apps.
Written from how these products work as of late 2026; no trial of each was possible from this
session, so the notes say what each is known for, not measurements.

## How others handle a long history and a return after a gap

| Product                         | History model                                                                                                       | Resuming                                                                                                           | Finding the past                                                                                                                           |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| ChatGPT                         | Many separate chats in a sidebar, plus a "memory" (saved facts and, now, a reference to past chats) the model reads | A new chat is a blank page with the box ready; old chats are opened from the list                                  | Chat search over titles and text; opening a hit lands in that chat, at the message. Memory facts are shown and editable                    |
| Gemini                          | Separate chats plus "personal context" drawn from past chats                                                        | Blank new chat by default                                                                                          | Search over past chats; the model may say it is drawing on an earlier chat                                                                 |
| Claude                          | Separate chats and projects; a tool lets the model search past chats and cite them                                  | New chat is blank                                                                                                  | Search; the model's past-chat search returns the chat, so a link to it is the reference                                                    |
| Pi (Inflection)                 | One continuous conversation per person, like Sidekick                                                               | Opens on the thread with a greeting-style prompt; the thread keeps going                                           | Little visible search; the product leans on the model remembering                                                                          |
| Replika                         | One endless thread with a companion                                                                                 | Opens on the latest messages; the companion greets after absence                                                   | Scroll back; little search; memory is a separate list of facts                                                                             |
| Messenger / WhatsApp / iMessage | One thread per person, forever                                                                                      | Opens at the newest message; unread marker and day separators ("Today", "Yesterday", dates) give the sense of time | Search in the thread and tap a result to jump to that message, which is briefly highlighted; a quoted reply tap also jumps to the original |
| Rewind / Limitless              | A timeline of everything the user saw and heard, not a chat                                                         | Opens on today                                                                                                     | Ask or search; each answer cites the moments it came from and opens them in the timeline                                                   |
| Apple Notes / Notes-style apps  | One long list or note                                                                                               | Opens where it was left                                                                                            | Search with highlights in the note                                                                                                         |

What carries across the field:

1. Nobody shows last week's conversation when the user opens the app to ask something new. The chat
   apps get that by having separate chats; the single-thread apps (Pi, Replika, Messenger) open on
   the newest messages and rely on day separators and scroll. The clean start is the better
   experience for an assistant, because the box and the greeting are what the person came for.
2. Where the past lives, it is reached three ways: scroll, search, and a reference from an answer.
   "Search then tap to jump and highlight" is the one interaction every messenger agrees on, and a
   quoted reply that jumps to the original is the same idea.
3. The AI products that cite the past (Claude's past-chat search, ChatGPT's memory, Rewind) show
   where an answer came from and let the user open it. This builds trust and is the "dynamic" way
   the owner asked for.
4. Day separators are the cheapest cue that this is a long-running thread (every messenger has them).

## What Sidekick already has

- The model's context survives: the running summary and the last turns are saved
  (`src/memory/chat-state.ts`) and old turns are compacted after idle time (`conversation.ts`).
  Everything said is also saved as a moment in memory (`rememberExchange`).
- The screen draws the last 30 saved exchanges and loads 30 more on scroll to the top
  (`chat-history.ts`); New chat hides older history from the screen.
- Answers from memory already name their source in a quiet line (`answer-source.ts`, `SourceLine.tsx`).
- But memory search left out Sidekick's own earlier answers (`store.ts`: they are "not evidence"),
  so "what did you tell me last month" could not be answered from them or cited.

## Decision

Copy the messengers for the screen and the AI products for recall, and do not copy separate chats
(the app is one chat by design).

1. **A clean view after a gap.** When the last exchange is four hours old, or from another day and an
   hour old, the chat opens on the greeting and the box. The measure is the time of the newest turn in
   the saved chat state, which is one key read, so no history query runs before the first frame and
   the opening is faster than before, not slower. The earlier conversation is untouched: it is in the
   model's chat, the summary and memory. The same happens when the app comes back to the front after
   such a gap (nothing is cleared while an answer is being written).
   Thresholds are constants in `fresh-view.ts`. Four hours separates "I put the phone down for a
   moment" from "this is a new session" in everyday use; the shorter new-day gap stops a chat that
   runs past midnight from clearing. Both are easy to tune from phone feedback.
2. **Reaching the past, three ways.** "Earlier conversation" at the top (or scrolling up) shows the
   last exchanges with day headings, keeping the reading position; "Search chat" opens a search over
   all saved exchanges where a result opens that place; and an answer drawn from an earlier exchange
   quotes it.
3. **Recall with a jump.** The model decides through the existing `memory_search` route (no new tool,
   no prompt or catalog change, no keyword rules). On that route memory search may now return up to
   two earlier exchanges of the chat (after the other notes), and the existing "which note did the
   answer come from" check picks one. The source line then quotes the old answer with its day in the
   same small grey as the other source lines (no chip); tapping it scrolls to that message in the
   whole history, loading pages as needed, and marks it for two seconds. The ids come from the saved
   moments, so the jump needs no search of its own.
4. **Search.** A typed search is a plain-words search box over the saved exchanges, like every
   messenger's. It is a user interface search, not a routing of the user's request, so no rule of the
   "the model decides" kind is involved.

Not done, and why:

- Separate chats or titles: against the one-chat rule.
- Deleting the past from the screen for good: New chat already does that, on purpose.
- A semantic search box: the model route already does recall by meaning; the box is exact words.
- Full-text highlights inside the message: the whole message is marked, as in messengers.

Risks: earlier answers can repeat an old mistake or "I don't know". The cap is two, they come after
the other notes, and they are labelled as what Sidekick said then. The phone retest checks it reads
well (`docs/retest/claude-fresh-view-recall.md`).
