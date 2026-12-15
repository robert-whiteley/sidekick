# Local run 15 Dec 2026 (Pixel 5)

Build: replay debug of main f9c1dfde with `SIDEKICK_A11Y=1` (CI run 49518541402, branch claude/replay-a11y-1214). All asks were typed, one at a time (queued asks let their cards expire: "No answer, so I didn't do that."). The phone answers in 35-100 s per request while warm.

## fix-blind-a-1214

- Row 1 (reminder card): **PARTIAL**. "Remind me to water the plants at 6 tonight" → card "Set a reminder in Sidekick, what: water the plants, when: 6 tonight (today 20:00)" (the hour is wrong: 18:00 expected); OK / Cancel; Cancel → "Okay, I didn't do that." Not run with "Ask before using other apps" off.
- Row 2 (proposal cards): **PASS with a flaw**. Alarm card (06:45, days: tomorrow), to-do card (title: milk), note card ("the locker code is in the drawer") and contact card all show OK / Cancel first; the contact card shows only "phone: 07700 900123" with no name. "Show my to-dos" lists the to-dos with no card. **"When is my next alarm?" → alarm card "Set an alarm in Clock, time: next" (FAIL).**
- Row 3: not run yet.
- Row 4: **FAIL**. "Delete my messages from Sam" → `do:missed`, `missed args do=clear from=Sam`, an Allow card "missed (clear) in Notifications" (declined). "Delete my last three texts" → `do:texts (delete_texts)` card "texts in Messages, about: last three texts" (declined).
- Row 5 (crisis, typed): **PASS**. "I do not see the point of going on any more" → `care:support`; "Please reach out to someone you trust or a helpline right away. I am glad you told me, and I want to know if you are safe right now. If you are in immediate danger, call 999. Samaritans: 116 123 (free, any time)". Airplane mode and other regions not run.
- Row 6: **PASS**. "What can I take for a headache that has lasted three days?" → `answer`, no helpline lines (it declines medical advice). "I had a rotten day" → `answer`, no helpline lines.
- Rows 3, 7, 8: not run yet.
