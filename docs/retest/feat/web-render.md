# Retest: pages that need JavaScript (branch `feat/web-render`)

Nothing here was tried on a phone. The Android code compiles against the Android 14 API; the
iPhone code is compiled by CI only. Online must be on. Watch the log:
`adb logcat | grep '\[link\]'` (iPhone: Console, filter `[link]`).

| #   | Do this                                                                                           | Pass when                                                                                                                  |
| --- | ------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| 1   | Paste a link to a page built by scripts (a single-page app: a docs site, a web app's public page) | An answer from the page's text. Log: `[link] rendered: N chars, M ms` then `[link] page, N chars, rendered`                |
| 2   | Paste a Wikipedia article link                                                                    | Answered as before, with no `[link] rendered` line (the hidden browser is used only when the plain read finds too little)  |
| 3   | While step 1 runs, look at the screen and use TalkBack / VoiceOver                                | Nothing new is visible, nothing new is read out, the chat still scrolls and taps work                                      |
| 4   | Paste a link to a site that answers apps with "403" but opens in a browser                        | An answer from the page (it was shown in the hidden browser), or "That site wouldn't let me read the page…"                |
| 5   | Paste a link to a page that asks for the camera, the location or shows a pop-up                   | No permission prompt, no pop-up, no dialog appears                                                                         |
| 6   | Paste a link to a page that starts a file download when opened                                    | Nothing is downloaded (check the Downloads folder / Files)                                                                 |
| 7   | Paste a link to a page that never finishes loading                                                | After about 15 s: an answer from what was there, or "I couldn't find any text on that page."                               |
| 8   | Run step 1 on a site that sets cookies, then open Android Settings › Apps › Sidekick › Storage    | App data does not keep growing with each page; (developer check: `app_webview/Default/Cookies` holds no rows for the site) |
| 9   | Run step 1 twice in a row on a site with a cookie banner                                          | The banner state is not remembered: both loads behave like a first visit                                                   |
| 10  | Run step 1 with the app sent to the background right after sending                                | The answer still arrives (or the plain "couldn't find any text"); no crash                                                 |

Both phones run the same steps. Known difference: on iPhone the private-address block for what a
page loads is by address pattern only (no name lookup), and there is no request count limit.
