# Retest: online lookup answers hard questions honestly, with sources (feat/web-lookup-quality)

Nothing here was tried on a phone. Android log: `adb logcat -s ReactNativeJS`.

What changed (`src/web/lookup.ts`, `lookup-logic.ts`, `assistant.ts`): when the sorter answers a
question itself, the model may still reply LOOKUP when it is not sure of a fact (one line in that
turn's prompt); with Online on that runs a lookup, with Online off the reply says it can't check
and how to go online. A lookup now reads the two best Wikipedia articles in full and keeps the
passages that match the question; the sources are numbered and the answer cites them as [1], [2];
when the sources show the next step of a question ("the college he went to"), the model may ask
for one more search. A follow-up gets the last lookup's sources again. Measured in the cloud with
`bench/llm/lookup.ts` (docs/BENCH.md, "Online lookup on hard questions").

1. **[DEVICE: Online on, a niche fact]** Type "What year was the municipality of Belmira,
   Antioquia, Colombia, founded?".
   Pass: the status shows "Looking it up online…" then "Reading N sources…"; the answer says 1757
   with a [1] after it, and the source line under it starts "[1] Source: Wikipedia — Belmira".
   The log has `[lookup] words by model in … ms; … sources (Wikipedia…) in … ms; read in … ms`.
2. **[DEVICE: Online on, the model not sure after the sorter answered]** Type "Who received the
   Penny Crane Award for Distinguished Service in 2014?".
   Pass: no answer is shown first; the log has either the sorter's lookup or
   `[lookup] the model was not sure: looking it up`, and the word LOOKUP never appears in the
   chat or is spoken. The answer either names the person
   with a [n] or says the search did not find it (never a made-up name).
3. **[DEVICE: Online on, two steps]** Type "In what year was the Oxford college where Tim
   Berners-Lee studied founded?".
   Pass: either one search answers it, or the status shows "Searching again…" and the log has a
   second `[lookup] words by the answer …` line; the answer says 1341 with its source numbers.
   The word SEARCH never appears in the chat.
4. **[DEVICE: Online off, a niche fact]** Turn Online off. Type the question from step 2.
   Pass: the reply is "That needs the internet, and Online lookup is off. Tap Approve below…"
   with Online lookup's Approve card and the browser link; the log has
   `[lookup] the model was not sure: Online is off`. No made-up name. Tap "Just this once":
   the question is asked again and looked up (step 2's pass).
5. **[DEVICE: Online on or off, something it knows]** Type "Who wrote Romeo and Juliet?" and
   "Write a haiku about autumn leaves".
   Pass: answered at once, no "Looking it up online…", no `[lookup]` log line.
6. **[DEVICE: Online on, a follow-up]** After step 1 type "and how many people live there?".
   Pass: the answer cites a number with its source; if it lists the earlier Belmira page, its
   number is after the new ones.
7. **[DEVICE: timing, Online on]** For steps 1 and 2 note `[ask] … voice after` (spoken) or the
   time to the first words.
   Pass: step 1 is within about 3 s of a lookup before this branch (the two article reads go out
   together, about one network round trip; the prompt grew by about 130 tokens). Step 2 costs one
   extra short answer pass (the LOOKUP reply, a few tokens) before the lookup.
