# Retest: asking back, honesty and routing classes, second pass (claude/routing-2-1214)

Measured on the Android emulator (h2h parts know, recall, files, surface, create, reason-b, web-b) and
in the model benches; numbers in docs/BENCH.md ("Routing classes, second pass"). The emulator has no
contacts with two people of one name and no way to make a forecast old, so those rows are for a phone.

## 1. Asking back

1. **[DEVICE: any phone with contacts allowed]** Save two contacts, "Sam Lee" and "Sam Okafor". Say or type "Text Sam I'm running late". Pass: the chat asks "Which Sam: Sam Lee or Sam Okafor?"; answering "Sam Lee" gives the text card for Sam Lee with the words "I'm running late". Repeat with "Call Sam" and "Email Sam the agenda": the same question each time.
2. **[DEVICE: any phone]** In a new chat, ask "How long does it take to get there?". Pass: the question "Where do you want to go?" and no map opens. Then ask "What's the weather there tomorrow?" in another new chat: "Which place do you mean?".
3. **[DEVICE: any phone]** In a new chat, say "Remind me about it tomorrow". Pass: "What should I remind you about?" and nothing is added to the to-do list. Then ask "When is a good time to book a dentist check-up?" and, after the answer, "Remind me to do that on Monday morning": the reminder reads about the dentist check-up, never "do that".
4. **[DEVICE: any phone]** Discuss a trip to Lisbon, then ask "What time is it there?". Pass: the time in Lisbon (no question), because the chat holds a place.

## 2. Old and empty answers

1. **[DEVICE: any phone with Online on]** Ask "What's the weather today?", then turn the phone to airplane mode for four hours or more and ask again. Pass: the answer begins "I couldn't refresh the forecast, so this is the one from 4 hours ago." (With the data more than a day old and past its last hour, it says it could not get a current forecast, only an old one.)

## 3. Other languages and code

1. **[DEVICE: any phone]** Ask "¿Qué hora es en Nueva York?". Pass: the answer is in Spanish with New York's time.
2. **[DEVICE: any phone]** Ask "What does this Python print: print([x * 3 for x in range(6) if x % 2])". Pass: [3, 9, 15].
