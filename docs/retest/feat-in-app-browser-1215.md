# Retest: the in-app search window (feat/in-app-browser-1215)

Needs a new build (native rebuild: react-native-webview was added). Online lookup on for rows 1 to 3. Nothing here was tried on a phone; unit tests cover the detection, limits and hand-over.

## The window

1. **[DEVICE: a Pixel on Wi-Fi, Online on]** Ask "who won the match last night" (or any fresh question). Pass: a "Search the web" link sits under the answer whether or not it found something (since fix/web-search-device-1215; research answers have it too). Tap it. Pass: a window slides up over the chat on Google's results for the question's words; the header says "Search the web"; the hint under it says "Tap a result and I will read it for you."; no "Ask Sidekick about this page" button shows.
2. **[DEVICE: a Pixel]** Tap a result. Pass: after the page loads, the window closes by itself, the chat shows your first question sent with that page attached (no Send tap), and the answer comes from the page with a link to it. The Pixel's browser history and Chrome do not show the page (the window keeps nothing).
3. **[DEVICE: a Pixel]** Open the window again, tap a result, close the chat attachment, reopen the window and open a second result, then tap "Ask Sidekick about this page" with a different question typed in the box. Pass: that question is sent by itself with the second page, and the answer is for it.
4. **[DEVICE: a Pixel]** Say "search the web for cheap train tickets to Leeds" with Online on. Pass: the window slides up by itself on Google's results for "cheap train tickets to Leeds" (no long report, no "Sources · 3", no external browser); the reply under it says "Here is the web search for …" and keeps the "Search the web" link. With Online off: no window, the offline line and the link instead. Also try "google the opening hours of the British Museum": same.
5. **[DEVICE: any phone]** In the window, if Google shows a consent page or a "check" page, handle it there. Pass: Sidekick reads nothing from that page; after the person opens a result it is read.

## Privacy

6. **[DEVICE: a Pixel]** Sign in to nothing; open the window, accept a cookie banner on a result, close it, open it again. Pass: the banner is shown again (no cookies kept). Pass: no other feature (reading a shared link, research) is affected.
7. **[DEVICE: any phone]** In the window tap a link that opens an app (a "market://" or "intent:" link) or a download. Pass: nothing opens outside the window.

## Other controls

8. **[DEVICE: any phone]** Back, Forward and Reload in the window bar work; the Android back key goes back in the pages first, then closes the window; "Open in your browser" opens the current page in the phone's browser.
9. **[DEVICE: any phone, large text and TalkBack]** The window bar, the question box and the button are reachable by TalkBack and read by their names; at 200% text nothing overlaps; the bottom button clears the gesture bar.
10. **[DEVICE: any phone]** In Settings → About, the privacy policy mentions the search window.
