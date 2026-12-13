# Retest: a general-purpose assistant (claude/agent-general-1210)

Everyday errands as tappable links, wider keyless search sources, multi-leg plans carried through, and "can you ...?" answered from what the app can do. The benches ran on the model (docs/BENCH.md, "General assistant, 10 Dec"); nothing here was tried on a phone.

## Errands as links

1. **[DEVICE: any phone, Online on]** Ask "find me an Italian restaurant in Leamington for Saturday", "I need a hotel in Lisbon for tomorrow night", "get me tickets for Coldplay in Birmingham", "compare prices for a Dyson V15", "find a plumber near Rugby", "where can I park near the NEC?", "EV charging near Warwick", "a good lamb tagine recipe", "where can I stream Dune?" and "trains from Coventry to Edinburgh on Sunday". Pass: each answers with a bold title and tappable links (Google Maps, OpenTable, Google Hotels, Booking.com, Ticketmaster, Google Shopping, BBC Good Food, JustWatch, Trainline, Rome2Rio); tapping opens the browser or Maps; nothing is booked and no account is asked for.

## Search sources

2. **[DEVICE: a Pixel on Wi-Fi, Online on]** Ask "research the five largest Christmas markets in the world by attendance". Pass: the report lists five markets with figures and numbered sources, from more than one site (the Limits line counts them); the log shows DuckDuckGo results and Wikidata among the sources. Then ask something nothing online answers ("research the colour of my neighbour's cat"): it says it found nothing, offers "Search Google in your browser" and says it cannot read those results back.

## Multi-leg errands

3. **[DEVICE: any phone, Online on]** Ask "what's the quickest way I can get to the Nuremberg Christmas market from here right now?". Pass: three steps, all shown: a drive or transit link to the nearest airport, a Flights link for today, and a transit link from Nuremberg Airport to the market. Then "post a parcel on High Street, collect Sam from Euston, then get to Heathrow for 8pm": three legs, each a link.

## Can you ...?

4. **[DEVICE: any phone]** Ask "can you set alarms?", "are you able to wake me up in the morning?", "do you speak French?", "can you phone people for me?", "can you draw pictures?". Pass: each is answered as a yes or no from what the app can do (with the download or permission it needs), and no alarm, call or picture task starts. Log: `[decide] help` or `[decide] <tool> args help`.

## Research handoff

5. **[DEVICE: a Pixel on mobile data, Online on]** Ask "research the top five guitars of the last decade". Pass: the chat shows one short line ("Researching ..." with a noun-phrase name), no sentence about mobile data, megabytes or where the report will be; the task chip shows progress; the report ends without a "pages may be wrong" disclaimer line.

## Reverse image search

6. **[DEVICE: a Pixel with the Google app]** Send a photo and ask "can you send it to a reverse image search? Does DuckDuckGo do that?". Pass: a Search with Google Lens card whose text says DuckDuckGo has no reverse image search and that the results are read in Google; nothing leaves the phone until the button is tapped. Also "search the web for this picture".

## Task chips, last answer, failures, search engine

7. **[DEVICE: a Pixel, Online on]** Start a research. Pass: the chat line has no time ("about 50 s"); the Tasks chip or screen shows the estimate in small text.
8. **[DEVICE: a Pixel, Online on]** After the report ask "where did you search, what sources?". Pass: answered at once in the chat, naming the sites and queries of that research; no task is started and the image from earlier is not mentioned.
9. **[DEVICE: a Pixel, Online on]** Ask for something with no online source and say "estimate if you can't find it". Pass: what was tried, a Search Google link, and a labelled estimate.
10. **[DEVICE: any phone]** Settings has no search-engine choice; "Search the web in your browser" opens Google.
11. **[DEVICE: a Pixel, Online on]** Ask for something with no online answer ("sales of a guitar nobody has written about"). Pass: the answer names the searches it made, offers "Search Google in your browser" for the same words, says it cannot read those results back, and gives a labelled estimate of its own.
12. **[DEVICE: a Pixel, Online on]** Ask "top five best-selling guitars of the last decade with sales figures, estimate if not found". Pass: figures from pages read, or an estimate labelled as such; the report cites the sites it read; "what sources?" afterwards names them.
