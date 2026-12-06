# Retest on the phone: memory across time

Nothing here was tried on a phone.

## 1. A fact told again replaces the old one

1. **[CLOUD: chat_trust]** Type "Remember that the bins go out on Monday". Reply: "Got it, I'll remember that."
2. **[CLOUD: chat_trust]** Type "Remember that the bins go out on Tuesday".
   - Pass: "Updated. I had “The bins go out on Monday” saved; now it is “The bins go out on
     Tuesday”." Memory › About you shows only the Tuesday fact.
   - Log: `[facts] a fact told again replaced 1 saved`.
3. **[EMU]** Type "Remember my door code is 4512", then within a few minutes "No, it's 9921".
   - Pass: the reply says it updated the door code; one door code fact is left.
4. **[CLOUD: chat_trust]** Type "Remember that I like oat milk" twice. Pass the second time: "I already have that saved."

## 2. A fact typed in passing is suggested

1. **[EMU]** With the model loaded, type "My sister's birthday is 4 March, what should I get her?".
2. **[EMU]** Leave the app open and idle for a few minutes (the fact pass runs within the background
   budget; on a charger it runs sooner).
   - Pass: Memory › About you shows a suggestion like "My sister's birthday is 4 March."
   - A plain question ("What's the capital of Peru?") must not become a suggestion.

## 3. What do you know about me / forget that

1. **[CLOUD: chat_trust]** Type "What do you know about me?".
   - Pass: every saved fact is listed, then how many suggestions wait, what else is kept (people,
     to-dos, notes, memories) and how to remove something; the button opens Memory.
   - Log: `[decide] show_saved`.
2. **[EMU]** Type "Forget my door code". Pass: a card names the fact; "Yes" removes it; asking "What is my
   door code?" afterwards says it is no longer saved.

## 4. An old chat turn is found

1. **[EMU]** Ask something distinctive ("My boiler service is booked with Hartley's on the 12th, note
   that"), then start a New chat and ask "Who did I book the boiler service with?".
   - Pass: the answer names Hartley's, with "From your memory · …" under it once the source
     line (feat/trust-honest) is in.
   - Log: `[decide] answer memory`.
