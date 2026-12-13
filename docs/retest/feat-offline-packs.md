# Phone retest: offline Wikipedia, the dictionary and the code sandbox

Branch `claude/packs-1213`. Settings, Assistant, Offline knowledge lists two optional downloads,
each with its size ("to download" and "on the phone"), the source and licence (CC BY-SA 4.0), a
Download, Cancel and Delete button, and a question first on mobile data. With a pack on the
phone the lookup answers without the internet, or adds the pack after the web.

The reading code, the lookup rules and the page run in jest and on the emulator (flows
`knowledge_packs`, `sandbox`, with made-up databases and QuickJS). A real download and a real phone
are needed for the rest.

## Packs

1. **[DEVICE: Wi-Fi]** Download Wikipedia: progress shows, the file is checked, the row says it is on the phone.
2. **[DEVICE: aeroplane mode]** Ask "who wrote Pride and Prejudice?": an answer with "Wikipedia (offline pack)" as the source and a link, no "no internet" notice.
3. **[DEVICE]** Time a question with the pack on a Pixel 5 (the lookup log line shows the search time): well under a second.
4. **[DEVICE: Wi-Fi]** Download the dictionary. In aeroplane mode ask what a word means: the entry is the answer, with Wiktionary and the licence shown.
5. **[DEVICE]** Delete both: the storage is given back, and the offline question says it cannot look it up.
6. **[DEVICE: mobile data]** The download asks first.

## Code sandbox

7. **[EMU]** `flow sandbox`: sums, big numbers, a loop stopped, memory limited, nothing of the phone reachable.
8. **[DEVICE: ARM phone]** Ask "what is 17 factorial plus the 30th Fibonacci number?": the answer is exact and shows the code it ran.
9. **[DEVICE]** Ask for something endless ("count to a billion by ones"): it stops within about two seconds and says so.
