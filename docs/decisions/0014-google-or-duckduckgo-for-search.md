# 14. Searching: why DuckDuckGo inside the app, and Google when you ask for a search

Date: 2026-12-06 · Status: decided · Asked by the owner: "Why does the app use DuckDuckGo? The best
search is probably Google. And for a train in a photo, open a Google reverse image search."

## Why DuckDuckGo is in the app at all (ADR 5 and 6)

Online lookup runs by itself in the background while an answer is being written: it asks a source
for a short fact and gives that to the model with the sources. For that the app needs a source that

- is **free with no key and no account** (the owner pays for nothing, and an app cannot ship a key);
- may be **called by an app** and read by a program (its terms allow it);
- takes **only a few search words**, with no cookies, identifiers or referrer.

DuckDuckGo's Instant Answers (`api.duckduckgo.com`, JSON) fits. It was never chosen because it is the
best search: it returns a short abstract for well-known topics and nothing for most questions, so
Wikipedia (also free and keyless) carries most answers, and DuckDuckGo adds a few. The "Search the
web in your browser" link used DuckDuckGo only because it was the same family of source.

## Why Google cannot be the in-app source

| Option                                                      | Result                                                                                                                                                        |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Read Google's results page from the app                     | Against Google's terms (no automated queries or scraping). Google also answers automated requests with a CAPTCHA, so it would break.                          |
| Google Programmable Search JSON API                         | Needs an API key, and is free for only 100 queries a day, then billed. A key shipped in an app is shared by every user and runs out. Owner never pays, so no. |
| Drive Google through an AccessibilityService or the browser | Against Google's terms and Google Play policy (ADR 6).                                                                                                        |
| Ask the user to sign in to Google for search                | There is no Google search scope for apps.                                                                                                                     |

So the in-app background lookup stays as it is (Wikipedia, DuckDuckGo Instant Answers, GDELT, the
user's own SearXNG), and `__tests__/no-network-test.ts` still allows no new host.

## What changes: Google when the user asks, in Google's own app or page

The browser, not Sidekick, makes the request, so none of the above applies:

1. **A search the user asks for opens in the engine they choose.** New setting "Search engine for
   opened searches" (Settings, Privacy and online): **Google (default)**, DuckDuckGo or Bing. It is used
   by "search the web for X" (the `app_search` tool, app `web`) and by the "Search the web in your
   browser" link. "Search Google for X" (app `google`) always opens Google. Only the search words are in
   the link, and only when the user asked or tapped. It does not touch Online lookup.
2. **A photo question about a particular thing opens Google Lens, after a card.** "What train is this?"
   with a photo: the model picks `lens_search` (offered only while a photo is attached) instead of
   guessing. The chat shows a card with the photo and says Google Lens; **nothing leaves the phone until
   Search with Google Lens is tapped.** The card never counts down, never reads back, and a spoken
   "yes" does not send it. Then the photo goes to the Google app or Google's Lens page through the share
   sheet; if there is no share sheet, `lens.google.com/upload` opens in the browser to pick it there.
   This is a hand-off to the user's own app, like a message to WhatsApp: Sidekick sees no result.

## Where the model should look instead of guessing

The model decides from the tool descriptions, with no word lists:

- `lookup` (Online lookup on): facts that change or that the model may not know: prices, scores, recent
  events, opening hours, a name or term it does not know.
- `app_search` (any time, no Online lookup needed): "search Google / the web" opens the results page.
- `lens_search` (photo attached): a particular real thing to name (which train, plant, tree, product,
  landmark, logo, organisation).
- Describing, reading or editing the photo stays an ordinary answer or `edit_photo`.

Bench cases for each are in `bench/answers/decide-cases.ts` and `src/engine/photo-edit-bench.ts`.

## Limits, said plainly

- **Android:** the share sheet lists the Google app / Lens only if the phone offers it there. A direct
  hand-off to Lens's own screen (an intent addressed to the Google app) is not built: it cannot be
  tested here and Google does not document one.
- **iPhone:** the share sheet shows the Google app only if it offers an image share; otherwise the
  browser page opens and the photo is chosen there from the photo library.
- Nothing here was tried on a real phone. See `docs/retest/feat-google-lookups.md`.
- The card is the app's existing action card (`DraftCard`). When the shared approval cards of
  `feat/int-core` land, it can move onto them.

## Update, 10 December 2026

The search-engine setting is gone: opened searches are always Google. The in-app lookup sources stay invisible to the user.
