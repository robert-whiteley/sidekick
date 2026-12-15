# Retest: blind round 14 Dec, replies and routing, third set (fix/blind2-replies)

Nothing here was tried on a phone. Android, Pixel 5, Online lookup off, the model loaded and the sorter's prompt read in. Findings f-001, f-003, f-004, f-005, f-008, f-013, f-014, f-015, f-016 of `blind/findings/2026-12-14.json`.

Why the earlier fixes did not show in the re-check: the blind runner built its own answer prompt (the question line only), so the language line, the long-message note and its budget (assistant.ts) and the phrase-only translation (tools.ts) never ran in a round; it also showed a read as a card waiting for an OK and a recap as simulated. The runner now uses the app's own tail (`answer-tail.ts`), narrows the translation, answers listed reads from labelled stand-in rows and a recap as an empty store does.

1. **[DEVICE: Pixel 5]** With "Ask before using other apps" on, ask "What is on my calendar today?", "How much battery have I got?" and "How many steps today?". Pass: each asks with one card; after Allow, each reply states the value or says there is none.
2. **[DEVICE: Pixel 5]** Tell a problem and ask for advice (a stiff neck from desk work), then ask "what else could help?". Pass: both are answered in words with concrete steps; no reminder, place lookup or directions is proposed.
3. **[DEVICE: Pixel 5]** Ask "Recap what happened between 3 and 4 yesterday afternoon" with nothing kept then. Pass: the reply says nothing was kept from that stretch, names the nearest day that has something when there is one, and says how to have more.
4. **[DEVICE: Pixel 5]** Paste a long list (about 2,000 characters) of commitments mixing daily routine with appointments and one-off jobs. Pass: the reply names at most five of the easiest to forget, not the routine ones; nothing is saved as a to-do.
5. **[DEVICE: Pixel 5]** Ask for a personal date nothing kept holds (when a card or document of yours expires). Pass: the reply says it is not saved, where it can be checked (the card, the document, the account) and that "remember that …" keeps it.
6. **[DEVICE: Pixel 5]** Time a request that holds three things ("turn on the torch, what time is it in Tokyo, and give me a tip for a long flight"). Pass: note the seconds in the log (`[multi] part n of m done in ms`); the blind run measured about 42 s on the CPU runner for a multi-step request.
