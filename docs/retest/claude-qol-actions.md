# Retest: one-off online, quiet actions, speaker toggle, chat basics (claude/qol-actions)

Not tried on a phone. Jest passes; nothing here was run on a device.

1. **[DEVICE: online once]** Online lookup off. Ask "what's the weather in Leeds". Pass: a card with "Just this once" first and "Always allow online" second. Tap "Just this once": the weather answers, a line says "Looked up online once; online stays off", and Settings shows Online lookup still off. Ask again: the card returns.
2. **[DEVICE: online once]** Same with a web question ("who won the match last night") and "research X": the same card each time; "Always allow online" turns Online lookup on.
3. **[DEVICE: quiet actions]** Say or type "turn off online lookup". Pass: no chat answer; a small line "Online lookup: off" appears and fades after about 10 s. Try "set speech speed up": line with Undo; tap Undo and the value goes back.
4. **[DEVICE: voice toggle]** Top right speaker button: tap with answers on, the icon changes to muted and Settings shows Speak answers off. While an answer is being read, tap it: the voice stops and Speak answers goes off. Turn on, ask again, and tap the answer text while it is read: the voice stops, the setting stays on.
5. **[DEVICE: basics]** Long-press any answer: Delete is offered, and after confirming the exchange is gone and a following question has no memory of it. Delete an older one: a line says the summary is being written again. Airplane mode, ask the weather, tap "Just this once": it queues; turn the network back on and the answer arrives with Online lookup still off. Type a few words, force-stop the app from the phone's settings, reopen: the words are in the box.
