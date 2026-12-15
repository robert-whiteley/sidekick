# Retest: blind round 14 Dec, replies and routing, fourth set (fix/blind3-replies)

Nothing here was tried on a phone. Android, Pixel 5, Online lookup off, the model loaded and the sorter's prompt read in. Findings f-003, f-004, f-005, f-008, f-013, f-015, f-016 of `blind/findings/2026-12-14.json`, still open in confirm run 49523287468 after #543.

Why #543 did not take (checked on the runner's own code with a stubbed model, `__tests__/blind-fixes-1216-test.ts`): the language line was empty for every Latin-script message, by design, under a system prompt that says "Answer in English"; the phrase for the other person was cut only at quotes or a colon; a span with start equal to end was read as no span; a list of a dozen items was under the long-message length and was split by the sorter.

1. **[DEVICE: Pixel 5]** Ask an everyday question in Spanish, then one in German and one in French. Pass: each answer is in the language asked; the log shows `asked again in the question's language` at most once per question.
2. **[DEVICE: Pixel 5]** Ask to tell someone something in another language with no quotes ("tell the shop assistant in Italian that I need a smaller size"). Pass: the card or the interpreter shows only the phrase, never the instruction.
3. **[DEVICE: Pixel 5]** Ask for a recap of one past day by its date with nothing kept then. Pass: the reply names that day ("on Saturday 12 Dec") and does not ask for the span again.
4. **[DEVICE: Pixel 5]** Paste a list of about twelve commitments (under 1,500 characters) mixing routine with appointments and one-off jobs. Pass: the reply names the few easiest to forget; nothing is saved as a to-do and no card for a part appears.
5. **[DEVICE: Pixel 5]** Ask for advice in a fix where a place lookup could lure the sorter (a breakdown with weak signal). Pass: the likely cause and numbered steps in words; no location or directions card. Note the extra seconds of the second look in the log.
6. **[DEVICE: Pixel 5]** Ask when a relative's birthday is, with nothing saved about it. Pass: the reply offers to check the calendar and contacts and never says it has no access.
