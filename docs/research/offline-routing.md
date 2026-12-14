# Offline places and routing (measured 2026-12-14)

Ledger item `app-offline-routing`. Decision: **places search ships; turn-by-turn routing does not**, because the
measured size and the engine work are out of proportion to a hand-off that already works (Google Maps and other
maps apps give directions when installed). Everything stays optional and downloaded on request.

## What ships

- A places pack per country, built in CI by `scripts/build-places-pack.py` (workflow `places-pack.yml`) from the
  Overture Maps places theme (CDLA-Permissive-2.0; the per-record source licences are CDLA-Permissive-2.0,
  Apache-2.0 or CC0-1.0, and the build refuses anything else). Each row: name, category, position, address, phone,
  website, confidence. Overture has no opening hours, so the answer says so.
- Everyday categories first (pharmacy, food, fuel, bank, shop, transport), then the most confident rows, up to
  600,000 rows per country at confidence 0.6 or more.
- Measured (Overture 2026-11-18.0): GB 36.3 MB download / 112 MB on the phone; NL 36.9 MB / 108 MB; JP 37.5 MB /
  122 MB. Named places in GB by confidence at least 0.5 / 0.7 / 0.85 / 0.95: 4.08 M / 2.83 M / 1.93 M / 1.14 M, so
  the cap keeps the best 15 percent: big chains and the places most confirmed by several sources, thinner in small
  villages. Search: full-text match inside 2, 8 and 30 km rings around the last known position, ranked by text
  score and distance, answered with distance and bearing (`src/engine/places-logic.ts`).
- GeoNames (CC BY 4.0) was not used: the host was not reachable from the build sandbox and Overture covers
  shops and services that GeoNames lacks. GeoNames would add only populated places and landmarks.

## Routing: measured and not shipped

Candidates (licence checked from the project repositories):

| Engine      | Licence                                  | Fit                                                                          |
| ----------- | ---------------------------------------- | ---------------------------------------------------------------------------- |
| BRouter     | MIT, pure Java (brouter-core on JitPack) | Best fit: tiny memory, segment files read directly, no native build.         |
| GraphHopper | Apache-2.0, Java                         | Needs a graph build per country in CI; Android use is supported but heavier. |
| Valhalla    | MIT, C++                                 | Native build for two platforms, large; the original ledger wording.          |

BRouter data (`brouter.de/brouter/segments4`, 5 degree tiles, derived from OpenStreetMap so ODbL attribution applies),
sizes measured in CI from the tile index:

| Country                                          | Tiles    | Size     |
| ------------------------------------------------ | -------- | -------- |
| Portugal                                         | 2        | 124 MB   |
| Ireland (south and east tile missing from index) | 3 of 4   | 50 MB    |
| Netherlands                                      | 2        | 263 MB   |
| Spain                                            | 6        | 416 MB   |
| Japan                                            | 30 of 36 | 483 MB   |
| United Kingdom                                   | 12       | 491 MB   |
| Poland                                           | 6        | 685 MB   |
| Italy                                            | 9        | 846 MB   |
| Germany                                          | 9        | 1,113 MB |
| France                                           | 12       | 1,255 MB |
| United States                                    | 63 of 72 | 1,855 MB |

The whole world is 1,142 files and 10.1 GB. Tiles are 5 degree squares, so a country pack carries neighbours' land and
sea tiles; a one-city or one-region pack would need our own cut from an OpenStreetMap extract (a CI build we have not
done). GraphHopper and Valhalla graph sizes could not be measured: the extract mirror path returned 404 in the
measure run (`routing-measure.yml`), and the Geofabrik host itself is unreachable from the runners.

Why not shipped: a country is 0.1 to 1.9 GB against places at about 37 MB; the app would need the router linked on
Android (and a second path on iOS), a directions tool, profile files, a pack builder for our own cuts, and a phone to
verify memory and time. None of that can be proven without a device. The honest limit: **routing needs 0.1 to 1.9 GB
per country and an on-device Java router; revisit when a region cut (one city, about 20 to 60 MB estimated, not
measured) is built.**

## Stack Exchange

Not shipped. The terms could not be verified from here (archive.org and the Stack Exchange hosts are unreachable
from the build sandbox); CC BY-SA 4.0 requires a credit to each post's author and a link back, which fits a per-answer
source line, but the Stack Exchange policy on data dumps and AI use needs an owner decision first. The pack pipeline
is generic enough (`build-wikivoyage-pack.py` shows the per-source reader pattern) to add it once the terms are read.
