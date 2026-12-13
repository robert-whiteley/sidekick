# Retest: live general info (claude/live-info-1213)

Jest and the emulator flow `live_info` pass; the rows below need a real phone (location, a real
network, a real maps app).

1. **[DEVICE: alerts, US]** Online lookup on, location allowed, phone in the United States. Ask "any severe weather warnings near me?" and "was there an earthquake near me this week?". Pass: a short summary naming the National Weather Service or the US Geological Survey, with a source link under it; with no alert in force it says none is listed and never says you are safe. Ask the weather: an alert in force is added as one line.
2. **[DEVICE: alerts, outside US]** Same outside the United States: the weather alert question says only US alerts are supported and sends no request; the earthquake question works worldwide.
3. **[DEVICE: trending]** Online lookup on. Ask "what's trending". Pass: a short summary of the most-read Wikipedia articles of yesterday with up to three article links; Online off shows the Approve card first.
4. **[DEVICE: news defaults]** Online lookup on, no feeds of your own. Ask "what's in the news". Pass: headlines from the Guardian, NPR, DW or France 24 appear as source cards with the outlet's name; Settings → Online lookup shows the small line naming them.
5. **[DEVICE: sun and moon]** Location allowed. Ask "when is sunset today?", "when is sunrise tomorrow in Oslo?" and "what phase is the moon?". Pass: times within about 2 minutes of the phone's weather or clock app; Oslo's time says it is in the phone's time zone when the phone is elsewhere.
6. **[DEVICE: maps hand-off]** With only an offline maps app installed (CoMaps, Organic Maps or OsmAnd) and no Google Maps: "show the Eiffel Tower on the map" and "directions to the station". Pass: the installed maps app opens at the search or the route, and Sidekick makes no web request for the place.
