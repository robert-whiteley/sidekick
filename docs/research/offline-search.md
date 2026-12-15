# Can a search index live in the app? "Top 100k sites, synced daily", looked at honestly

13 Dec 2026. The owner asked: could an open-source search engine or index sit inside Sidekick, say
the top 100,000 websites indexed and synced daily or hourly, so the app reads web results itself
instead of only handing Google links to the browser?

**Short answer.**

- **Top 100k sites, full text, synced hourly or daily, on a phone: no.** Not storage (that part
  is solvable for a thin index), but bandwidth, freshness, who builds it with no server, and
  copyright. Numbers in section 2.
- **A small, openly licensed, offline index plus live fetches: yes**, and it is mostly built on
  what the repo already does (a CI job builds a SQLite file, GitHub Releases host it, the app
  downloads it on Wi-Fi; `scripts/build-encyclopedia.py`, `.github/workflows/encyclopedia.yml`).
- The app **already reads web pages itself** (`src/web/page.ts`, `render.ts`, deep research over
  Wikipedia, Wikidata, DuckDuckGo instant / HTML / lite, GDELT; see
  [integrations-strategy.md](integrations-strategy.md)). What is missing is not a reader, it is
  **more places to find the right page, and more answers that need no network at all.**

**Evidence base, and its limits.** This session's `WebFetch` could reach only `github.com`,
`raw.githubusercontent.com`, `huggingface.co`, `en.wikipedia.org` and one product site. Common
Crawl, Kiwix, Marginalia, Mwmbl, Mojeek, Brave, Wikimedia and OSM policy pages were **blocked**, so
those facts come from search-result snippets of the vendors' own pages (linked) and are marked
"snippet". Project READMEs and licence files were read directly. Numbers labelled **estimate**
are my arithmetic, not measurements; a step to measure them is in section 6.

## 0. The owner's real goal: search the web and read the results inside the app

Added 13 Dec after the owner clarified that the 100k-site index was only one idea. The goal is:
**the user asks, the app searches, reads the top pages itself and answers, with no hop to a
browser.** Direct answer: **yes, and most of it already works** (`src/web/sources-logic.ts` builds
the DuckDuckGo HTML request (removed 15 Dec 2026, ADR 16), `research.ts` and `deep-research.ts` read result pages, `page.ts`
fetches and extracts a page, `render.ts` renders a JavaScript page in a hidden WebView). The work
left is **resilience** (more than one result source, so one blocked engine is not a dead end),
**reading quality** and **honest fallbacks**, not a new engine.

| Option                                                                                                        | Terms and risk (checked where possible)                                                                                                                                                                                                                                                                                                                                       | Verdict                                                                                                                                                                                |
| ------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **DuckDuckGo HTML and lite pages**, fetched by the phone (in use)                                             | Unofficial endpoints for programs; no published API terms found (search returned nothing on them). Phones are residential, low-volume clients; DuckDuckGo may show a bot check at any time.                                                                                                                                                                                   | **Keep as primary, and plan for it to fail**: detect the bot page and fall through.                                                                                                    |
| **DuckDuckGo Instant Answer API** (`api.duckduckgo.com`, in use)                                              | Official keyless JSON; small answers only                                                                                                                                                                                                                                                                                                                                     | Keep; not a search.                                                                                                                                                                    |
| **Wikipedia / Wikidata / other MediaWiki search APIs** (in use for en)                                        | Official, keyless; descriptive User-Agent required; limits "subject to change" ([Wikimedia, snippet](https://www.mediawiki.org/wiki/Wikimedia_APIs/Access_policy))                                                                                                                                                                                                            | Keep; widen to the user's languages, Wikivoyage, Wiktionary.                                                                                                                           |
| **GDELT DOC 2.0** (in use)                                                                                    | Free, keyless                                                                                                                                                                                                                                                                                                                                                                 | Keep for news.                                                                                                                                                                         |
| **Marginalia**                                                                                                | Public key is shared and rate-limited (503s); metered key for commercial use; the README says "non-commercial share-alike is always free" ([API, snippet](https://about.marginalia-search.com/article/api))                                                                                                                                                                   | **Second source for "small web / explanatory" queries, only after a written OK from the operator**; never ship their key.                                                              |
| **Mwmbl**                                                                                                     | Open, non-profit, keyless API as far as found; moving hosts; index small ([architecture, snippet](https://book.mwmbl.org/page/architecture))                                                                                                                                                                                                                                  | **Third source**, best effort, after reading terms. Low hit rate.                                                                                                                      |
| **Mojeek HTML page or API**                                                                                   | API is paid (from GBP 2 per 1,000); scraping their HTML is outside their API terms (not read)                                                                                                                                                                                                                                                                                 | **No** (paid-API rule; do not scrape).                                                                                                                                                 |
| **Hidden WebView loading Google results**                                                                     | Google's terms bar automated queries without permission (archived terms and a 2026 analysis of the current terms, snippets; not verified against google.com, which is unreachable here); Google shows consent walls and CAPTCHAs ("unusual traffic") to automated patterns, changes its result markup often, and is litigating against scrapers (Google v. SerpApi, snippet). | **No, not hidden and automated.**                                                                                                                                                      |
| **Visible in-app browser tab for Google, with "read this page" and "summarise what I am looking at" buttons** | The _user_ browses and taps; the app reads the page the user is on, like a reader mode. It is not an automated query. Terms for user-driven reading are untested; low volume, one user.                                                                                                                                                                                       | **Acceptable optional fallback** ("Search Google here"), off the main path. The ledger's current "Search Google in your browser" becomes an in-app tab; the user never leaves the app. |
| **Any free keyless general search API**                                                                       | None found that is documented, general and commercial-safe. Vertical keyless APIs exist (Wikipedia family, GDELT, and from memory Stack Exchange, Hacker News Algolia, arXiv, OpenAlex, Internet Archive search; terms **not verified** here).                                                                                                                                | Add verticals only where a question type needs them.                                                                                                                                   |

### Recommended design ("answer from the web without leaving the app")

1. **Plan** (Gemma): turn the request into 1 to 3 search queries and a shape for the answer (fact,
   list, comparison, how-to), as `deep-research` does today.
2. **Search, in this order, stopping when there are 8 to 15 distinct candidate pages:** DuckDuckGo
   HTML, then lite, then Marginalia and Mwmbl (if cleared), plus Wikipedia / GDELT for entities and
   news. Merge by URL, drop duplicates and known junk, keep the engine of origin for the source card.
   If every engine returns a bot page or nothing, say so and offer the in-app Google tab.
3. **Pick** the top 4 to 6 pages with a cheap rank (BM25 on title and snippet plus a domain-quality
   list, then a short Gemma re-rank).
4. **Read** each page on the phone: `page.ts` (plain fetch, no cookies, no referrer); `render.ts`
   only when the page needs JavaScript; extract the readable text (Readability-style), keep about
   1,500 tokens per page. **Fetch politely:** one request per host at a time, a timeout, check the
   host's robots.txt for pages the _app_ chooses to open (pages the user pasted stay exempt, as
   they are the user's own request), and skip pages that return a paywall or consent wall.
5. **Answer** with quotes and numbered source cards (the existing source UI); cached for the
   session; privacy line unchanged: only the search words leave the phone, no identifier.
6. **Never present a guess as a result:** when nothing usable was found, say which searches were
   made (the existing `estimateAfterNothing` behaviour).

**Effort:** S-M. Add the engine-fallback chain and bot-page detection (S), the robots check and
Readability extraction (S-M), Marginalia and Mwmbl adapters once cleared (S each), the in-app
Google tab (M, uses the existing WebView module). **Size:** no storage. **Hosts:**
`api.duckduckgo.com` (have; the html and lite pages were removed on 15 Dec 2026, ADR 16); `*.wikipedia.org`,
`*.wikidata.org` (have for en; add the user's languages); `api.gdeltproject.org` (have); **new:**
the Marginalia API host and `api.mwmbl.org` / `xx.mwmbl.org` (after terms and permission);
`www.google.com` only inside the visible tab; and every result page's own host, fetched the way
`page.ts` fetches a user-shared link today (`__tests__/no-network-test.ts` already allows the
reader files). Offline packs in sections 3 to 4 are an addition, not a prerequisite.

## 1. The candidates

| Option                                                                                        | What it is                                                                                                                                                                                                                                                                                                                                               | Licence (code / data)                                                                                                                                                                                                                      | Size and freshness                                                                                                                                                                                                                                                                                                                                                                                                                                                | Keyless and server-free?                                                                                                   | Verdict for Sidekick                                                                                                                                                                                                                                             |
| --------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Common Crawl** (monthly crawl)                                                              | Open web archive on public cloud storage; columnar URL index; WARC / WAT / WET files                                                                                                                                                                                                                                                                     | Data: no licence, content stays the owners' copyright; distributed under a US fair-use position (Wikipedia summary, [Common Crawl](https://en.wikipedia.org/wiki/Common_Crawl)); respects robots.txt (CCBot). Terms page unreachable here. | 2.1 to 2.2 billion pages and about 355 to 382 TiB uncompressed **per month** in 2026 (Feb 2.1 B / 363 TiB; Apr 2.19 B / 379 TiB; Oct 2.16 B / 371 TiB; snippet of [Common Crawl blog](https://commoncrawl.org/blog/august-2026-crawl-archive-now-available) and [statistics](https://commoncrawl.github.io/cc-crawl-statistics/plots/crawlsize)). Fresh to about 1 month plus publication lag.                                                                    | Free anonymous HTTP range reads; no account. Too big for a phone; usable **in CI** to pick a few hundred thousand records. | **Use as a build input, never on the phone.** Monthly freshness only.                                                                                                                                                                                            |
| **CC-News**                                                                                   | Daily WARC files from news sites found through RSS and news sitemaps ([README](https://raw.githubusercontent.com/commoncrawl/news-crawl/HEAD/README.md): StormCrawler, robots.txt honoured, 1 GB / 24 h WARC rotation)                                                                                                                                   | As above                                                                                                                                                                                                                                   | A third-party text corpus of Aug 2016 to Apr 2026 CC-News is about 1.7 TB on disk (snippet, [HF](https://huggingface.co/datasets/ruggsea/infini-news-corpus)). Daily.                                                                                                                                                                                                                                                                                             | Same                                                                                                                       | Only as a CI input for a headline index; the phone can read the **publishers' own feeds** more cheaply (section 4). Some sites now disallow CCBot, so coverage shrinks (one list post, snippet).                                                                 |
| **Kiwix / ZIM**                                                                               | Offline copies of Wikipedia, Wikivoyage, Wiktionary, Stack Exchange, Gutenberg; ZIM is an open container format                                                                                                                                                                                                                                          | libzim **GPL-2.0**, libkiwix and kiwix-android **GPL-3.0** (COPYING files read). Content mostly CC BY-SA; ZIM files are redistributable.                                                                                                   | English Wikipedia: "mini" (intros and infoboxes) about 12 GB, no-pictures about 46 GB, with pictures about 89 to 119 GB; figures from Kiwix's own blog and FAQ, old (2022) and inconsistent ([Kiwix blog](https://hub.kiwix.org/weblog/2022/10/what-is-the-size-of-wikipedia/), [FAQ](https://www.kiwix.org/faq/)). Stack Exchange, Wikivoyage, Wiktionary, Gutenberg sizes not obtainable this session (download.kiwix.org blocked). Updated a few times a year. | Yes (plain downloads).                                                                                                     | **Do not link the GPL libraries into an Apache-2.0 app.** Reuse the idea, not the code: build our own SQLite pack (section 4, Tier 1). The ZIM format itself is open (zstd clusters), so a read-only reader of our own is possible but gains little over SQLite. |
| **Marginalia Search**                                                                         | Open-source search engine for the small, text-rich web; public API                                                                                                                                                                                                                                                                                       | Code **AGPL-3.0** (parts MIT); needs a large-RAM server to run ([README](https://raw.githubusercontent.com/MarginaliaSearch/MarginaliaSearch/HEAD/README.md))                                                                              | API: a shared "public" key for development, often rate-limited (HTTP 503); a metered commercial key via a Polar subscription; other terms by email ([API docs, snippet](https://about.marginalia-search.com/article/api)). The README's own words: "non-commercial share-alike is always free", commercial API licences planned.                                                                                                                                  | Public key is keyless but shared; a key shipped in an app would be one shared bucket for every user.                       | **Optional extra live source** at most, never a dependency; asking Marginalia's operator for a written OK is the clean route. Do not ship their key. Cannot embed the engine (AGPL, server).                                                                     |
| **Mwmbl**                                                                                     | Non-profit, community-ranked open index, volunteer crawlers                                                                                                                                                                                                                                                                                              | **AGPL-3.0** ([README](https://raw.githubusercontent.com/mwmbl/mwmbl/HEAD/README.md), LICENSE read)                                                                                                                                        | Index "much smaller than commercial engines" (README). API moving from `api.mwmbl.org` to country hosts `xx.mwmbl.org/api/v1/` ([architecture page, snippet](https://book.mwmbl.org/page/architecture)). Endpoint shape and limits **not verified**.                                                                                                                                                                                                              | Appears keyless; terms unknown                                                                                             | **Candidate live source** after reading its terms and testing coverage; low expected hit rate. Cannot embed (AGPL, server).                                                                                                                                      |
| **YaCy**                                                                                      | Java P2P search server and crawler                                                                                                                                                                                                                                                                                                                       | **GPL** (Java; README read)                                                                                                                                                                                                                | Index lives on volunteers' peers; freshness and uptime vary by peer.                                                                                                                                                                                                                                                                                                                                                                                              | Keyless, but every query goes to strangers' machines                                                                       | **No.** A privacy and reliability regression, GPL server, and not embeddable on a phone.                                                                                                                                                                         |
| **Stract**                                                                                    | Open-source engine with its own index and crawler, hosted at stract.com                                                                                                                                                                                                                                                                                  | **AGPL-3.0** (LICENSE.md read); hosted API docs exist                                                                                                                                                                                      | Hosted service; limits and terms not read (stract.com blocked)                                                                                                                                                                                                                                                                                                                                                                                                    | Unknown                                                                                                                    | **Not usable as a dependency**; watch only.                                                                                                                                                                                                                      |
| **Mojeek API**                                                                                | Independent UK index; paid API                                                                                                                                                                                                                                                                                                                           | Proprietary                                                                                                                                                                                                                                | £2 per 1,000 requests (Startup) and £3 (Business), with daily caps; Enterprise by quote ([Mojeek, snippet](https://www.mojeek.com/services/search/web-search-api/)).                                                                                                                                                                                                                                                                                              | Needs a key and payment                                                                                                    | **Out by the paid-API rule.**                                                                                                                                                                                                                                    |
| **Brave Search API**                                                                          | Independent index; API                                                                                                                                                                                                                                                                                                                                   | Proprietary                                                                                                                                                                                                                                | Third-party price trackers disagree: no free tier since 2026, about US$4 to 5 per 1,000 queries, or a US$5 monthly credit that needs a card ([CostBench](https://www.costbench.com/software/ai-search-apis/brave-search-api/), [Activepieces](https://www.activepieces.com/blog/brave-search-api-pricing-plans-limits-cost-2026))                                                                                                                                 | Key and card                                                                                                               | **Out.**                                                                                                                                                                                                                                                         |
| **Bing Search API**                                                                           | Microsoft                                                                                                                                                                                                                                                                                                                                                | Proprietary                                                                                                                                                                                                                                | I recall Microsoft retired the Bing Search APIs in Aug 2025, but **no source in this session confirmed it**; a pricing page exists in results.                                                                                                                                                                                                                                                                                                                    | Key and money                                                                                                              | **Out.**                                                                                                                                                                                                                                                         |
| **SearXNG**                                                                                   | Meta-search aggregator                                                                                                                                                                                                                                                                                                                                   | **AGPL-3.0** (LICENSE read)                                                                                                                                                                                                                | Not an index: forwards your query to Google, Bing and others; public instances are rate-limited and often block bots                                                                                                                                                                                                                                                                                                                                              | Needs a server                                                                                                             | **Not for the owner to host (rule).** The app already accepts a **user-supplied** SearXNG address (`searx` option in `src/web/lookup.ts`, same pattern as the Home Assistant box); keep that, off by default.                                                    |
| **Precomputed embedding indexes**                                                             | Wikipedia passages already embedded, e.g. Cohere multilingual v3 int8 and binary (2023-11), 100M to 1B-row bracket, shards of 133 to 142 MB; Mixedbread 41 M passages (snippets, [HF Cohere](https://huggingface.co/datasets/Cohere/wikipedia-2023-11-embed-multilingual-v3-int8-binary), [HF blog](https://huggingface.co/blog/embedding-quantization)) | Wikipedia text CC BY-SA 4.0; vectors from a vendor model (check the model licence)                                                                                                                                                         | A 1024-d vector is 128 bytes as a binary code (32 times smaller); 41 M passages are about 5 GB as binary codes alone (my arithmetic). 2023 snapshot, stale.                                                                                                                                                                                                                                                                                                       | Download only                                                                                                              | **Wrong embedder.** Vectors only match queries embedded with the _same_ model, and Sidekick embeds with EmbeddingGemma 2, so build our own vectors in CI. The idea (binary or int8 vectors plus a re-rank) is right.                                             |
| **RSS / Atom news**                                                                           | Publishers' own syndication feeds                                                                                                                                                                                                                                                                                                                        | Feed items are published for syndication: title, summary, link                                                                                                                                                                             | Real-time (pull each feed). Kilobytes per feed.                                                                                                                                                                                                                                                                                                                                                                                                                   | Keyless, direct from the publisher, no middleman                                                                           | **Yes, as the freshness layer** for news and blogs.                                                                                                                                                                                                              |
| **Hybrid: small on-device index of high-value domains, plus live fetch from keyless engines** | Sections 3 and 4                                                                                                                                                                                                                                                                                                                                         | Only openly licensed or public-sector sources are stored                                                                                                                                                                                   | A few hundred MB to a few GB                                                                                                                                                                                                                                                                                                                                                                                                                                      | Yes                                                                                                                        | **Recommended.**                                                                                                                                                                                                                                                 |

## 2. Is "top 100k sites indexed and synced" feasible on a phone? Direct answer

Assume the list comes from a free ranking (Tranco: a research-oriented top-1M list, the
[site](https://tranco-list.eu/) says it combines several rankings and now includes Chrome UX
and Cloudflare Radar; its redistribution licence was **not** found). Costs below are my
**estimates**.

| What is stored per site                       | Pages                        | Phone storage                                                                                                    | Verdict                                                                                                                                                            |
| --------------------------------------------- | ---------------------------- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Home page: title, description, 300 chars, URL | 100 k                        | about 50 MB text, about 90 MB with 384-d int8 vectors                                                            | **Feasible**, but not useful: a home page rarely answers a question                                                                                                |
| 20 pages per site, title plus first 1 KB      | 2 M                          | about 2 GB raw, about 0.8 GB compressed, plus about 1 GB FTS5 index, plus 0.8 GB int8 vectors (or 0.1 GB binary) | **Feasible on a 6 GB+ phone as an optional multi-GB pack**, search in tens of ms. But a lead paragraph is thin and 20 pages per site cannot cover what people ask. |
| Full text, all pages of the 100k sites        | tens to hundreds of millions | hundreds of GB                                                                                                   | **Impossible** on a phone, and the sites with the most pages (encyclopedias, forums, shops) dominate                                                               |

Then the four blockers, none of them storage:

1. **Bandwidth and the owner's rule of no servers.** A 2 M-page index changing 5% a day is about
   100,000 changed pages, about 100 MB a day per user, 3 GB a month. For 10,000 users that is
   1 TB a day, served from GitHub Releases or Hugging Face because the owner runs no server.
   Those hosts are not a CDN contract; a popular app turns the owner's free hosting into
   somebody else's bill and an account suspension risk. **Weekly deltas of 10 to 30 MB, not
   hourly, is the realistic ceiling.** Hourly has no honest meaning for a downloaded index.
2. **Freshness.** Common Crawl, the only free source big enough to pick 2 M pages from, is
   monthly. Self-crawling 100k sites daily from CI means running a crawler: GitHub Actions has
   job-time and disk limits, and its terms restrict uses unrelated to building and publishing the
   project (read the current terms before trying); the other free compute is the owner's own
   machine. Truly fresh content (news, scores, prices) is **better fetched live** by the phone from
   the publisher's feed or the page itself.
3. **Copyright and robots.** Common Crawl honours robots.txt, and a growing number of sites
   disallow CCBot (one mailing-list report, snippet). Storing and shipping extracts of
   other people's pages to every user is a copyright question, not a technical one. Search engines
   rely on short snippets, indexing and caching norms and, in places, specific laws; an app that
   ships page text to many devices is closer to a **dataset redistributor**. In the EU, the
   commercial text-and-data-mining exception requires honouring a machine-readable opt-out. This
   note is not legal advice. The safe lane: store **only** text that is openly licensed (Wikipedia
   and sister projects, Stack Exchange, MDN, public-sector sites under open government
   licences) plus bare facts (title, URL, a short snippet) for the rest, and link out. A phone
   that **fetches a page the user asked about** is a user agent doing what a browser does; the app
   already does this with no cookies, no referrer and a fixed User-Agent (`src/web/net.ts`).
4. **Quality.** A lexical index of lead paragraphs of popular sites answers "what is X" (already
   answered by Wikipedia) and misses long-tail questions, which is exactly where web search earns
   its keep. Gemma 4 E2B re-ranking over 50 candidates helps, but it cannot find a page that is
   not in the index.

**Verdict:** a general "mini Google" on the phone is neither feasible nor wise. What is feasible
and worth having is a **tiered system**: offline reference packs, a curated open-licensed index,
and live fetch, below.

## 3. What a good design looks like

```
question
  |-- 0. Answer from the model alone (already)
  |-- 1. Reference packs, offline: Wikipedia, dictionary, travel, how-to (SQLite, BM25 + vectors)
  |-- 2. Curated open-licensed index, offline: docs, health, government, Q&A (same engine)
  |-- 3. Live, keyless, when Online lookup is on:
  |      Wikipedia/Wikidata APIs, DuckDuckGo IA/HTML/lite, GDELT (today)
  |      + publisher RSS/Atom feeds (news, blogs the user follows)
  |      + optional extra engines (Mwmbl, Marginalia) once terms are checked
  |-- 4. Read the chosen pages ON the phone (page.ts), re-rank and answer with Gemma, cite sources
  `-- 5. Last resort: "Search Google in your browser" (today)
```

Why this shape: tiers 1 and 2 answer without network and without telling anyone the question;
tier 3 covers fresh and long-tail needs; tier 4 is the "reads results itself" the owner wants and
needs no index at all; tier 5 stays honest.

## 4. Recommendation, in phases

**Phase 0 (this week, no new hosts): measure.** Run `scripts/build-encyclopedia.py` unchanged on
the English Wikipedia dataset (it already caps each opening at 1,200 characters) and record the
SQLite size, the build time in CI and the FTS5 query time on a Pixel 5. This replaces my
estimate (about 4 to 6 GB for roughly 6.9 M English articles) with a number, and tells us whether
to cap at the top 1 M articles by page views.

**Phase 1 (M): reference packs, offline.** Same pipeline as today, one pack per source, each a
GitHub pre-release the app downloads on Wi-Fi when the user picks it:

- English Wikipedia, "top 1 M by page views" (estimate 0.6 to 1 GB) and, optionally, the full set
  of leads (estimate 4 to 6 GB, behind an "expert" switch). Other languages by the user's
  language packs.
- Wikivoyage (travel), Wiktionary (dictionary; see [oss-capabilities.md](oss-capabilities.md)),
  Stack Exchange selected sites (CC BY-SA 4.0 with attribution: Ask Ubuntu, Super User, Cooking,
  Travel, Personal Finance, Home Improvement), Project Gutenberg metadata. All text kept with its
  licence and a link, and shown with attribution.
- Build **our own** SQLite and FTS5 files. Do **not** link libzim or libkiwix (GPL), and do not
  ship Kiwix's ZIMs through our servers (we have none); linking out to Kiwix's library is fine
  for users who want the full thing.
- Add **int8 or binary vectors** from the on-device EmbeddingGemma 2 for the same rows (hybrid
  BM25 plus vector), so "that film where the guy forgets everything" works. Vectors cost 48 to
  384 bytes a row.

**Phase 2 (M): a curated, openly licensed "reference web" index.** 1,000 to 3,000 domains chosen
for being useful and reusable: public-health and government sites under open government licences
(NHS, CDC, NIH, GOV.UK), MDN and language docs, the Arch wiki, OpenStreetMap wiki, Khan-style
open textbooks, Wikimedia sister projects. Picked from Common Crawl's index in CI (HTTP range
reads of only those records, no new crawl), cleaned, chunked to about 500 characters, headings kept,
robots and `noindex` honoured, domains that disallow CCBot dropped, and a licence field per domain.
Target 200 to 500 MB, **rebuilt monthly, weekly delta packs optional.** This is the honest version
of "top sites indexed and synced". It is the only part with legal homework: have the domain list
reviewed before shipping, and keep a takedown route (a domain list the app re-reads from the
repo).

**Phase 3 (S-M): fresh and long-tail, live and keyless.**

- Publisher **RSS / Atom**: the user follows topics or sites; the phone polls their feeds with
  conditional GET (`if-modified-since` and `if-none-match` are already allowed headers in
  `net.ts`); headlines plus summaries cached for offline reading. No middleman, no account.
- GDELT stays the news discovery source (already used).
- Evaluate **Mwmbl** and **Marginalia** as extra live sources behind the existing Online lookup
  switch: read their terms, ask permission, respect rate limits, treat as best-effort. Never
  embed a shared key.
- Keep the user's own SearXNG address option.

**Phase 4 (later, only if the numbers justify it): vector retrieval over the packs with
re-ranking by Gemma.** Do not build before the Phase 0 numbers.

**What not to do:** host anything; buy any API; ship Common Crawl slices of arbitrary sites; link
GPL or AGPL code; hourly sync.

### New network hosts the owner would need to allow

Today's allowed files are in `__tests__/no-network-test.ts`; every host below needs an owner
decision and a test update.

| Host                                                                                      | For                                                           | Phase                    | Notes                                                                                                                                                                                                                                                                      |
| ----------------------------------------------------------------------------------------- | ------------------------------------------------------------- | ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `github.com` and the release asset host it redirects to (`objects.githubusercontent.com`) | Pack downloads (already used for models and the encyclopedia) | 1, 2                     | 2 GiB per release asset: split big packs into parts. Build in CI.                                                                                                                                                                                                          |
| `data.commoncrawl.org` (CI only)                                                          | Reading selected records                                      | 2                        | Build-time only; **not** an app host.                                                                                                                                                                                                                                      |
| `*.wikipedia.org` `*.wikidata.org` `*.wikimedia.org` (already in use for `en`)            | Other-language leads, Wikidata                                | 1, 3                     | Wikimedia requires a descriptive User-Agent, and its 2026 rate limits are "subject to experimentation" ([Wikimedia, snippet](https://www.mediawiki.org/wiki/Wikimedia_APIs/Access_policy)); the app already sends one. Pageview dumps (`dumps.wikimedia.org`) are CI-only. |
| Publisher feed hosts, per user                                                            | RSS / Atom                                                    | 3                        | User-chosen; same pattern as `page.ts` (only addresses the user gave).                                                                                                                                                                                                     |
| `api.mwmbl.org` (moving to `xx.mwmbl.org`)                                                | Optional live engine                                          | 3, only after terms read | Unverified.                                                                                                                                                                                                                                                                |
| Marginalia API host                                                                       | Optional live engine                                          | 3, only with permission  | Public key shared and rate-limited.                                                                                                                                                                                                                                        |
| `dumps.wikimedia.org`, `kaikki.org`, `archive.org` (Gutenberg)                            | CI build inputs                                               | 1                        | CI only.                                                                                                                                                                                                                                                                   |

No host is needed on the phone for Phase 0. No host receives a user's identifier: every request
goes through `net.ts` (no cookies, no referrer, one User-Agent for all phones).

## 5. Risks and open questions for the owner

1. **Legal review** of the Phase 2 domain list and snippets before any release.
2. **Hosting load:** a 1 GB pack times 10,000 downloads is 10 TB from GitHub; decide whether
   Hugging Face (reachable and already used for models) is the better host for big packs.
3. **Size on the phone:** the app already asks for several GB of models. Packs must be
   per-user opt-in, cancellable and listed in Settings with their sizes (the "storage" feature
   exists).
4. **Answer quality bar:** tiers 1 and 2 must beat "the model's labelled estimate" on the h2h
   web tasks (`bench/h2h`) or they are not worth the bytes. Run that benchmark with the Phase 0
   pack first.

## 6. Facts still to verify (blocked in this session)

Kiwix per-pack sizes for Stack Exchange, Wikivoyage, Wiktionary, Gutenberg and today's
English Wikipedia files; Common Crawl's terms of use page; Mwmbl API endpoint and limits;
Marginalia's current terms; Stract API terms; Tranco's licence; Overture and OSM sizes for
[oss-capabilities.md](oss-capabilities.md). Re-run once the hosts are allowed.

## Sources

Read directly: READMEs and licence files of
[Marginalia](https://raw.githubusercontent.com/MarginaliaSearch/MarginaliaSearch/HEAD/README.md),
[Mwmbl](https://raw.githubusercontent.com/mwmbl/mwmbl/HEAD/README.md),
[YaCy](https://raw.githubusercontent.com/yacy/yacy_search_server/HEAD/README.md),
[Stract](https://raw.githubusercontent.com/StractOrg/stract/HEAD/README.md),
[Common Crawl news-crawl](https://raw.githubusercontent.com/commoncrawl/news-crawl/HEAD/README.md),
[cc-index-table](https://raw.githubusercontent.com/commoncrawl/cc-index-table/HEAD/README.md),
libzim, libkiwix, kiwix-android, SearXNG (licences). Search snippets (page not opened): Common
Crawl, Kiwix, Mojeek, Brave, Marginalia API, Wikimedia policy, Tranco, Cohere and Mixedbread
embeddings, linked inline. The repo's own files: `scripts/build-encyclopedia.py`,
`.github/workflows/encyclopedia.yml`, `src/web/*.ts`, `__tests__/no-network-test.ts`.
