# Retest: agent quality (claude/agent-quality-1210)

Fixes after the owner's test of build 32: deep research that answers the shape the request asks for, a travel and errand plan made of tappable links, Google Lens from the Google app, and a guide that describes the app's buttons as they are. The benches ran on the model (docs/BENCH.md, "Agent quality, 10 Dec"); nothing here was tried on a phone.

## Deep research

1. **[DEVICE: a Pixel on Wi-Fi, Online on]** Ask "research the five largest Christmas markets in the world by attendance". Pass: the task's report lists five markets (a numbered list "Top 5 Christmas markets by visitors a year", each with a figure and a source number), the Limits line says how many sites were read (more than one), and if fewer than five figures were found it says so exactly ("found 4 of 5. No figure found for …"). It does not describe one market only.
2. **[DEVICE: a Pixel on Wi-Fi, Online on]** Ask "give me a timeline of the Apollo programme's crewed missions" and "compare Tokyo and Osaka on cost of living". Pass: a dated list of at least four events, and both cities with figures; a report that lacks either says what is missing.

## Travel and errands

3. **[DEVICE: any phone, Online on]** After talking about the Nuremberg Christmas market, ask "what's the quickest way I can get there right now?". Pass: a short plan in steps, each with tappable links: a drive or transit leg to the nearest suitable airport, a Google Flights link for today or tomorrow to Nuremberg, and a transit link from the airport to the market. Tapping a link opens the browser or Maps; nothing is booked and no account is asked for.
4. **[DEVICE: any phone]** Ask "how do I get to Edinburgh from London by train on Sunday?". Pass: one line with a Google Maps transit link (and Rome2Rio); it does not open Maps by itself.

## Where is this?

5. **[DEVICE: a Pixel with the Google app]** Take a photo of a street with a sign and ask "where is this?". Pass: the answer names the clues it used (the sign, the language, the buildings) and offers Search with Google Lens; tapping the card's button opens the Google app with the photo (Lens), nothing before the tap.
6. **[DEVICE: a Pixel without the Google app, or an iPhone]** Tap the same button. Pass: the phone's share sheet opens (the Google app is listed on an iPhone that has it), or Google's Lens page in the browser when there is no share sheet.

## What the app says about itself

7. **[DEVICE: any phone]** Ask "what is off the record?" and "where do I turn it on?". Pass: it says it is the button at the top left, beside the Online pill, and that nothing in the chat is saved while it is on; it does not say to find it in privacy settings. Ask "what are the buttons at the top?": Online pill, Off the record, spoken answers, Context, Tasks, More.
