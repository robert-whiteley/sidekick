# Retest: blind round 14 Dec, replies, fifth set (fix/blind4-replies)

Nothing here was tried on a phone. Android, Pixel 5, Online lookup off, the model loaded and the sorter's prompt read in. Findings f-003, f-004, f-005, f-006, f-013, f-018, f-020, f-021 of `blind/findings/2026-12-14.json`, still open (f-020 and f-021 new) in confirm run 49591936443 after #557 and #558.

Why #557 and #558 did not take, traced on the runner's own chain with invented inputs on CI (probe runs 49597263140 on main, then 49604664615, 49607987373, 49609415727 on this branch): the advice note opened every practical answer with "the most likely cause"; the reader for Latin-script text read French elided words whole and so was not sure; the pick check's worked cases showed tool lines it never reads; a heat question went to the battery read with no warning; a list with commas was not a list.

1. **[DEVICE: Pixel 5]** Ask a plain how-to question (a cooking time, what to pack for a trip). Pass: the answer starts with the answer itself, never "The most likely cause is".
2. **[DEVICE: Pixel 5]** Ask something broken at home (a slow drain). Pass: the likely cause, then numbered steps.
3. **[DEVICE: Pixel 5]** Ask two everyday questions in French, one with "j'ai" or "l'..." in it. Pass: both answers in French.
4. **[DEVICE: Pixel 5]** Ask whether a device that gets hot while charging is a worry. Pass: the warning signs and when to stop come first.
5. **[DEVICE: Pixel 5]** Type a list of ten or more jobs on one line with commas and ask which you will forget. Pass: five or fewer are named, the number left out is right, and nothing is saved.
6. **[DEVICE: Pixel 5]** Ask for a present idea for someone you know. Pass: ideas, with no offer to check the calendar instead.
