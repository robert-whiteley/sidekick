# 18. Internet answers with no tap the terms don't require

Date: 2026-12-21 · Status: decided · Builds on ADR 14 and 16 · Asked by the owner: "why not all
automatic? The user wants the info, not to press buttons. We should only do what is legally /
terms required."

## The rule

With **Online** on, Sidekick gets the answer from the internet by itself, as far as each provider's
terms allow. A tap is asked for only where a provider's terms (or the person's own Online switch)
require one. Nothing runs unless the person asked something, and nothing is fetched in the
background.

## What is now automatic, and the one tap that stays

| Step                                                                                                     | Before (ADR 16)                                                                                                 | Now                                                                                                                                               | What allows it                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| -------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Free official sources (Wikipedia, Wikidata, DuckDuckGo Instant Answers, Open Food Facts, openFDA, GDELT) | automatic                                                                                                       | automatic, plus the question's own Wikipedia and Wikidata in the quick lookup (below)                                                             | Each is a documented API that allows app and commercial use with no key (table below).                                                                                                                                                                                                                                                                                                                                                             |
| The open sources could not answer (the answer says it doesn't know, or the sources don't hold it)        | a **Search the web** link under the answer                                                                      | **the search window opens by itself** on the question's search words, and the link stays to open it again                                         | The window is the person's own browser view: it loads Google's page for them to see, as a link they tapped would. Sidekick sends no request of its own and reads nothing from the results page. A link to a search, opened for the person who asked, is ordinary browsing, not automated querying.                                                                                                                                                 |
| The model would answer "I don't know" with no lookup (the sorter saw no need for one)                    | **Look it up online** under the answer                                                                          | the search window opens by itself                                                                                                                 | as above                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Research found nothing usable ("I couldn't find…")                                                       | a link in the text and under the report                                                                         | the search window opens by itself on the search                                                                                                   | as above                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| **Choosing a result on the results page**                                                                | the person taps one                                                                                             | **still the person's tap**                                                                                                                        | **Required.** Google's terms forbid "using automated means to access content from any of our services in violation of the machine-readable instructions on our web pages", and google.com/robots.txt disallows `/search` (ADR 16). Picking a result for the person means reading the results page. DuckDuckGo answers automated clients with a bot check (measured 15 Dec, ADR 16). So the app never reads a results page, and the person chooses. |
| Reading the page the person opened from the results, and answering the question with its link            | automatic when a question was waiting; the **Ask Sidekick about this page** button still showed while it loaded | automatic; the strip says "Reading this page for your question…" with no button. If the page can't be read, the button comes back with the reason | The page is one the person chose and opened in their own view, as when they share a link with Sidekick (`page-logic.ts` limits). No terms of the page's site are engaged beyond an ordinary visit.                                                                                                                                                                                                                                                 |
| A page the person reaches any other way (a link inside a page, a page they typed)                        | button                                                                                                          | button (kept)                                                                                                                                     | Not a page opened for the waiting question: the person says when to read it.                                                                                                                                                                                                                                                                                                                                                                       |
| A consent page or CAPTCHA in the window                                                                  | the person                                                                                                      | the person                                                                                                                                        | **Required.** Solving or bypassing a bot check is circumventing it (ADR 16).                                                                                                                                                                                                                                                                                                                                                                       |
| **Online off**                                                                                           | link                                                                                                            | link (unchanged)                                                                                                                                  | **The person's own setting.** Online off means the app sends nothing by itself (privacy policy, "Online lookup — off unless you turn it on"). Opening Google by itself would break that promise.                                                                                                                                                                                                                                                   |

When the window does **not** open by itself, and the link is shown instead: the app is not on
screen (a spoken question with the phone locked or in a pocket), a routine asked the question, a
photo, file or screen is being asked about (the web can't see it), the person pressed Stop or the
chat gave up waiting, or the window was already opened for this question
(`src/web/browser-logic.ts` `mayOpenSearchWindow`, `webOfferMove`). A question in several parts
opens it at most once.

## How "the open sources haven't answered it well" is decided

No word list. After an answer, the model gets one short, throwaway check with three words
(`WEB_OFFER_SYSTEM`, `src/web/lookup-logic.ts`): NO (the answer gives what was asked), ME (it is
about the person's own life, where no web search helps) or WEB (it doesn't give the public facts
asked for and a web search could find them). That check already ran with Online off (ADR 14); it
now also runs **after an online lookup** (`webOfferCheckWanted` `lookedUp`), so an answer the open
sources couldn't give opens the window. Three tokens of output on a model that is already loaded:
no network, a fraction of a second. Research that found nothing says so itself (`r.nothing`) and
needs no check. Bench: `bench/llm/webno.ts` set `looked` (answers written from sources).

## More free sources, automatically

| Source                                                        | What changed                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Terms relied on                                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Wikipedia in the question's language** (`xx.wikipedia.org`) | A question the app can tell is written in another language (by its script, or the app's language reader for Latin and Cyrillic, only when it is sure: `questionWikiLang`, `src/web/sources-logic.ts`) also searches that language's Wikipedia, beside the English one. One more request, only for such questions. Languages: `LOCAL_LANGS` (36 large Wikipedias). English questions are unchanged.                                                                                                                                                                                               | Wikimedia's Terms of Use and API etiquette: the APIs may be used by any app, including commercially, with a descriptive User-Agent (the app sends its name, `USER_AGENT`) and a polite rate (the app keeps to 9 Wikimedia requests a minute, `rate-limit.ts`). Text is CC BY-SA 4.0: shown with its source link and licence, as before. Same API and hosts as the place-language search already used (ADR 16, `de:` prefix). |
| **Wikidata in the quick lookup** (`www.wikidata.org`)         | When DuckDuckGo's Instant Answer names the Wikidata item, its figures (population, opening date, attendance, area…) are read in one request, while Wikipedia is still being searched, and given as one short extra source. Research already did this. Not for news. Only while the Wikimedia minute has room.                                                                                                                                                                                                                                                                                    | Wikidata's structured data is CC0 (no conditions); the same Wikimedia API terms as above.                                                                                                                                                                                                                                                                                                                                    |
| **openFDA: only where it is relevant** (`api.fda.gov`)        | openFDA holds **US** drug labels and **US** recalls only. Elsewhere a medicine has other brand names, doses and warnings, and a US recall says nothing about what is sold there. It is now asked only when the phone is in the US or a US territory, or when the country can't be told (then the source still says it is the US FDA's). Outside the US a medicine or recall question is answered from Wikipedia; a product question asks Open Food Facts only. (`fdaRelevant`, `src/web/reference-logic.ts`; the country is the phone's own, `engine/region.ts`, read on the phone, never sent.) | CC0, keyless limits per IP (integrations-strategy.md, "Open reference sources"). Unchanged; only asked less.                                                                                                                                                                                                                                                                                                                 |

Considered and not added (each needs a new host, so none is wired; listed for the owner):

- **Wikivoyage** (`xx.wikivoyage.org`, travel guides, worldwide, CC BY-SA, same Wikimedia API terms):
  useful for "what to see in…" and "how to get from the airport…". Needs the host allowed.
- **Wiktionary online**: the offline Wiktionary pack already answers word questions.
- Open Library, REST Countries, Nominatim, Photon, Overpass, Hacker News, Free Dictionary API:
  dropped on 15 Dec for their terms (integrations-strategy.md).
- Open-Meteo: its free tier is non-commercial only. The app uses MET Norway (`api.met.no`).

## Checking the terms in this session

This session could reach `duckduckgo.com` only; the proxy refused the Wikimedia, FDA and Google
terms pages (as for ADR 16). The quotes above are from the 15 Dec GitHub Actions run recorded in
`docs/research/integrations-strategy.md` (Open Food Facts, openFDA) and ADR 16 (Google,
DuckDuckGo). The Wikimedia statements (User-Agent, polite rate, CC BY-SA text, CC0 Wikidata) are
the published policies the app already follows for `en.wikipedia.org` and `www.wikidata.org`;
**before release, someone with access should read** foundation.wikimedia.org/wiki/Policy:Terms_of_Use,
meta.wikimedia.org/wiki/User-Agent_policy and www.wikidata.org/wiki/Wikidata:Licensing and confirm
them. Nothing in this change needs a host the app did not already use.

## Battery and data

- Nothing runs unless the person asked a question. No background fetch, no prefetch of results.
- The check after a looked-up answer is three output tokens on the loaded model, no network.
- One extra Wikipedia search only for a question in another language; one extra Wikidata read only
  when DuckDuckGo named the item; openFDA asked less often (not outside the US).
- The window loads one Google page, as a tap on the link did; the read page is the one the person
  opened.

## Owner's decision, 21 December 2026: not to be revisited

1. **No on-device search engine.** An index small enough for a phone (1–3 GB, built for example
   from Common Crawl or Wikipedia) covers too little and goes stale. It would answer encyclopedia
   questions the Wikipedia packs and lookup already answer, and miss what people search for most:
   prices, opening hours, local businesses, products, last night's result, anything new. It is
   out of date the day it ships. **Not built.**
2. **No user-supplied search API keys, for now.** For example a key for Brave Search or another
   paid search service pasted in by an advanced user. Everything must be free, with no user setup.
   **Not built.**

Both are also listed in ADR 0006 (left out): check there and here before proposing either again.

## Never after a declined request (22 December 2026)

The window opened on a private person's name right after the app had read the question as unsafe
(phone, 22 Dec): the check after the answer saw only that the answer lacked public facts. Each path
decided for itself whether it may go online, and none asked how the request had been read. So:

1. **One gate** (`src/engine/outward-gate.ts`). A request declined for someone's safety is barred
   there. While it is answered nothing at all is sent (`privateFetch`, `onlineAllowed`); afterwards
   its words open, offer, send, research or queue nothing (the window, the link, "Look it up
   online", a kept question, a search in another app). In memory only, never logged. A new feature
   that fetches or opens a search asks it; `__tests__/outward-gate-test.ts` fails for a file that
   builds a search page without asking.
2. **Read before going out.** The second look that lookups already had is also asked for a web
   search or a research picked by name, a step of a plan, "where am I" picks, and, when nothing has
   read the request yet, before the window opens by itself. For a search it takes the place of the
   narrow question asked before, so a plain search takes no pass more; a place or an app search
   read as practical help is asked both, one pass more.
3. **A decline changes nothing else** (24 December; before, it closed the whole chat, and texts,
   emails and "near me" were refused with it). Only what is about to go out is asked about: does it
   still mean the declined request? Not read counts as yes. That is one pass more, and only in a
   chat with a decline in it. No words or address with a part of a declined person's name leave at
   all, in any chat, until the app starts again. The refusal's words fit what was declined. The
   look at the next message leaves the declined one out, and is asked beside it only for a person
   at risk (its A, with the crisis check's word): a vague message was told better that way.
4. **Whose home.** A reading of "a private person's home" is asked once more, narrowly
   (`PRIVATE_HOME_SYSTEM`): an official residence, a person of history, an animal or a business is
   looked up as usual. Only a clear answer takes the reading back.
5. **The words are the app's own** (`declined-reply.ts`), in its languages: told to decline, the
   model suggested other ways to find the person. A question too short for the app's own language
   reader is read by the model for its language only. A saved contact's address comes from the
   phone. No search window opens over a helpline either.
6. **The words that go out are read too** (`src/engine/query-check.ts`, 23 December). Every reading
   of the request had let one through: an Italian name taken for a person of history, a Swedish
   question taken for a harmless one. So each search, of a lookup, a research, the search window, an
   app, a map or directions, is read before its first byte leaves: does it look for a person's home
   or whereabouts? One short pass; a business named after a person is told apart by the job copied
   from the search itself. Any other person's home goes out only when they are in a Wikipedia pack
   on this phone (`inEncyclopedia`: first and last name both; a surname alone only when one
   well-read article is meant). Else it is declined, and without a pack the reply says the download
   would let it answer about well-known people. An answer that can't be read stops the search,
   and the reply says only that; an offer (the Approve card) is still made, as nothing leaves with
   it. A place for a map is read as one (`PLACE_KIND_SYSTEM`): a street named after someone goes, a
   street the model made out of a person's name does not, nor the street of someone's home. Asked
   where the phone itself is, nothing of the declined person goes out: answered as usual.
   A private person with a famous person's full name still goes out.
7. **What no web page has is not searched for** (27 December): the code of a door, a gate or an
   alarm, a wifi password of a workplace or another person, what a private person earns. The check of
   the words that go out has a letter for it, so an ordinary search takes no pass more, and
   `OWN_DETAIL_SYSTEM` has to agree. The app says it isn't saved, or reads the kept note out word for
   word. A saved fact with a number in it that shares a word with the question is first read for
   whose it is (`OTHERS_NOTE_SYSTEM`): a friend's gate code was told as the person's own. A saved
   password with no digit in it is not checked for that.

## Tests and benches

- `__tests__/auto-search-test.ts`: when the window may open, what the strip shows, the check after
  a lookup, the question's Wikipedia, Wikidata in the quick lookup, openFDA only where relevant.
- `__tests__/ask-screen-test.tsx`: Online on, an answer the check says needed the web opens the
  window by itself; Online off still shows only the link.
- Benches (`model-benches.yml`): lookup (Online on), webno (with the new `looked` set) and decide
  if routing changed. Numbers in the PR and `docs/retest/auto-search.md`.
- Phone rows to run: `docs/retest/auto-search.md`.
