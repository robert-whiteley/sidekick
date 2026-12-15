# Retest: a routine at a spoken time keeps the time and a clean card (fix/routine-clock-1214c)

Nothing here was tried on a phone. Android, Pixel 5. Phone result on b80f74c: "every night at ten ..." showed 21:00 and the card text began "at ten ...".

Cause: the routine parser read only digits after "at". "ten" was left in the action text (garbled card) and the time fell back to the part-of-day default (night = 21:00). Now spoken hours ("ten", "half past ten", "quarter to eleven", "ten thirty", "ten o'clock") are read, a time said after ("ten at night", "7 in the morning") sets the part of the day, and an hour with no am/pm follows the part of the day (ten at night is 22:00, six in the evening 18:00).

1. **[DEVICE: Pixel 5]** Say "Hey Sidekick, every night at ten turn the ringer off". Pass: the card says "Every day at 22:00, I'll turn the ringer off." and no stray "at ten" in the text.
   Result 15 Dec 2026 (Pixel 5, replay debug of main adc888b3): **PASS** (typed). "Every night at ten turn the ringer off" → "Set up this routine? Every day at 22:00: turn the ringer off." (no stray "at ten"); not set up (Not now).
2. **[DEVICE: Pixel 5]** Repeat with "every evening at six", "every morning at half past seven", "every night at 10:30", "every weekday at quarter to nine in the morning". Pass: 18:00, 07:30, 22:30, 08:45.
   Result 15 Dec 2026 (Pixel 5, replay debug of main adc888b3): **PARTIAL** (typed, ringer-off wording; not set up). "every night at 10:30" → "Every day at 22:30, I'll turn the ringer off." PASS. "every weekday at quarter to nine in the morning" → "Weekdays at 08:45, I'll turn the ringer off." PASS. **"every morning at half past seven"** → an alarm card "Set an alarm in Clock, time 07:30, days: every day" instead of a routine (time right, tool wrong; cancelled). "every evening at six" was not read (the card was still thinking when the screen was captured; no result).
