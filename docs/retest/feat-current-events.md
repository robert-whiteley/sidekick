# Retest: latest results and recent events (feat/current-events)

What changed (`src/web/current-logic.ts`, ARCHITECTURE.md "Latest results and recent events"): a
news lookup with a topic also reads the Wikipedia page found that was changed in the last two
weeks (the season's, election's or event's page), quoting the sections edited most lately (tables
as rows) with the date of their last edit, credited to Wikipedia. Every answer from dated sources
is asked to say how recent its information is; when nothing found is from the last 7 days, the
search window opens by itself after the answer (docs/decisions/0018). A question in another
language reads that language's Wikipedia page. JavaScript only: an over-the-air update delivers it.
Nothing here was tried on a phone; unit tests and the lookup bench's `current` set cover it.

## Results and events (Online on)

1. **[DEVICE: a Pixel on Wi-Fi, Online on]** Ask "who won the last Formula One race?". Pass: the
   answer names the winner and says when the information is from (a date, or "as of ..."); under
   it, the first source is the season's Wikipedia page with a date of the last few days and
   "CC BY-SA 4.0". No search window opens.
2. **[DEVICE: a Pixel, Online on]** Ask for the latest result of a league in season (for example
   "how did Arsenal do in their last game?"). Pass: a result with its date; sources show dates.
3. **[DEVICE: a Pixel, Online on]** Ask about a recent election ("what was the result of the
   latest election in Japan?"). Pass: the result, with the date of the source; the Wikipedia
   election page is among the sources.
4. **[DEVICE: a Pixel, Online on]** "Any news about the Mars rovers?". Pass: news from the last
   days (not only a description of a rover), each source dated.
5. **[DEVICE: a Pixel, Online on]** Ask about something whose news is old ("latest news about the
   Concorde"). Pass: the answer says its newest source is from a date some time ago and may be
   out of date, and the search window then opens by itself on the question's words.

## Other languages

6. **[DEVICE: a Pixel, Online on, app language German]** "Wer hat das letzte Formel-1-Rennen
   gewonnen?". Pass: answered in German with a date; a de.wikipedia.org page is among the sources
   when it was changed lately.
7. **[DEVICE: a Pixel, Online on]** "¿Quién ganó las últimas elecciones en Chile?". Pass:
   answered in Spanish, with the date of the information.

## Not changed

8. **[DEVICE: a Pixel, Online on]** A plain fact ("when was the Eiffel Tower built?"). Pass: no
   date line forced, no search window, same as before.
9. **[DEVICE: a Pixel, Online off]** Ask item 1. Pass: the usual "That needs the internet, and
   Online lookup is off" card; nothing is requested.
