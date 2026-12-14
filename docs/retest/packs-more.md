# Phone retest: more offline packs, places near me, translation speed

Branch `claude/packs-more-1214`. Settings, Assistant, Offline knowledge now groups its downloads
under Reference (Wikipedia, Travel guides, Dictionary), Wikipedia in other languages (the app's
eight: German, Spanish, French, Italian, Japanese, Dutch, Polish, Portuguese) and Places near you
(one pack per country). Each row shows its size before the download, that it is optional, and the
source and licence. The text packs feed the same look-up as Wikipedia and the dictionary; a places
pack answers a maps search ("a pharmacy", "coffee near me") when there is no signal or no maps app.
The reading code, the ranking, the query and the page run in jest and on the emulator (flow
`knowledge_packs`, made-up databases of each kind). Real downloads and a real phone are needed for
the rest. Routing is not in the app: the measured sizes and the reason are in
`docs/research/offline-routing.md`.

## Text packs

1. **[DEVICE: Wi-Fi]** Download Travel guides: progress shows, the file is checked, the row says it is on the phone and what it takes.
2. **[DEVICE: aeroplane mode]** Ask "what is there to eat in Lisbon?" or "how do I get around Tokyo?": the answer names "Wikivoyage (offline pack)" as the source with a link and the licence, and no "no internet" notice.
3. **[DEVICE: Wi-Fi]** Download Wikipedia in German. In aeroplane mode ask a question in German ("Wer war Goethe?"): the source is "Wikipedia in German (offline pack)".
4. **[DEVICE: Wi-Fi]** Download Wikipedia in Japanese. In aeroplane mode ask in Japanese ("東京の人口は？"): a Japanese article is the source.
5. **[DEVICE]** Time a question with Travel guides and the English Wikipedia both on a Pixel 5: the lookup log line shows the search time; the first look-up after opening the app is the slowest. Pass: under 2 s. If it is over, the log's `[packs]` line shows which pack.
6. **[DEVICE]** Delete a pack: the storage is given back and the question no longer answers from it.

## Places near me

7. **[DEVICE: Wi-Fi]** Download the places pack of the country you are in. Pass: the row shows the size before and after; the file is checked. All 13 countries are pinned (about 36 to 38 MB; Ireland 7 MB, Portugal 16 MB). The big ones hold the best-rated 600,000 places, so a small town in the US may miss a shop: note any miss you see.
8. **[DEVICE: aeroplane mode, location on]** With Google Maps installed and no signal ask "find a pharmacy near me" and "coffee near me": Sidekick answers with up to five places, each with the distance and direction, the address and phone when the data has them, and says opening hours are not in the data. Check the first two against the street.
9. **[DEVICE: location off]** The same question: the answer says the places are not sorted by distance (no recent location).
10. **[DEVICE: Wi-Fi]** With signal and Google Maps installed the same question still opens Google Maps, as before.
11. **[DEVICE]** Time a places search on a Pixel 5 in a big city (the log line `[packs] N places from the packs`): note the milliseconds; under 1 s expected.

## Translation speed (app-translation-bergamot)

12. **[DEVICE: speech timing on the Pixel]** Time five translation turns in the interpreter after the latency change (`docs/retest/claude-interpreter-latency.md` rows 2 and 4 do the same): the numbers decide whether the dedicated translation engine is worth building. Before the change the Pixel 5 took 5.3 s a turn, first words after 3.2 s.
