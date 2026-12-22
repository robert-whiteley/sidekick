# Retest: latest results and recent events (feat/current-events)

What changed (`src/web/current-logic.ts`, ARCHITECTURE.md "Latest results and recent events"): a
news lookup with a topic also reads this year's Wikipedia page on it (the season's, election's or
event's page), chosen by its title: the title must be made of the search words, so a club's
season or another country's league is not taken for the league asked about. It quotes the section
the question names ("standings") and the one edited most lately, read as the page shows them
(tables filled in by templates included, as rows), with the date of their last edit, credited to
Wikipedia. The page is shown beside the three other sources and leaves the headlines their room.
Every answer from dated sources is asked to say how recent its information is; when nothing found
is from the last 7 days, the search window opens by itself after the answer
(docs/decisions/0018). A question in another language reads that language's Wikipedia page.
JavaScript only: an over-the-air update delivers it. Nothing here was tried on a phone; unit tests
and the lookup bench's `current` set cover it.

## Results and events (Online on)

1. **[DEVICE: a Pixel on Wi-Fi, Online on]** Ask "which team is top of the NBA standings right
   now?". Pass: the answer names the leaders of the conferences or divisions with their records
   and says when the information is from (a date, or "as of ..."); under it, the first source is
   the season's Wikipedia page ("2026–27 NBA season") with a date of the last few days and
   "CC BY-SA 4.0", and up to three more sources follow. No search window opens.
2. **[DEVICE: a Pixel, Online on]** Ask "who is leading the Premier League?". Pass: the leader
   with points, dated; the first source is "2026–27 Premier League", not another country's
   league, a club's season or the darts league of the same name.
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
   gewonnen?". Pass: answered in German with a date; the de.wikipedia.org season page
   ("Formel-1-Weltmeisterschaft 2026") is the first source.
7. **[DEVICE: a Pixel, Online on]** "¿Quién ganó las últimas elecciones en Chile?". Pass:
   answered in Spanish, with the date of the information.

## Not changed

8. **[DEVICE: a Pixel, Online on]** A plain fact ("when was the Eiffel Tower built?"). Pass: no
   date line forced, no search window, same as before.
9. **[DEVICE: a Pixel, Online off]** Ask item 1. Pass: the usual "That needs the internet, and
   Online lookup is off" card; nothing is requested.
10. **[DEVICE: a Pixel, Online on]** Ask a news question with no page of its own ("any news about
    the Mars rovers?", "what is the price of Bitcoin now?"). Pass: three news or web sources as
    before; no Wikipedia page with a year in its title is put first.
11. **[DEVICE: a Pixel, Online on]** Ask item 1, then within the same minute "and who leads the
    Premier League?". Pass: the second answer still has Wikipedia sources (the first question's
    requests leave room in the minute for the next).
12. **[DEVICE: a Pixel, Online on]** In English, "who won the last Formula 1 race?". Known gap:
    English Wikipedia's page is titled "Formula One World Championship", so the season page may not
    be found; pass if the answer comes from dated news instead and says its date, or says the
    search did not find it. Note which.
13. **[DEVICE: a Pixel, Online on]** Ask about one named book, person or band and a thing that
    happened to it this year, where a year's list page exists but would not name it (for example
    whether a named older novel is out of copyright). Pass: the answer does not say "no" on the
    strength of a list that leaves it out; it says the sources do not say, or answers from a page
    that names it.
14. **[DEVICE: a Pixel, Online on]** "Who won this year's Tour de France?". Pass: the winner, with
    Wikipedia among the sources and the date of the source said.
