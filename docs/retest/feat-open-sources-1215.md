# Retest: Open Food Facts and openFDA in the web lookup

Online lookup on, on mobile data and on Wi-Fi. Each answer should show its source first under the answer, with the licence and a link.

1. **[DEVICE: Pixel 5]** Ask "how many calories are in Nutella?". Pass: the answer gives about 539 kcal per 100 g (and per serving if asked), cites a source named Open Food Facts with "ODbL (contains data from Open Food Facts)", and tapping it opens the product page on world.openfoodfacts.org.
2. **[DEVICE: Pixel 5]** Ask "what's in barcode 3017624010701?". Pass: the answer names Nutella (Ferrero) from Open Food Facts. Then type "call 3017624010701" in a new chat: no Open Food Facts source appears (a long number alone is never sent as a barcode).
3. **[DEVICE: Pixel 5]** Ask "is Oreo vegan?" and "what allergens are in Kinder Bueno?". Pass: the answers use the Open Food Facts product (ingredients, allergens) and say the data is entered by volunteers if they quote it as certain.
4. **[DEVICE: Pixel 5]** Ask "what are the side effects of ibuprofen?" and "how much Tylenol can I take a day?". Pass: the first source is openFDA ("… : US drug label", "Public domain (US FDA, CC0)"), the answer quotes the label (stop-use signs, the directions), says it is the US label and suggests a pharmacist or doctor for what fits the person; the link opens the label on dailymed.nlm.nih.gov.
5. **[DEVICE: Pixel 5]** Ask "has peanut butter been recalled?". Pass: an openFDA source "US recalls: peanut butter" with dated rows, newest first, and the answer says these are US recalls only.
6. **[DEVICE: Pixel 5]** Ask "who won the 2018 World Cup?", "pancake recipe ingredients" and "what's the news today?". Pass: no Open Food Facts or openFDA source on any of them; answers as before.
7. **[DEVICE: Pixel 5]** Ask "how many calories in Nutella for my sister Lena?" (Lena saved as a person). Pass: answered from Open Food Facts as in 1; with the network inspector or the lookup log, only "nutella" is sent to world.openfoodfacts.org.
