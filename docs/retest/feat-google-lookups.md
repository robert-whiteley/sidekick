# Retest on a phone: Google searches and Google Lens (feat/google-lookups)

Nothing here was tried on a real phone. Android and iPhone. Online lookup can stay off for all of it.

1. **[EMU]** **Search engine setting.** Settings > Privacy > Online lookup. Expect a row "Search engine for
   opened searches" with Google selected (Recommended).
2. **[EMU]** **Search the web opens Google.** Ask "Search the web for night trains to Vienna". Expect the
   browser (or the Google app) on `google.com/search?q=night trains to Vienna`. Pass: the reply says
   "Searching Google for ..." and no DuckDuckGo page opens.
3. **[EMU]** **Other engines.** Choose DuckDuckGo, ask the same: expect `duckduckgo.com`. Choose Bing: `bing.com`.
   "Search Google for cheap flights to Lisbon" always opens Google, whichever is chosen.
4. **[EMU]** **The browser link.** Turn Online lookup off, airplane mode off, ask a news question. Expect "Search
   the web in your browser" under the reply; tapping it opens the engine chosen in step 3.
5. **[EMU]** **A photo of a thing.** Take or attach a photo of a train (or a plant, a product) and ask "What
   train is this?". Expect a card in the chat showing the photo, titled "Send this photo to Google
   Lens?", with Search with Google Lens and Cancel. Nothing opens, no countdown, saying "yes" does
   not send it. Log: `[decide]` picks `lens_search`.
6. **[EMU]** **Cancel.** Tap Cancel. Nothing is sent; the Activity list shows a cancelled Google Lens row.
7. **[DEVICE: the Google app's Lens, Play-installed]** **Search with Google Lens.** Ask again and tap the button. Expect the share sheet "Search with
   Google Lens": choose Google or Lens (Android: the Google app's Lens; iPhone: Google app if it
   lists itself). Pass: Lens shows results for the photo. If the phone has no share sheet, Google's
   Lens page opens in the browser and you pick the photo there. Report which of the two you got.
8. **[EMU]** **Not a guess.** "What is in this photo?", "What does the sign say?" and "Make it black and white"
   with a photo must NOT show the Lens card.
9. **[EMU]** **Facts it may not know** (Online lookup on). "What time does the Natural History Museum close
   today?" should be looked up (sources shown) or offered as a search, not answered from memory.
