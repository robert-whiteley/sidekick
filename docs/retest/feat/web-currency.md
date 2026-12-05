# Retest: feat/web-currency (money conversions with the ECB's daily rates)

Nothing here was tried on a phone, and the ECB's address could not be reached from the build
machine, so step 1 is the first time the real file is read.

1. **Online on.** Ask "How much is 100 dollars in euros?". Pass: a reply like "100 US dollars is
   about 92.40 euros, at the European Central Bank's reference rate of <a recent working day>",
   and the log line `[currency] rates updated`. Fail: "I have no exchange rates saved yet and
   can't reach the internet to get them" while the phone is online.
2. **Kept rates.** Straight after, ask "Convert 50 pounds to yen". Pass: an answer with the same
   day, and no second `[currency] rates updated` line.
3. **Offline with kept rates.** Turn on flight mode and ask "what's 20 euros in Swiss francs".
   Pass: an answer that names the day of the kept rates.
4. **No rates, Online off.** Clear the app's data, leave Online off, ask "100 dollars in euros".
   Pass: "I have no exchange rates saved yet. Tap Offline above the chat to go Online and I'll
   get today's."
5. **No rates, no internet.** Clear the app's data, Online on, flight mode, same question. Pass:
   "I have no exchange rates saved yet and can't reach the internet to get them."
6. **Units still work.** "How many kilometres is 26 miles?" and "50 pounds in kg". Pass: unit
   answers as before (pounds as weight when the other unit is a weight).
7. **A currency the ECB does not list.** "100 AED in euros". Pass: it says the ECB's daily rates
   don't include AED.
