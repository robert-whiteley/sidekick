# 16. Web search: a browser window the person drives, and Sidekick reads the page they open

Date: 2026-12-15 · Status: decided · Builds on ADR 14 · Asked by the owner: real web search "the
legitimate way", no paid API, nothing dodgy.

## The question

The background lookup (Wikipedia, Wikidata, DuckDuckGo instant answers, GDELT, weather, feeds) cannot
answer many everyday questions: prices, local things, how-tos, last night's result. Could the app run
a web search itself, the way ChatGPT and Gemini do?

## What was found

| Way to get web results                                    | Result                                                                                                                                                                                                                                                                                                                                                   |
| --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Read Google's results page (plain request, or any other)  | Google's terms (as given to us on 15 Dec 2026, effective 30 Jul 2026) forbid "using automated means to access content from any of our services in violation of the machine-readable instructions on our web pages", and its robots.txt disallows `/search` for all user agents. Software that extracts results from that page breaks both. **Not done.** |
| Read DuckDuckGo's html or lite results page               | Tested on 15 Dec 2026 from a home connection: both endpoints answered a non-browser client with HTTP 202 and the "anomaly" bot-challenge page (no results). That is DuckDuckGo saying automated clients are not welcome. **Not done.**                                                                                                                   |
| The same pages through a hidden browser view              | Gets round the challenge by looking like a person. That is circumventing bot detection, against the spirit of DuckDuckGo's terms and bad for the app's name. **Not built** (it was built for a few hours on this branch and removed).                                                                                                                    |
| Google Programmable Search JSON API, Bing, Brave, SerpAPI | Need a key and are paid beyond a small free quota; a key shipped in an app is shared and runs out. The owner never pays. **No.**                                                                                                                                                                                                                         |
| A visible browser window the person searches in           | The person's own browser makes every request, as when they open Chrome. Sidekick makes none and reads no results page. **Yes.**                                                                                                                                                                                                                          |

Checking the quoted terms: the 202 result is our own measurement. The robots.txt line and the terms
sentence were relayed to this branch from the owner's session; this session could not fetch
`https://www.google.com/robots.txt` (the build environment's proxy refused the host), so the exact line
is **not quoted from the source here**. Before release, someone with access should read
google.com/robots.txt and Google's Terms of Service and confirm the two statements above. The design
does not depend on the exact wording: it never reads the results page.

## Decision

One path, one component (`src/features/browser/BrowserScreen.tsx`, route `/browser`, slides up over
the chat):

1. When a question needs the web beyond what the background lookup found, or the person says "search
   the web for X", the answer offers **Search the web**. It opens the window on the search for the
   question's words (`googleSearchUrl` via `searchUrl`). The setting "Search engine for opened
   searches" named in ADR 14 was removed on 10 Dec (see its update), so the window opens on Google; the
   page detection also knows DuckDuckGo, Bing, Brave, Ecosia, Startpage, Yahoo, Qwant, Kagi and Yandex
   in case the person navigates there.
2. On a **results page** (detected from the engine's results host and path, as a class, never by
   reading the page) nothing is read. A hint says "Tap a result and I will read it for you."
3. When the person **opens a result** (an ordinary page of another site, which they chose), Sidekick
   reads that page's text once it has loaded, with the page reader's own limits (`page-logic.ts`
   `extractPage`, 120,000 characters), and attaches it to the chat with the question they first asked.
   The chat answers from that text with a link to the page, like a shared link. The "Ask Sidekick
   about this page" button stays on any non-results page for a new question, typed in the window.
4. A consent wall or CAPTCHA is dealt with by the person in the window; nothing is read until they open
   a result. Google's `/sorry`, consent and redirect (`/url`) pages are never read.
5. Privacy: the window is a private session (`incognito`, no shared or third-party cookies, no cache,
   history cleared on leaving), loads http(s) addresses on public hosts only, opens no pop-ups, has no
   file access, and can talk to the app only through the one reply to a tap (a one-time code). Nothing
   leaves the phone but what the browser itself requests. The page's text goes to the on-device model
   only. No new host is named in the app's code.

## Is this against Google's terms?

The app does not request, read or parse Google's results page: the person's browser view shows it to
the person, as any browser does. Sidekick reads only the third-party page the person opens afterwards,
as it already does for a link they share. Showing Google in a browser view is ordinary browser use.
Residual risks, to be judged by the owner and the stores: an embedded browser view is a "browser" for
store questionnaires (answered in `docs/store/`), and Google may show consent or CAPTCHA pages more
often in a private session (the person handles them in the window).

## Hybrid with DuckDuckGo?

No. Two engines is two things to keep working. The window's engine is one address; the background
lookup keeps its keyless sources (they are not web search and are unchanged).

## Limits, said plainly

- Quality is the person's own search quality plus one page read on the phone: it will not match
  ChatGPT or Gemini, which read several pages. The answer comes from one page; opening another result
  and tapping the button reads that one too.
- The question is sent by the chat's typed-question path (the one Send uses) with the page attached,
  so the answer starts at once; it is the existing page-attachment answer path. Nothing here was tried on a phone: `docs/retest/feat-in-app-browser-1215.md`.
- The window needs a native rebuild (`react-native-webview` 14.0.1, MIT, the Expo SDK 58 version). A
  JavaScript-only update cannot deliver it.

## Update, 15 Dec 2026: DuckDuckGo's results pages are no longer read

The app also stopped requesting DuckDuckGo's html and lite results pages (`html.duckduckgo.com`,
`lite.duckduckgo.com`) for its own lookups and research. They had been read since 10 Dec; the owner
does not want the app to scrape search engine results pages, the bot check blocks it anyway, and it is
against the spirit of DuckDuckGo's terms. What stays: DuckDuckGo Instant Answers (`api.duckduckgo.com`,
the official API), Wikipedia, Wikidata, the user's SearXNG, GDELT, Open Food Facts, openFDA and the
visible in-app browser. Where research used those pages for links to other sites, it now reads the pages
the remaining sources name, and the answer offers **Search the web** (the visible window) for more.
`__tests__/sources-test.ts` checks that a lookup requests no search engine results page.

## Update, 15 Dec 2026: entry points fixed on the phone

The Pixel 5 retest found no way into the window. An explicit "search the web for …" went to research
and gave a report. Now the fill pass's `browse` flag on research (or `app_search` with app "web")
returns a reply that opens the window at once (`openBrowser`). Every online lookup and research answer
shows **Search the web**, not only a weak one. Open Food Facts and openFDA are asked from the
sorter's "product" word, and a valid typed product
code is looked up rather than sent to the camera. Timeouts the app imposes no longer count as "the
network is unreachable", which had queued a recall question "for when you're back online" while Online
was on. `__tests__/web-search-device-test.ts` and `__tests__/web-search-entry-test.ts` run each
failed phone case through the real pipeline with a fake model.

## Update, 21 Dec 2026: opened by itself

With Online on, the window now opens by itself when the open sources could not answer, and a
result the person opens is read with no button (the button stays for other pages). Choosing the
result stays the person's tap, since the results page is never read. ADR 0018.
