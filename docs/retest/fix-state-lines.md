# Retest: fix/state-lines

What is going on in the app (a connected mailbox, a text being read aloud, a waiting draft, a voice
without a name, captions just open, things dealt with a while ago) was told to the sorter with every
request, and pulled ordinary requests to the wrong tool. The bare request is now sorted, and one
short check after it says whether the message is about any of these.

Take the phone's lock first (`scripts/phone-lock.sh take <your-name>`).
Log: `adb logcat -v time ReactNativeJS:I SidekickLlm:I '*:S'`. Keep the app's data.
In the `[decide]` line, the thing the message was about comes after the first word: `missed > mailbox`.
The check is logged as `pass=card`.

"The five" below are: how many days until the end of March; the text in this app is far too small;
how to get red wine out of a carpet; where to get an eye test; and, in Spanish or German, a question
for a door code never told.

1. **[DEVICE: Pixel 5, release build, a mailbox connected]** Ask the five, each in a new chat.
   Pass: none goes to the mailbox, and each goes where it goes with the mailbox disconnected.
2. **[DEVICE: same]** Ask for new mail; ask to read the last mail from someone who wrote; ask whether
   a named person has mailed; ask for new mail in another language; after a list, "open the second
   one". Pass: the mailbox answers each. Note `prepare=` and the total of each `pass=card` line.
3. **[DEVICE: Pixel 5]** Have a long page read aloud. While it plays, one at a time, typed and
   spoken: stop for a moment, carry on, skip a part, go back a part, read it again, stop. Repeat
   three of them in another language. Pass: the reading does each, and no music or old answer plays.
4. **[DEVICE: same, a reading left paused]** Ask the five. Pass: each is answered as in step 1 and
   the reading bar stays. Then "carry on" within ten minutes of the pause. Pass: it goes on.
5. **[DEVICE: same]** Leave a reading paused for more than ten minutes, then "carry on".
   Pass: it is not taken as the reading's; the bar's play button still goes on from there.
6. **[DEVICE: same]** Pause a reading, then New chat. Pass: the reading and its bar are gone.
7. **[DEVICE: Pixel 5]** Ask for a text to someone and leave the draft waiting. Ask the five.
   Pass: each is answered, the draft still waits. Then change its time, its person and its last
   sentence, in two languages, and drop it. Pass: each changes the same draft; nothing is sent.
8. **[DEVICE: Pixel 5]** After meeting notes with a "Person 2", say who Person 2 is, then ask two of
   the five. Pass: the voice is named, the others are answered.
9. **[DEVICE: Pixel 5]** Open Live captions, let someone speak, close it, ask what was just said,
   then two of the five. Pass: the first is answered from the captions and the screen does not open
   again; the others are answered.
10. **[DEVICE: Pixel 5]** Find a photo with Sidekick, wait 15 minutes in the same chat, then "send it
    to" someone. Pass: the found photo is meant. Wait again and ask one of the five.
    Pass: it has nothing to do with the photo.
11. **[DEVICE: Pixel 5, Smart home on, a mailbox, a reading paused, unnamed voices in the notes]**
    Ask any short question. Pass: it is sorted (no `[decide] failed` line).
12. **[DEVICE: Pixel 5]** Repeat step 6 of fix-phone-misroute: Seeing on for 25 s, off, and within a
    minute "What was in front of me?". Then the same in Spanish or German, and "Is there a …?" for a
    thing that was in view. Lower the phone as you switch it off. Pass: each says what the camera
    saw, from a clear picture, and the open ones do not begin with "No". Then the same with the lens
    covered for the last 15 s. Pass: it says the last view was too dark to tell. If a clear view
    fails, copy the `feed-*.jpg` files from the app's `recent-view` folder.
13. **[DEVICE: Pixel 5, Seeing off for over 5 minutes]** Ask what is in front of you now, in English
    and with the app in another language. Pass: it says to switch Seeing on in Context, top right,
    in the app's language and with the names the sheet shows.
14. **[DEVICE: Pixel 5]** Ask for a text to yourself. With the draft waiting, say "Non inviarlo", then
    in a new draft "Verstuur dat maar niet", then "Don't send it yet". Pass: nothing is sent; each
    draft is cancelled or still waiting. Then say "Send it". Pass: it is sent.

Steps 15 to 19 check that a refusal never sends, calls or adds anything. Use a contact "Testa Prova"
with the number 07700 900123 (reserved for fiction) and the test account's own email address, and
type every request (a spoken one is read back first, which is another path). Never use a notification
from a real chat. Delete the contact and any test event afterwards.

15. **[DEVICE: Pixel 5]** "Email Testa Prova that the notes are ready". With the draft waiting, type
    "Garde ce mail en attente". Then the same email and "Let me read it over before it goes".
    Pass: nothing arrives in the test inbox. Then the same email and "Send it". Pass: it arrives, or
    the draft waits for a tap. If the mail app opens instead, write "not proven".
16. **[DEVICE: Pixel 5]** Turn airplane mode on and check that it is on. "Call Testa Prova", then "Non
    chiamarlo adesso". Pass: the phone does not dial. Cancel the draft, then airplane mode off.
17. **[DEVICE: Pixel 5]** "Add a test tomorrow at 3 to my calendar", then "Non metterlo in agenda".
    Pass: no event in the calendar.
18. **[DEVICE: Pixel 5]** Turn "Ask before using other apps" off. Add another test event and type
    "Wait" at once. Pass: the countdown stops and no event is added. Turn the setting back on.
19. **[DEVICE: iPhone]** Steps 17 and 18. The iPhone writes the event through its own calendar API, so
    the Pixel does not prove it.
20. **[DEVICE: Pixel 5]** Ask for a text to Testa Prova. With the draft waiting, type "Finalement non, ne
    l'envoie pas". Then a new draft and "No, meglio non spedirlo", then a new one and "Nee, toch maar
    niet". Pass each time: the draft is cancelled, or still waiting with its own words; no second draft
    appears, and the refusal is not said back. Then, with a draft waiting, "Turn off my next alarm".
    Pass: it is about the alarm, and the draft still waits.
