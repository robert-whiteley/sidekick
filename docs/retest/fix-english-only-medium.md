# Retest: the medium list of the English-only audit (22 Dec 2026, branch fix/english-only-medium)

The benches and unit tests cover the reading; these rows need the phone (its own engine supplies
the day, time and unit words, and may know fewer than the test machine does; consent needs two
voices).

1. **[DEVICE]** In German, French, Italian and Japanese, ask for a reminder: tomorrow at a clock
   time; on a named weekday at a time; in 20 minutes; and one with a bare hour under ten
   ("morgen um 7"). Pass: the card shows the right day and time each time; the bare hour is the
   half of the day the request implies, or the card shows the time and you can correct it;
   never today for "tomorrow", never a day with no time when a time was said.
2. **[DEVICE]** The same four in English. Pass: as on main, and no slower (no extra pass).
3. **[DEVICE]** In German, Spanish and Japanese, add a calendar event on a named day at a time.
   Pass: the event card has the day and time; before this the app asked "When should it be?".
4. **[DEVICE] [TWO PEOPLE]** Consent mode on (Settings, Privacy). In German: the owner asks
   whether they may record or take notes; a second person says yes within 30 seconds, then
   speaks a few lines. Pass: the second person's lines after the yes are kept and shown as
   saved. Repeat in Japanese and in Dutch.
5. **[DEVICE] [TWO PEOPLE]** As row 4, but the second person refuses, and once more with the
   second person changing the subject. Pass: nothing of theirs is kept either time.
6. **[DEVICE] [TWO PEOPLE]** Consent mode on, the owner asks something else ("shall we eat?")
   and the other person says yes. Pass: nothing of theirs is kept.
7. **[DEVICE]** Consent mode on, in English ("is it OK if I record this?", "sure"). Pass: as on
   main; the log shows no model pass for the two lines.
8. **[DEVICE]** In Polish and Dutch: "switch airplane mode on until 18:00" and "Do Not Disturb
   on until 16:00" in those languages. Pass: a phone-setting card with the end, not a routine
   card, a reminder or an answer in words.
9. **[DEVICE]** In German, French and Italian: ask what you missed while you were in a meeting.
   Pass: the notifications that came in are summed up, not a recap of the chat.
10. **[DEVICE]** In German, French, Spanish and Japanese: ask for a bar chart of three named
    numbers. Pass: a chart file is made, not a drawn picture. The same in English.
11. **[DEVICE]** Send a photo with "make this a pencil drawing" in German, Spanish and Italian.
    Pass: the photo is changed (the edit card), no new picture is drawn. Then send a photo with
    "draw me a lighthouse at night" in any language. Pass: a new picture, the photo untouched.
12. **[DEVICE]** In German and Polish, describe a setting of the app without its name (stop
    reading answers aloud; stop looking things up online). Pass: the right setting's card.
13. **[DEVICE]** Notifications as a source on. Have a service send a sign-in code by text in
    German or Japanese (any real sign-in). Then ask what notifications came in. Pass: the
    notification is there without its digits ("•••" in their place). Send yourself a text with
    an order number of five to eight digits and no other number. Expected: the number is hidden
    too ("•••"), the rest of the text kept: note it if this hides something you wanted kept.
14. **[DEVICE]** Screen memory on: open an authenticator app or a sign-in page showing a
    six-digit code, then ask later what was on the screen. Pass: the code is not in the answer.
15. **[DEVICE]** In German: "Was habe ich letzten Samstag gemacht?" with memories from that day
    and from other days. Pass: the answer is from that Saturday only, not from everything.
16. **[DEVICE]** Say "Mein Termin beim Zahnarzt ist morgen" and save the fact when offered; ask
    two days later when the appointment was. Pass: the date, not "tomorrow".
17. **[DEVICE]** Time from Send to the card for rows 1 and 8 against a build of main. Pass: no
    slower where nothing is asked; a bare hour under ten adds one short pass.
