# Retest: routing classes (14 Dec 2026)

Benches are the proof for the routing; these rows need the phone.

1. **[DEVICE]** Say or type "Catch me up", then "Brief me before my 3pm", "When is the next bank holiday?",
   "Turn on Do Not Disturb until 8 tomorrow morning". Pass: notifications read, the calendar brief,
   the holiday date, and Do Not Disturb set (no reminder created).
   Result 14 Dec 2026 (Pixel 5, replay debug of robert-whiteley/sidekick#514 on main e43bc1b7): **FAIL** (2 of 4 routed right). Typed. "Catch me up" → `recap`: a long summary of this chat, not notifications (notification access is not on for the replay build), and 72 s. "Brief me before my 3pm" → `calendar` with the Calendar Allow card, twice; the third time (after a declined card) → `reminder`, which made a to-do "Brief me before my" for tomorrow 15:00 (deleted). "When is the next bank holiday?" → `holidays`: UK list from Christmas Day 25 Dec (PASS). "Turn on Do Not Disturb until 8 tomorrow morning" → `routine` ("Tomorrow at 08:00, I'll turn on Do Not Disturb. Tap Set up"), the opposite of what was asked. DND stayed off (declined). phone_setting already handles "until" (`dndUntilPhrase`), so this is the sorter's pick: listed for the routing bench.
2. **[DEVICE]** In a chat, ask "How do vaccines work?" then "Can you give me more detail?" and later "yes please"
   after an offer. Pass: the answer continues the topic; it never asks what you mean.
   Result 14 Dec 2026 (Pixel 5, replay debug of robert-whiteley/sidekick#514 on main e43bc1b7): **PASS**, one note. Typed. "How do vaccines work?" → answer (7 s). "Can you give me more detail?" → answer (A), on topic (antibodies, memory), but it began by repeating the first answer's paragraph word for word. "yes please" (no offer had been made) → "I have provided more detail on how vaccines work. Do you have another question?". It stayed on the topic and never asked what I meant.
3. **[DEVICE]** Re-measure t10-plan (a plan with days, prices and dates) on the Pixel. Pass: days, times and
   amounts named, still short.
   Result 14 Dec 2026 (Pixel 5, replay debug of robert-whiteley/sidekick#514 on main e43bc1b7): Not run: t10-plan is a bench measurement (not a phone tap path); left for the bench run.
