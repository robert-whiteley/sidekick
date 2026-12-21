# Retest: internet answers with no needless taps (feat/auto-search)

What changed (docs/decisions/0018): with Online on, the in-app search window opens by itself when
the open sources (Wikipedia, Wikidata, DuckDuckGo Instant Answers, Open Food Facts, openFDA)
couldn't answer, or when research found nothing; a result the person opens is read and answered
with no button; a question in another language also searches that language's Wikipedia; Wikidata's
figures join the quick lookup; openFDA is asked only for a phone in the US (or of unknown
country). JavaScript only: an over-the-air update can deliver it to a build that has the in-app
browser (1.1.1, build 37 or later). Nothing here was tried on a phone; unit tests and the benches
cover the logic and the model's check.

## The window opens by itself (Online on)

1. **[DEVICE: a Pixel on Wi-Fi, Online on]** Ask "what time does the Tate Modern close on Sunday?".
   Pass: the answer from the sources shows first; if it doesn't give the time, the search window
   slides up by itself within a second or two on Google's results for the question's words, with
   no tap. The hint says "Tap a result and I will read it for you." The "Search the web" link stays
   under the answer. If the answer does give the time, no window opens.
2. **[DEVICE: a Pixel, Online on]** Ask a plain fact the model knows ("what is the capital of
   Australia?"). Pass: answered, no window. Ask five more everyday facts it knows. Pass: no window
   for any of them (a needless window is the failure to watch for; note each one).
3. **[DEVICE: a Pixel, Online on]** Ask something the model can't know and the sorter may not look
   up ("how much is a return ticket from Leeds to York?"). Pass: the window opens by itself; no
   "Look it up online" button is needed.
4. **[DEVICE: a Pixel, Online on]** "Research the best-rated vegan restaurants in Hebden Bridge"
   (or anything research is likely to find nothing for). Pass: when the report says nothing usable
   was found, the window opens by itself on the search.
5. **[DEVICE: a Pixel, Online on]** Ask a question in several parts where two parts need the web.
   Pass: the window opens at most once.

## The window does not open by itself

6. **[DEVICE: a Pixel, Online off]** Ask row 1's question. Pass: no window; the "Search the web"
   link only (Online off sends nothing by itself).
7. **[DEVICE: a Pixel, Online on, answers spoken]** Ask row 1's question by voice and lock the
   phone straight away. Pass: no window appears later over the lock screen or on unlock; the link
   is under the answer.
8. **[DEVICE: a Pixel, Online on]** A routine that asks a web question (e.g. "every morning, the
   price of bitcoin"). Pass: the routine's answer shows; no window opens.
9. **[DEVICE: a Pixel, Online on]** Ask about a photo ("what is this?") and about the screen. Pass:
   no window opens by itself (Google Lens keeps its own card).
10. **[DEVICE: a Pixel, Online on]** Press Stop while row 1's question is answering. Pass: no window.

## Reading the result, with no button

11. **[DEVICE: a Pixel]** From row 1's window, tap a result. Pass: while it loads the strip says
    "Reading this page for your question…" with a spinner and **no** "Ask Sidekick about this
    page" button; the window closes by itself and the chat answers the first question from that
    page, with its link.
12. **[DEVICE: a Pixel]** Tap a result that is a PDF or a near-empty page. Pass: the button comes
    back with "There is nothing to read on this page. Open another page." (or "I could not read
    this page…"), and opening another result reads that one by itself.
13. **[DEVICE: a Pixel]** In the window, Google shows a consent or "unusual traffic" page. Pass:
    the person handles it; nothing is read from it; a result opened afterwards is read by itself.
14. **[DEVICE: a Pixel]** After a read failed (row 12), follow a link inside that page to another
    page. Pass: the button shows for it, and the page is read only when the button is tapped.

## Sources

15. **[DEVICE: a Pixel, Online on, phone in the UK]** "What is the maximum daily dose of
    ibuprofen?" Pass: the sources chip shows Wikipedia (and others), **no openFDA**. With the phone's
    region in the US (a US SIM or location): openFDA's label is the first source.
16. **[DEVICE: a Pixel, Online on, phone in the UK]** "How many calories in Nutella?" Pass: Open Food
    Facts is the first source; no openFDA request (logcat shows no `api.fda.gov`).
17. **[DEVICE: a Pixel, Online on]** "Wann wurde der Kölner Dom fertiggestellt?" Pass: the sources
    include a `de.wikipedia.org` page; the answer is in German.
18. **[DEVICE: a Pixel, Online on]** "What is the population of Lisbon?" Pass: when DuckDuckGo
    names the city, a "Wikidata" source with the population (and its year) is in the chip; the
    answer comes as fast as before (within about half a second of build 37's time).

## Battery and data

19. **[DEVICE: a Pixel, Online on]** Leave the app idle for 30 minutes after rows 1 to 18. Pass: no
    network requests from Sidekick in that time (Android data usage, or logcat `[web]`/`[lookup]`
    lines stop with the last question).

## Benches (model-benches.yml, 21 Dec 2026)

- lookup, Online on (run 50794097150): 41 correct / 10 wrong / 47 not sure of 98, looked up 77/97
  (main: 41 / 11 / 46). Online off 11 / 13 / 74.
- webno (same run): check alone cases 18/20, held 12/14, held2 13/16, **looked 16/16** (the new set:
  answers written from sources); through the sorter 12/13, 10/12, 12/14, 16/16. Main the same hour
  (run 50794160092): 18/20, 13/14, 14/16; 12/13, 9/11, 12/14. The check's prompt is unchanged, so
  the one-case moves are the model's sampling (BENCH.md has recorded 12/14 and 13/16 for it before).
- decide: not run; no routing prompt or tool changed.
