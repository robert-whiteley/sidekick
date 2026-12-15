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

## Screen text on main f9c1dfde + A11Y (typed asks; service switched on through Android's own Accessibility settings)

- Switching it on: Settings → Read the screen text → Turn on → disclosure (own screen); Back leaves it off; Agree and continue → "Turn it on in Android" → Open Android settings → Accessibility → Sidekick → Use Sidekick → Android's warning ("Allow Sidekick to have full control of your device? … View and control screen / View and perform actions") → Allow; back in Sidekick the page says "On" with Pause 15 minutes / Pause 1 hour / Turn off. Note for the declaration: Android's own warning says the service can "perform actions", although Sidekick only reads.
- Screen route (fix-screen-route-1215 row 4, assist key `KEYCODE_ASSIST` over Chrome showing the Wikipedia "Oak" page): **PASS for the route**. Typed "What is on my screen?" → `do:screen_text`, `screen_text args do=extract`, answer "I could not find a date, address, tracking number, phone number or link on this screen." (extract mode; no summary). Typed "Summarise this" → `do:screen_text`, `screen_text args do=answer`, answer "On your screen: Dates and times: Tue, 15 Dec. Here's the event. Tap Add when it looks right." with an "Event from my screen" card (Add / Edit / Cancel; nothing created). Typed asks over the assist screen are often pre-empted: the assist microphone starts at once, hears a stray word ("Yeah.", "Okay.", "Mm.", "So") and sends it first (answers `do:note`, `do:help`), and the typed text queues behind it.
- Voice "What is on my screen?" without the assist key (Hearing on, Chrome in front) on the earlier build went to `look_now`; not retried on this build.
- Not run: screen-text rows 4, 6-12; fix-screen-route rows 1-3, 5.

## Paused

The cloud session asked at about 12:05 to stop all phone work so the owner can use the phone. State when stopped: replay build of f9c1dfde installed, accessibility service ON (to be removed at the end), Hearing off, DND off; a screen recording clip may still be on the phone in /sdcard/Download (clipC3.mp4, clipD.mp4); laptop clips in ~/sk-test/demo (clipA.mp4 23 s disclosure/Back/Agree, clipB.mp4 43 s enabling in Android). Videos still to make: accessibility (assemble from clips plus an answer clip), SMS and call log, calls and Health, data-sync, media projection.
