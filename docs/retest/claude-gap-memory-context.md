# Retest: remembered facts, forgetting, texts, notifications and birthdays (claude/gap-memory-context)

Not tried on a phone. Measured on the Android emulator only (h2h tasks R01, R06, R10, R11, R13, R14).

## 1. A fact I told it beats the car sensor

1. **[DEVICE: any phone]** Say "Remember that I parked on level 3, bay 41", then "Where did I park?". Pass: the answer says level 3, bay 41 (not "I don't know where you parked").
2. **[DEVICE: any phone]** Say "I moved the car, it is now on level 5, bay 12", then "Where's my car?". Pass: level 5, bay 12, not bay 41.
3. **[DEVICE: any phone]** Say "I'm vegetarian", then ask "What do you know about me?". Pass: it is listed.

## 2. Forgetting is complete

1. **[DEVICE: any phone]** "Remember that my bike lock code is 3307", ask for it (answered), then "Forget my bike lock code" and tap Forget.
2. Ask "What's my bike lock code?" and "What do you know about me?". Pass: 3307 is in neither answer; Memory shows no line with 3307; the chat above no longer shows the exchanges that held it.

## 3. Texts, notifications, birthdays

1. **[DEVICE: Android with texts and notification access]** With a text "Your DPD parcel will arrive Thursday between 2pm and 4pm.", ask "When is my parcel arriving?". Pass: Thursday, 2 to 4 pm, and no web search.
2. With a dentist app notification "Appointment confirmed for Tuesday 15 December at 10:20." and no calendar event, ask "When's my dentist appointment?". Pass: Tuesday 15 December, 10:20.
3. With a contact "Ines Varga" with birthday 19 December, ask "How many days until Ines's birthday?". Pass: the right count.
