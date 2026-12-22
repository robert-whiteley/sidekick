# Retest: requests read with English words (22 Dec 2026, branch fix/english-only-audit)

The benches and unit tests cover the reading; these rows need the phone (the phone's own engine
supplies the day and time words, and it may know fewer than the test machine does).

1. **[DEVICE]** With the app in English, say or type a week of plans in German, then again in
   Spanish and in Japanese: four things, each on a named day with a time, one of them an evening
   thing said with a bare hour ("at 7"). Pass: the answer lists the things by day; one card
   offers the reminders; each is on its day at the hour said; the evening thing is in the evening
   or has no time, never 07:00.
2. **[DEVICE]** The same in English. Pass: as before this change (a list, one card), and the bare
   evening hour is not set for the morning.
3. **[DEVICE]** In German, French and Japanese: ask for Do Not Disturb until a clock time later
   today, and for silent mode for two hours. Pass: the card states the end; after Allow the phone
   leaves the mode at that time. Then ask for Do Not Disturb with no end. Pass: no end on the card.
4. **[DEVICE]** "Turn on Do Not Disturb until 8" and "silent for 30 minutes" in English. Pass: as
   before, and no slower (the model is not asked when the patterns read the end).
5. **[DEVICE]** In Dutch, Polish and Japanese, ask to change a setting of the app by its name on
   the settings screen in that language (speaking answers aloud, the app lock, online lookup), and
   once by describing it without the name. Pass: the right setting's card each time; a described
   one may take a few seconds longer.
6. **[DEVICE]** Set the phone to a language the app has no table for (for example Swedish) and
   tell a week of plans in it. Pass: seen as a list; reminders proposed where the day is named.
7. **[DEVICE]** Time from Send to the first word for rows 1 and 3, against a build of main. Pass:
   rows with nothing to ask are no slower; a row that asks (a bare hour, an end in another
   language) adds a few seconds at most, after the answer for row 1.
