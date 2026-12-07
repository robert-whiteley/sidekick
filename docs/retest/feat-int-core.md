# Retest: feat/int-core (approval gate, first-run picker, permissions)

Nothing here was tried on a real phone; jest covers the logic. Do both Android and iPhone unless a step says otherwise. Look at Memory → What Sidekick did for the audit rows.

## 1. First-run picker

1. **[EMU]** Fresh install (or clear data). While the models download, the page shows "What should Sidekick be able to use?" with Contacts, Calendar, Photos, Messages and notifications, Email, Music and video, Location, Phone calls.
2. **[DEVICE: the phone's permission prompts]** Result 7 Dec 2026 (Pixel 5): **PARTIAL**. prompts came in order contacts then location, nothing else (pass part). The prompts' own buttons can't be tapped from adb here (input only with Sidekick in front); answered by pm grant + Home, so the rows read "Not allowed": needs a person for the Allowed rows Tick only Contacts and Location, tap Allow ticked. Pass: the phone asks for contacts, then location, nothing else; the rows say "Allowed". Calendar, photos and the others were not asked.
3. **[DEVICE: the phone's permission prompts]** Tick Calendar, tap Allow, and choose "Don't allow" (Android: twice). Pass: the row says it was not allowed; after the second refusal ("don't ask again") it says the phone will not ask again and "Open phone settings" opens Sidekick's page in the phone's settings. Allow it there and return: the row turns to Allowed.
4. **[EMU]** Tap Not now on a fresh install: nothing is asked. Later "what is Mia's number?" shows the Allow card (at first use), then the phone's prompt, then the request carries on.
5. **[EMU]** The chat opens only after both the download and the picker are done.
6. **[DEVICE: the phone's permission prompts]** Android Photos: Allow opens Settings → Phone search (folders). iPhone Photos: the phone's photos prompt.

## 2. Ask before using other apps (default on)

1. **[EMU]** Settings → Connections shows "Ask before using other apps", on.
2. **[EMU]** Ask "what is on my calendar today?" Pass: a card names Calendar, with Allow, Allow for this request and Don't allow. Don't allow: "Okay, I didn't do that." Allow: the answer. Memory → What Sidekick did has an Approved or Not allowed row each time.
3. **[EMU]** Ask "what is on my calendar today and who texted me?" Choose Allow for this request on the first card. Pass: no second card in the same request; ask again in a new message and the card comes back.
4. **[EMU]** Ask "set a timer for 5 minutes", "play some music": each shows a card naming Clock / Music until allowed.
5. **[EMU]** Turn the setting off (an Approve card appears, tap Approve after its delay). Repeat 2: no card, the answer comes. Settings text says sending, sharing and deleting still ask.

## 3. Sending always asks (also with the setting off)

1. **[EMU]** Setting off. "Text Sam I'm running late". Pass: a card with Sam and the number, the exact words, Send / Edit / Cancel. It does NOT send by itself after 5 seconds, also with Settings → Connections → Sending set to "At once". Same for an email and a call.
2. **[DEVICE: hands-free speech, silence]** Hands-free (driving mode): "text Sam I'm late", the read-back is spoken; stay silent. Pass: nothing is sent. Say "yes": it is sent.
3. **[EMU]** Find a photo ("find my last photo"), then "share it". Pass: a card "Share the photo …" with its thumbnail, with the setting off too; a stray tap in the first second does nothing; Cancel shares nothing; Send opens the share sheet.
4. **[EMU]** "Delete that photo": the card names it; Delete works after a short delay. Same for "delete my dentist appointment" and a contact.
5. **[EMU]** A routine whose text asks to send or share does nothing (no card, "A routine can't do that").

## 4. Pass lines

- Log: `[decide] ... args` then the tool; a refused card is `Okay, I didn't do that.` in the chat.
- Memory → What Sidekick did: rows tool "approval" per card, status done (approved) or cancelled (not allowed).
