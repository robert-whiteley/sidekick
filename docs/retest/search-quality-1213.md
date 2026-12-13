# Retest: search quality (claude/search-quality-1213)

DuckDuckGo features, deep research on the real model, trip and links plans, capability routing and where-is-this. The benches ran on the model (docs/BENCH.md, "Search quality, 13 Dec"); nothing here was tried on a phone.

## DuckDuckGo results on a phone

1. **[DEVICE: a Pixel on Wi-Fi, Online on]** Ask "what is the latest on the James Webb telescope" and then "research the five largest Christmas markets by attendance". Pass: the sources list shows more than one site besides Wikipedia, and a second search a few seconds later still returns results. If DuckDuckGo shows its "pick the ducks" check, the answer still comes from the other sources and no further DuckDuckGo page request is made for 10 minutes.

## Deep research

2. **[DEVICE: a Pixel on Wi-Fi, Online on]** Ask "find the top five best-selling guitars of the last decade with sales figures, and estimate the figures if you cannot find them". Pass: a list of guitars with figures from pages (with source numbers), any estimated figure in its own "Estimated, not found in any source I read" part, and a Limits line that says what was searched and links to Google if fewer than five were found.

## Trip and links

3. **[DEVICE: any phone]** Ask "what's the quickest way I can get to the Nuremberg Christmas market from here right now?". Pass: three legs, each a line of links (to the airport, the flight, from the airport to the market).

## Routing

4. **[DEVICE: any phone]** Ask "could you possibly look things up in a calendar for me?" and "which pages did that answer come from?". Pass: the first is answered as what the app can do (the help text), the second lists the sources.

## Where is this

5. **[DEVICE: a Pixel]** Photograph a street sign and ask "where was this taken?". Pass: the clues are named and Search with Google Lens is offered.
