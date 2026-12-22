# Retest: places and opening hours from OpenStreetMap (feat/places-hours)

What changed (docs/decisions/0019): a `places` tool answers "nearest pharmacy", "is the museum
open now" and "what time does X close" from OpenStreetMap through Private.coffee's public Overpass
server (`overpass.private.coffee`), with the opening hours worked out on the phone by Sidekick's
own reader. The credit "© OpenStreetMap contributors" is the first source under each such answer.
When OpenStreetMap can't answer, the usual online lookup (and the search window, ADR 18) takes
over. JavaScript only: an over-the-air update can deliver it. Nothing here was tried on a phone;
unit tests, the live smoke on a GitHub runner and the benches cover the logic and the routing.

## Answers from the map (Online on)

1. **[DEVICE: a Pixel, Online on, location allowed]** Ask "is there a chemist open near me?".
   Pass: within a few seconds an answer names the nearest pharmacy or two with distance and
   whether each is open now and until when (or the nearest open one if the closest is shut).
   Under it: "© OpenStreetMap contributors" first, then the places' map links. Tap the credit:
   openstreetmap.org/copyright opens.
2. **[DEVICE: a Pixel, Online on]** Ask "is the British Museum open on Sunday?" (or a well-known
   museum in your town). Pass: the answer gives Sunday's hours from the map, or, if the map holds
   none, says it doesn't know them or the search window opens. Never a made-up time.
3. **[DEVICE: a Pixel, Online on]** Ask "what time does the library in <a town 50 km away> close
   on Saturday?". Pass: the answer is about that town's library, not the phone's area.
4. **[DEVICE: a Pixel, Online on]** Ask the same as in 1 in German or Spanish ("Gibt es hier in
   der Nähe eine offene Apotheke?"). Pass: answered in that language from the map, credit under it.
5. **[DEVICE: a Pixel, Online on]** Ask step 1 again within the hour. Pass: same places, at once
   (the phone's log shows `[places] … mapped` without a new request taking seconds).
6. **[DEVICE: a Pixel, Online on]** In a place with little mapped (or ask for something rare:
   "nearest ice cream shop" in a village). Pass: if nothing is mapped nearby, the usual lookup
   answers and the search window may open by itself; no empty or broken answer.

## Permissions and Online off

7. **[DEVICE: a Pixel, Online off]** Ask step 1. Pass: says places need Online lookup, which is
   off, with the usual offer to turn it on ("Just this once" runs it). Nothing is sent before.
8. **[DEVICE: a fresh install, location not yet allowed, Online on]** Ask step 1. Pass: the usual
   location permission prompt; after allowing, the answer as in 1. Denying: "Allow location, or
   say a town".
9. **[DEVICE: location not allowed, Online on]** Ask "is the Ashmolean open today?". Pass: no
   location prompt; answered by the usual lookup (or the search window).

## Near misses keep their tools

10. **[DEVICE: a Pixel]** "Navigate to the nearest supermarket": the maps hand-off, as before.
    "What's the nearest town?": the location answer, as before. "Why do shops close early on
    Sundays?": a plain answer.

## Network check

11. **[DEVICE: a Pixel with a proxy or PCAPdroid]** During step 1, the only new host is
    `overpass.private.coffee`; the request holds a box of three-decimal coordinates and the tag
    (e.g. `amenity=pharmacy`), no question words. Nothing is sent while idle.
