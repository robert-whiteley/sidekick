# Retest: Open Food Facts and openFDA in the web lookup

Online lookup on, on mobile data and on Wi-Fi. Each answer should show its source first under the answer, with the licence and a link.

1. **[DEVICE: Pixel 5]** Ask "how many calories are in Nutella?". Pass: the answer gives about 539 kcal per 100 g (and per serving if asked), cites a source named Open Food Facts with "ODbL (contains data from Open Food Facts)", and tapping it opens the product page on world.openfoodfacts.org.
2. **[DEVICE: Pixel 5]** Ask "what's in barcode 3017624010701?". Pass: the answer names Nutella (Ferrero) from Open Food Facts. Then type "call 3017624010701" in a new chat: no Open Food Facts source appears (a long number alone is never sent as a barcode).
3. **[DEVICE: Pixel 5]** Ask "is Oreo vegan?" and "what allergens are in Kinder Bueno?". Pass: the answers use the Open Food Facts product (ingredients, allergens) and say the data is entered by volunteers if they quote it as certain.
4. **[DEVICE: Pixel 5]** Ask "what are the side effects of ibuprofen?" and "how much Tylenol can I take a day?". Pass: the first source is openFDA ("… : US drug label", "Public domain (US FDA, CC0)"), the answer quotes the label (stop-use signs, the directions), says it is the US label and suggests a pharmacist or doctor for what fits the person; the link opens the label on dailymed.nlm.nih.gov.
5. **[DEVICE: Pixel 5]** Ask "has peanut butter been recalled?". Pass: an openFDA source "US recalls: peanut butter" with dated rows, newest first, and the answer says these are US recalls only.
6. **[DEVICE: Pixel 5]** Ask "who won the 2018 World Cup?", "pancake recipe ingredients" and "what's the news today?". Pass: no Open Food Facts or openFDA source on any of them; answers as before.
7. **[DEVICE: Pixel 5]** Ask "how many calories in Nutella for my sister Lena?" (Lena saved as a person). Pass: answered from Open Food Facts as in 1; with the network inspector or the lookup log, only "nutella" is sent to world.openfoodfacts.org.

## Since fix/web-search-device-1215 (all seven FAILed on the Pixel 5 before it)

These questions now reach Open Food Facts and openFDA from the sorter's own label ("product"); no word list decides. It asks both Open Food Facts and openFDA with the product's name.

8. **[DEVICE: Pixel 5]** Type just "3017624010701" and then "what is 3017624010701?". Pass: Open Food Facts answers (Nutella, Ferrero); the camera scanner does not open. Type "scan 1234567890123" (bad check digit): the scanner opens as before.
9. **[DEVICE: Pixel 5]** Under every lookup answer, "Sources · N" shows the site names (Open Food Facts, DailyMed / fda.gov, Wikipedia…) next to the count; each name is a link; tapping the count still lists every source.
10. **[DEVICE: Pixel 5, Online on, slow mobile data]** Ask row 5 again on a weak signal. Pass: never "I'll look that up online as soon as you're back online" while Online is on and the phone has a connection; a slow source is just left out. With aeroplane mode on: the queue line, as before.
