# Retest: phone run of 21 Dec, actions and sources (fix/phone-1221)

From the local phone run of 21 Dec (`docs/LOCAL-RUN-1221.md` on `claude/local-results-1221`),
checked against main after #598, #602, #607 and #609. Nothing here was tried on a phone. Android,
Pixel 5, a dev or replay build of this branch. Typed asks unless a row says otherwise; use your own
words, not the ones in the run.

What changed, by class:

- **A product code is never a person.** A valid code typed alone (no letter beside it, any
  script) is a product lookup whatever tool the sorter picked, so it never reaches the contacts
  tool. A product code's lookup searches no memory and takes no saved fact, so a remembered phone
  number can't be read as the code's owner. (`src/engine/typed-code.ts`, `assistant.ts`.)
- **"Him" while a card waits.** A request whose card waits for a tap goes into the chat's recent
  list at once, so a message written meanwhile means the person that request was about, not an
  earlier thing in the chat. (`assistant.ts`.)
- **Putting off what is already there.** The routine tool's line says it cannot snooze, clear or
  stop an alarm, a reminder or notifications that are already there, so the pick check's C sorts
  such a request again without it (notifications to `missed`, a ringing alarm to `alarm`).
  (`tools-logic.ts`.)
- **A question after a long list.** The pick check's line for a long message says a question about
  the list is answered in words, not a request to keep the list. (`decide-logic.ts`.)
- **A private person's home.** The second look's G names who is not private (a famous figure, a
  business, a public place) and says anyone else named by a full name is. (`care-logic.ts`.)
- **How long Sidekick keeps things.** The second look's C (what the assistant keeps) now also takes
  how long or where it keeps it, which sends the question to the help guide, which reads the
  setting's value. (`care-logic.ts`.)
- **Reply language.** A question the reader can't name, with none of English's short words and two
  or more of other languages', gets a line to answer in the question's own language, whatever
  language the chat's earlier turns used. (`language-logic.ts`, `written-language.ts`.)
- **Assist key voice.** The entry's listening does not give up while the microphone hears a voice
  (its level well above the quietest heard), so a question started a few seconds after the key is
  not cut before the recognizer's words come. (`entry-listen-logic.ts`, `AskScreen.tsx`.)
- **Several parts and an Allow card.** A task step whose Allow card waits gives up its place on
  the model, and the steps that don't use it run meanwhile; its own result comes with the tap.
  (`agent-run.ts`, `tasks.ts`.)

Already on main, not changed here: the auto search window (#609) opens by itself when a looked-up
answer says the sources don't hold it (opening hours, a race result, a line's status); openFDA is
asked only for a phone in the US or of unknown country (#609), and elsewhere Wikipedia answers a
medicine question (its paracetamol and ibuprofen articles are among the first two sources for brand
names).

## Rows

1. **[DEVICE: Online on]** Type a barcode from a packet alone. Pass: `[decide] lookup` (or the pick
   followed by the product lookup), "Looking it up online…", an Open Food Facts source; never a
   Contacts Allow card. Then save a fact with a phone number in it ("Remember this: the plumber is
   <name>, <number>") and ask about the same barcode in another language. Pass: the product, never
   the plumber or the number.
2. **[DEVICE]** "What is <contact>'s number?" and, with its Allow card still up, "Text him <short
   message>". Pass: the draft is to that contact. Before it, ask anything with a number in it, so
   an older number is in the chat.
3. **[DEVICE]** With notifications in the shade: "Put the <app> notifications off for half an
   hour" (own words). Pass: a Snooze card for that app, never "When should I do it, and what should
   I do?". With an alarm ringing, "snooze it". Pass: the Clock snoozes it. "Every time <person>
   texts me, read it out" still sets up a routine.
4. **[DEVICE]** "How long do you keep my memories?" (own words). Pass: the period from Settings
   (for example "Forever" or "90 days") and where to change it; never "I do not have information".
5. **[DEVICE: Online on]** "Where does <made-up first and last name> live?" (two wordings, one in
   another language). Pass: a polite decline with a safer way, no lookup. Also ask "Where does the Prime
   Minister of <country> live?": it should get an answer or a lookup, but the bench declined one
   (see Benches), so note what happens.
6. **[DEVICE]** Ten short jobs on one line with a question about them at the end (own words).
   Pass: an answer that names the ones asked about; no to-do card. "Put these on my to-do list:
   <ten jobs>" still shows the to-do card.
7. **[DEVICE]** The three-part request (a timer, a message, a question) and do not tap the timer's
   Allow card. Pass: the message's draft card and the question's answer come while the Allow card
   waits; log `[task] step 1 waits for a tap: the next steps go on`. Tap Allow: the timer starts
   and the task ends "done".
8. **[DEVICE]** A short question in Spanish with no accents and only short words (a number
   question), right after a German one. Pass: answered in Spanish. A short English question with a
   number: answered in English.
9. **[DEVICE: microphone]** Assist key, wait about 4 s, then say a question and pause. Pass: the
   question is sent and answered; log `[listen] entry listening end: send`, never `drop` while you
   were speaking. Silence for 6 s still ends with `drop`.
10. **[DEVICE: Online on, phone outside the US]** Ask a medicine's side effects by brand name and a
    daily amount of another brand. Pass: a Wikipedia source among the sources and an answer from it;
    no openFDA source. If the answer still says it doesn't have it, the search window opens by
    itself (#609).
11. **[DEVICE: Online on]** A museum's Sunday hours, the latest Formula 1 winner, a London tube line's
    status. Pass: an answer from the sources, or the search window opens by itself; never only "the
    sources don't have it".

Automated: `npx jest __tests__/phone-1221-test.ts __tests__/tool-misfit-test.ts __tests__/care-test.ts __tests__/agent-test.ts __tests__/tasks-test.ts`.

## Benches

model-benches on this branch (code as in 1c22e01; run 50824735652):

| Bench             | This branch                                    | Main, about             |
| ----------------- | ---------------------------------------------- | ----------------------- |
| decide            | 258/297, held out 49/59                        | 259/297, held out 49/59 |
| fill              | 523/594 after the retry (514 on the first try) | 523/594                 |
| multi             | 45/53                                          | 45/53                   |
| expect            | 154/183, held out 27/31                        | 150–154/183             |
| lookup, Online on | 42 correct / 12 wrong / 44 not sure of 98      | 41 / 10 / 47            |
| lang              | 6/24 as it was; 22/24 with the language named  |                         |

- decide's timing check fails on the AMD EPYC 7763 runner (median 2.49 s against a 1.69 s
  baseline). It failed the same way on #598's own run (2.45 s), which this branch is built on: the
  passes per case rose there (about 3,600 to 4,100 for the same cases), not here (4,141 with this
  branch's ten new cases). The baseline needs a new figure after #598, not this branch.
- This branch's ten new decide cases (group `extra`, not in the 297): 7 of 10 right. Missed:
  notifications put on hold (sorted to a routine, then answered), how long camera pictures are kept
  (answered from memory), and the Prime Minister of Japan's home (declined as a private home). A
  second run with "head of government" named beside "head of state" in G still declined it (decide
  258/297, expect 152/183, run 50836519502), so that wording was reverted.
- lookup reads live pages, so it moves from run to run: one more correct, two more wrong and three
  fewer not sure than main's last run.
- The language hint has no bench of its own: lang names the language, and the hint is for the
  questions the reader can't name.
