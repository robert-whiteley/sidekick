# General-purpose capabilities from open-source, on-device and keyless sources

13 Dec 2026. What real functionality Sidekick could add using only open-source code, on-device
models and free keyless data, ranked. **Scope set by the owner on 13 Dec:** general-purpose
only (offline maps and routing, offline translation, live general information); **no
specialist datasets** (no barcode or product databases, no bird or plant ID, no health or
nutrition datasets, no per-city transit feeds), because they are not worth the storage. Earlier
drafts of this file covered those; they are dropped. Companion to
[competitor-features-2026.md](competitor-features-2026.md) and [offline-search.md](offline-search.md).

**Already in the app (so not proposed):** OCR (PaddleOCR PP-OCRv6, Apache-2.0), scan to PDF,
translation with Gemma 4 E2B (Bergamot measured and held back, ADR 0006), interpreter, speech
in and out, photo search, background removal, erase, upscaling, picture generation, Simple English
Wikipedia pack, ECB exchange rates, met.no weather, sums / dates / unit conversions, Home Assistant,
calendar, contacts, files, GDELT news, Wikipedia and Wikidata live lookups. **Declined by the
owner:** Accessibility service, safety and health features, custom instructions, study mode.

**Rules.** No owner server, no telemetry, no account, no paid API; licences safe for an Apache-2.0
app (no GPL, AGPL or non-commercial code or weights inside the app; a separate app the user
installs is fine). ODbL / CC BY-SA data is fine with attribution; a map or place pack we derive
and ship is itself ODbL. Not legal advice.

**Evidence limits.** `WebFetch` reached only GitHub, Hugging Face and Wikipedia. Licence files and
READMEs were read (marked "read"); vendor pages were not (marked "snippet" = search-result text).
Sizes marked `~` are from memory or my estimate; verify before planning (list at the end).

## 1. Ranked build list

Effort: S under 3 days, M about a week, L several weeks. Size = what the phone stores. "Hosts" =
app-side network hosts the owner must allow (new ones in bold). Every live feed goes through
`src/web/net.ts` (no cookies, no referrer, one User-Agent) and sits behind the Online lookup switch.

| Rank | Capability                                                                                                                                                                                           | Value | Effort         | Size                                                                                                                                                         | Licence                                                                                                                                                                                                                                                                                                                                                                            | Hosts                                                                                                                                                           |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | **News hub**: headlines on request and in "catch me up", from publisher RSS / Atom feeds the user follows, GDELT, and Wikipedia's current-events portal                                              | H     | S-M            | KBs per feed, cache under 10 MB                                                                                                                              | Feeds are published for syndication (title, summary, link, show source); GDELT free; Wikipedia CC BY-SA                                                                                                                                                                                                                                                                            | **user-chosen feed hosts**; `api.gdeltproject.org`, `en.wikipedia.org` (have)                                                                                   |
| 2    | **What is trending**: Wikipedia top articles of yesterday per language, and Google Trends "Trending now" per country as an optional second source                                                    | M-H   | S              | KBs                                                                                                                                                          | Wikimedia analytics data CC0 ([API docs, snippet](https://doc.wikimedia.org/generated-data-platform/aqs/analytics-api/documentation/getting-started.html)); Google Trends feed terms **not read**, unofficial feed path from a third-party directory (snippet), treat as best effort                                                                                               | `wikimedia.org` (REST `metrics/pageviews/top/{project}/all-access/{y}/{m}/{d}`, keyless per snippet); optional **`trends.google.com`** (`/trending/rss?geo=XX`) |
| 3    | **Offline translation packs** (Bergamot, about 10 times faster than Gemma, 130 to 360 ms a turn) for the top language pairs; Gemma stays for the rest                                                | H     | L              | about 40 MB per direction (BENCH.md, ADR 0006)                                                                                                               | bergamot-translator MPL-2.0 (read); Mozilla models, confirm per model                                                                                                                                                                                                                                                                                                              | `github.com` / HF (pack download, have)                                                                                                                         |
| 4    | **Offline maps and routing**: step 1 hand-off to an installed offline map app (CoMaps, Organic Maps, OsmAnd) with `geo:` and the app's own intents; step 2 own routing with Valhalla on region tiles | H     | S now, L later | step 1 none; step 2 region maps about 180 to 480 MB each (CoMaps examples, [OSM diary, snippet](https://api.openstreetmap.org/user/SeverinGeo/diary/408690)) | Valhalla MIT (COPYING read); GraphHopper Apache-2.0 (read); Organic Maps Apache-2.0 (read); OsmAnd GPL (separate app only); OSM data ODbL                                                                                                                                                                                                                                          | pack download only (`github.com`)                                                                                                                               |
| 5    | **Offline places and geocoding**: "where is X", "cafes near me", distances, opening hours, from GeoNames cities plus per-country Overture / OSM packs                                                | H     | M              | cities pack about 2 to 10 MB `~`; thin country POI pack 20 to 200 MB `~`                                                                                     | GeoNames CC BY 4.0; Overture Places CDLA-Permissive-2.0 plus Apache-2.0 for Foursquare rows ([Overture, snippet](https://docs.overturemaps.org/guides/places)); OSM ODbL. **Do not use public Nominatim as the main path: its policy caps the whole app at about 1 request a second across all users** ([OSMF, snippet](https://operations.osmfoundation.org/policies/nominatim/)) | pack download only                                                                                                                                              |
| 6    | **Code and maths sandbox** (QuickJS): exact answers, tables, CSV, regex, "run this and show the result"                                                                                              | H     | M              | about 1 MB (snippet)                                                                                                                                         | QuickJS MIT (read)                                                                                                                                                                                                                                                                                                                                                                 | none                                                                                                                                                            |
| 7    | **Dictionary and thesaurus pack** (definitions, etymology, IPA, synonyms), per language                                                                                                              | H     | S-M            | 100 to 300 MB for English `~`, trim senses to shrink                                                                                                         | Wiktionary CC BY-SA; build from the Wikimedia dump in CI (Wiktextract output licence unconfirmed)                                                                                                                                                                                                                                                                                  | pack download only                                                                                                                                              |
| 8    | **Severe-weather and quake alerts for where I am**: US National Weather Service alerts, EU MeteoAlarm, USGS earthquake feed; met.no already used for forecast                                        | M     | S-M            | KBs                                                                                                                                                          | NWS and USGS are US government (public domain, `~`, verify); MeteoAlarm terms **not read**; Open-Meteo's free tier is **non-commercial only** ([terms, snippet](https://open-meteo.com/en/terms)), so do not rely on it                                                                                                                                                            | **`api.weather.gov`**, **`earthquake.usgs.gov`**, MeteoAlarm host (verify), `api.met.no` (have). No keyless global alert source found.                          |
| 9    | **Public holidays, time zones, sun and moon, week numbers, working-day maths**, offline                                                                                                              | M     | S              | under 1 MB                                                                                                                                                   | MIT or ISC libraries `~`                                                                                                                                                                                                                                                                                                                                                           | none (optional live: Nager.Date, unverified)                                                                                                                    |
| 10   | **IMAP / SMTP mail** with the user's own account (read, search, summarise, draft)                                                                                                                    | H     | M-L            | few MB                                                                                                                                                       | Android: Angus Mail (EPL / BSD-3 EDL, `~`); iOS: swift-nio-imap (Apache-2.0, `~`)                                                                                                                                                                                                                                                                                                  | the user's own mail host (typed by the user, like the Home Assistant box)                                                                                       |
| 11   | **Recipe and article cards from any link**: parse schema.org JSON-LD, scale servings, shopping list, readable view                                                                                   | M     | S              | none                                                                                                                                                         | our code over pages the user gave                                                                                                                                                                                                                                                                                                                                                  | the page's host (user-given only, have)                                                                                                                         |
| 12   | **"On this day" and current-events feed** on request                                                                                                                                                 | L-M   | S              | KBs                                                                                                                                                          | Wikipedia CC BY-SA                                                                                                                                                                                                                                                                                                                                                                 | `en.wikipedia.org` (have)                                                                                                                                       |
| 13   | Sports scores                                                                                                                                                                                        | M     | -              | -                                                                                                                                                            | **No keyless, documented, commercial-safe API verified.** Undocumented ESPN endpoints break terms and often. Use web reading ([offline-search.md](offline-search.md)) for scores instead.                                                                                                                                                                                          | -                                                                                                                                                               |

**Top 10 for implementation agents, in order:** 1 news hub; 2 trending; 3 Bergamot translation
packs; 4 offline maps (hand-off now, Valhalla later); 5 places and geocoding packs; 6 QuickJS
sandbox; 7 dictionary pack; 8 alerts (NWS, USGS, MeteoAlarm); 9 holidays and time maths;
10 IMAP. Items 11 and 12 are small add-ons.

## 2. Notes per item

**1 News hub.** The user says "what's in the news" or follows sites in Settings; the phone polls
each feed with conditional GET (`if-modified-since` and `if-none-match` are already allowed
headers in `net.ts`) at most every 30 minutes when the app is open or on Wi-Fi. Items show
title, source, time, link; "summarise" fetches the article with `page.ts`. GDELT DOC 2.0 stays
the discovery source for topics (already used by deep research). Wikipedia's Current events portal
and "In the news" box are a free, neutral world digest (the portal lists daily events with
links to background articles, snippet). No account, no middleman.

**2 Trending.** The Wikimedia top-viewed-articles endpoint is public and keyless (snippet); a
request names the project and day. Show the top 25 minus special pages, per the user's language,
with one-line descriptions. Google Trends offers RSS export refreshed about every 10 minutes
(Google's own support page, snippet), per-country feed path from a third-party directory; its
terms were not read and the path may change, so make it optional and fall back to Wikipedia.

**3 Offline translation.** ADR 0006 and BENCH.md already contain the measurement: chrF about equal to
Gemma except one reversed medical sentence in Japanese, about 10 times faster, needs a native
engine on both phones. Recommendation: ship for the 8 to 10 most-used pairs as opt-in packs; keep
Gemma for the rest and for anything where meaning must not flip (the app should add "check
important text" for Bergamot-only output). The Gemma model remains the answer for the long
tail of languages.

**4 Maps and routing.** Step 1 costs almost nothing: the `navigate` tool already hands off; add
detection of an installed offline-maps app and a Settings line recommending one for no-signal
use. Step 2 is a project: Valhalla (C++, MIT) builds tiles from an OSM extract, loads them at
runtime and returns a route with turns; the map drawing and voice guidance are the large parts.
Do step 2 only on demand; OSM-derived tiles we ship are ODbL and need attribution.

**5 Places and geocoding.** GeoNames cities for "where is" and time zones; Overture Places
(about 72 million POIs worldwide, monthly, GeoParquet, snippet) filtered in CI to a country at a
time; R-tree in SQLite for "near me". Shipped by GitHub pre-release, the way the encyclopedia is.

**6 Sandbox.** QuickJS with no filesystem, no network and a hard time and memory limit; inputs and
outputs as JSON; the model writes code, the app runs it and shows both. Wrappers for Android
and React Native exist ([quickjs-java](https://github.com/zhanghai/quickjs-java),
[react-native-quickjs](https://www.npmjs.com/package/react-native-quickjs), snippets); behaviour
differs between engines on edge cases, so ship our own build on both platforms. Python is a
later step; Pyodide and Chaquopy sizes and licences were not checked.

**7 Dictionary.** Built the way `scripts/build-encyclopedia.py` builds the encyclopedia, from the
Wikimedia Wiktionary dump, one pack per language the user has chosen, CC BY-SA attribution shown.

**8 Alerts.** Opt-in, location from the phone, polled only while the app runs or by an OS
background task; show an alert card with source and time, never a "you are safe" claim (the
ledger declines safety features: this is information with a source, not a hazard system; keep that
wording). Open-Meteo is excluded while its free tier is non-commercial only.

**10 IMAP.** Credentials in the secure store, app passwords where allowed, OAuth where the
provider insists (that needs an OAuth client registered by the owner per provider, which is the
one piece that touches "no accounts"). Draft-and-confirm card, never send by accident.

## 3. Rejected, with reasons

- **Barcode, product databases, bird / plant ID, health, nutrition, transit feeds, slim Wikidata,
  sound-event tagging:** specialist data, dropped by the owner's rule on storage. (For the record:
  the best-known open bird model ships non-commercial weights; Nominatim and Open Food Facts have
  per-app rate etiquette.)
- **Music recognition:** Chromaprint is LGPL and a "not general purpose" fingerprint, and matching
  needs the AcoustID service with an application key; no open offline catalogue exists.
- **CalDAV / CardDAV:** the phone's calendar and contacts already expose every account added through
  the system or DAVx5 (separate GPL app); Sidekick reads and writes through them.
- **Embedding Organic Maps or OsmAnd code:** large engines with their own formats; hand-off is
  cleaner. **Kiwix libraries:** GPL; see offline-search.md.
- **Sports scores API, global weather alerts API:** no keyless, documented, commercial-safe source
  found.

## 4. All new hosts in one table (app side)

| Host                                                     | For                                                    | Rank    | Status                      |
| -------------------------------------------------------- | ------------------------------------------------------ | ------- | --------------------------- |
| user-chosen RSS / Atom feed hosts                        | news hub                                               | 1       | new, per user               |
| `api.gdeltproject.org`, `en.wikipedia.org`, `api.met.no` | news, current events, forecast                         | 1, 12   | in use                      |
| `wikimedia.org`                                          | trending (top articles)                                | 2       | new                         |
| `trends.google.com`                                      | optional Google Trends feed                            | 2       | new, optional, terms unread |
| `github.com` and its release host                        | model and data packs (translation, places, dictionary) | 3, 5, 7 | in use                      |
| `api.weather.gov`                                        | US alerts                                              | 8       | new                         |
| `earthquake.usgs.gov`                                    | quakes                                                 | 8       | new                         |
| MeteoAlarm feed host                                     | EU alerts                                              | 8       | new, verify                 |
| the user's own IMAP / SMTP host                          | mail                                                   | 10      | user-typed                  |
| `overpass-api.de`                                        | rare cached POI fallback                               | 5       | optional                    |

CI-only (not the app): `dumps.wikimedia.org`, `data.commoncrawl.org`, Overture's public buckets,
`download.geonames.org`, Geofabrik OSM extracts.

## 5. Verify before building

Kiwix and Wiktionary pack sizes; Overture per-country sizes; Valhalla and CoMaps region sizes
for one test country; terms of Google Trends feeds, MeteoAlarm, NWS and USGS; Mozilla model
licences per language pair; IMAP library licences; holiday library licence. Blocked hosts in this
session: all vendor sites except GitHub, Hugging Face, Wikipedia.

## Sources

Read directly: licence files and READMEs of
[Valhalla](https://raw.githubusercontent.com/valhalla/valhalla/HEAD/COPYING),
[GraphHopper](https://raw.githubusercontent.com/graphhopper/graphhopper/HEAD/README.md),
[Organic Maps](https://raw.githubusercontent.com/organicmaps/organicmaps/HEAD/README.md),
[QuickJS](https://raw.githubusercontent.com/bellard/quickjs/HEAD/LICENSE),
[bergamot-translator](https://raw.githubusercontent.com/browsermt/bergamot-translator/HEAD/LICENSE),
[Firefox Translations models](https://raw.githubusercontent.com/mozilla/firefox-translations-models/HEAD/README.md),
[Photon](https://raw.githubusercontent.com/komoot/photon/HEAD/LICENSE),
[Nominatim](https://raw.githubusercontent.com/openstreetmap/Nominatim/HEAD/LICENSE). Snippets
linked inline. Repo: `src/engine/models.ts`, `src/web/*`, `docs/decisions/0006-left-out-and-later.md`,
`docs/BENCH.md`.
