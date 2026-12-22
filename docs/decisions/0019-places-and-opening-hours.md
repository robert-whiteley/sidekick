# 19. Places and opening hours from OpenStreetMap

Date: 2026-12-21 · Status: decided · Builds on ADR 18 · Approved by the owner on 21 Dec (feature
suggestion 1, `docs/FEATURE-SUGGESTIONS-1221.md`)

## What it does

"Nearest pharmacy", "is the museum open now", "what time does X close on Sunday" are answered from
OpenStreetMap: the `places` tool (`src/engine/osm-places.ts`) asks a public Overpass API server for
places of a kind (pharmacy, supermarket, museum… OpenStreetMap's own tag values, which the model
picks from a list in any language) or by a place's name (searched in every `name:*` tag, so a
name in the person's language matches), near the phone or around a town the person names. The
opening hours are worked out on the phone (`src/web/opening-hours-logic.ts`) for now or for the
time asked about, and the model answers from rows that give each place's distance, direction,
state ("open, closes 18:00", "closed, opens Mon 09:00") and the tag as mapped.

When OpenStreetMap can't answer (the server fails, is busy or slow, or nothing is mapped there,
or the town or the place's position is not known on the phone), the question goes to the usual
online lookup (`RouteOutcome` `lookup`, `assistant.ts`), which opens the search window by itself
when it can't answer either (ADR 18).

## Which Overpass server, and why its terms allow this app

The policy check was made on 21 Dec 2026 from a GitHub Actions runner (this sandbox cannot reach
the hosts): `.github/workflows/open-sources-smoke.yml`, step "Terms pages"
(`scripts/open-sources/terms.py`, pages "Overpass wiki source", "Private.coffee Overpass",
"Private.coffee terms", "Private.coffee privacy", "Dresel Overpass", "OSM attribution
guidelines"), runs 50889184667 and 50893189107 (the second printed Private.coffee's page whole). Quotes are
from those logs.

| Server                                                                                    | Decision     | Evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ----------------------------------------------------------------------------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `overpass-api.de` (main instance, FOSSGIS)                                                | not allowed  | OSM wiki, Overpass API: "Usage in websites and apps that only use OpenStreetMap data … is strongly discouraged"; "Usage in commercial apps and websites is against the usage policy in pretty much all cases." (as on 15 Dec, `docs/research/integrations-strategy.md`)                                                                                                                                                                                                                                                                                                                                                                                                               |
| **`overpass.private.coffee`** (Private.coffee, Austria)                                   | **used**     | Its own page: "A free and unlimited Overpass instance"; "data, including commercial use. No registration needed"; "Enjoy free and unlimited access to all features without any rate limits. We trust our users to share resources fairly." Its rules: be kind (optimise queries; no more than "ten requests per second, or … more than ten requests at a" time), no personal data in requests, credit OpenStreetMap, "Use a meaningful User-Agent header", reference its privacy policy in ours. The OSM wiki: "Feel free to use our service in any project, there is no rate limit in place. Please notify us in advance if you intend to use our service in a large scale project." |
| `ovp.dresel.systems`                                                                      | kept in mind | OSM wiki: "Free to use, no API key. Limit of 4 parallel queries per IP address … Please send a User-Agent or Referer that identifies your app." Its own page links a FAQ on commercial use that the check did not read; data is a day old. A second choice if Private.coffee stops, after reading that FAQ.                                                                                                                                                                                                                                                                                                                                                                           |
| Geofabrik, FairwayMapper, Tracestrack, Overspan, NextGIS, MapLark, mapsource, overpass.ch | not used     | Each needs an API key (and most a paid plan); the app ships no key and asks the user for none.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Regional instances (osm.ch, maprva, Ethiopia, Colombia, bbbike Berlin, ea7klk)            | not used     | One region only, or "for community projects" only.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |

How the app keeps to Private.coffee's rules:

- **Load:** requests only when a person asks; at most 6 a minute from a phone (`OVERPASS_PER_MIN`,
  `src/web/rate-limit.ts`, with backing off on 429 or 503); one request per question, two when the
  first small box finds nothing; replies kept for an hour on the phone so a repeat sends nothing
  (`osm-places.ts`); small queries (a box of 2.5 km each way, then 12 km; 25 km for a name), the
  server's own time limit of 10 s, and at most 60 places in a reply.
- **No personal data:** the request holds a box around the point rounded to about 100 m (three
  decimals) and the tag or the name. No question words, no account, no identifier, no cookies,
  no referrer (`src/web/net.ts`).
- **User-Agent:** the app's own, `SidekickApp/1.0 (on-device assistant app)`, the same for every
  phone; it names the project and nothing about the person. Private.coffee's best practices (read
  in full in run 50893189107): "Use a meaningful User-Agent header. It should include your project
  name and a means to contact you (e.g., a link to your project website)." The owner's rule (ADR 6,
  26 Nov) is that the User-Agent carries no URL, email or username, and a test enforces it, so the
  app sends the name only. The "should" is a best practice, not a condition of use; the contact
  goes to Private.coffee by the owner's own email instead (below). **Owner decision wanted:**
  whether to add the project's public page to `USER_AGENT` (every source then gets it).
- **GET, not POST:** their best practices say "Prefer POST requests over GET requests where
  possible". The app uses GET because their privacy policy says "GET parameters are not logged"
  (so the box asked about is not kept in their logs at all), and because the reply is cached on
  the phone by its address. A switch to POST is one line in `fetchJson` callers if they ask.
- **Credit:** "© OpenStreetMap contributors", linked to openstreetmap.org/copyright, is the first
  source under every places answer, with the places' own map pages after it (ODbL, and the OSMF
  attribution guideline: "Attribution must be to 'OpenStreetMap'" and make clear the data is
  under the ODbL; the historical "© OpenStreetMap contributors" is acceptable).
- **Their privacy policy** is named in `PRIVACY.md` (it logs the address asked for without its
  query string, the User-Agent and the IP address, for up to 48 hours).
- **Large scale:** the owner should tell Private.coffee (the support address on their page) before a wide
  release, as the wiki asks, and consider a donation if the app earns money ("If you're using
  this service in a commercial project, consider" supporting it). No user setup is needed either
  way.

The live check: step "Places smoke (Overpass, ADR 19)" of the same workflow
(`scripts/open-sources/places-smoke.ts`) asks the server six questions as the app does and reads
every `opening_hours` tag it gets back with the app's reader. **Measured on 21 Dec:** at 20:49 UTC
the first query (a museum by name in London, with the slow key expression since replaced by
indexed name keys) answered in 9.6 s and the next five got an error page; in two later runs
(about 21:40 and 22:30 UTC) every query got, within 0.4 s, an HTTP 200 HTML page saying
"runtime error: open64: 2 No such file or directory /opt/osm/db//osm3s_osm_base" (the server's
database was down). The app reads such a page as a failure and the question goes to the usual
online lookup, so a person sees an answer either way; but the server's uptime is the feature's
weak point. A second server would be a new host and its own policy check: `ovp.dresel.systems`
(free, no key, four parallel queries per IP, one database per continent so the app would pick the
path by position; its FAQ on commercial use was not found at /faq) is the candidate. **Re-run the
smoke before release** (Actions, "Open reference sources smoke") and look at the places step.

## The opening-hours reader is our own

The widely used reader, opening_hours.js, is LGPL-3.0, which the project does not take
(commercial-safe licences only). `opening-hours-logic.ts` is written from the tag's public
specification (wiki.openstreetmap.org/wiki/Key:opening_hours/specification) and covers what most
places carry: `24/7`; rules joined by `;`, an added rule after `,`, a fallback after `||`;
weekdays, ranges, lists and the nth weekday of a month; public holidays (`PH`, from the phone's own
country's holidays when the place is near the phone; otherwise not known, and the model sees the
tag as mapped); months, month days and ranges across the year end; years; several times a day,
times past midnight, `24:00`, an open end (`+`), sunrise, sunset, dawn and dusk (worked out on the
phone, `sky-logic.ts`); `open`, `closed`, `off`, `unknown` and comments. Anything else (week
numbers, Easter, school holidays, times with offsets, repeating times) makes the whole tag
unread rather than half-read: the model is then given the tag as written. Tests:
`__tests__/opening-hours-test.ts`.

## Limits, said plainly

- Hours are as volunteers mapped them and can be out of date; the rows say so and give the tag.
- The place's time zone is taken to be the phone's. A town named far away in another time zone
  would be evaluated in the phone's time (rare: the tool is for places near the person).
- A town is found in the phone's own place list (`findTown`); a town it does not hold goes to the
  usual lookup, as does a place asked for by name when location is not allowed (no prompt for it).
- Coverage of opening hours in OpenStreetMap varies a lot by country; with none mapped, the rows
  say so and the model says it doesn't know the hours.

## Battery and data

One small request when asked (a few kilobytes back), none in the background, none for an hour
after for the same box. The evaluation is a few hundred microseconds of JavaScript.
