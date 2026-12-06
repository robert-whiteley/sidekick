# feat/int-apps: maps, apps and rides on iPhone (retest on a phone)

Nothing here was run on a device. Each step is iPhone unless it says Android. A link that does not open
is answered "I couldn't open X"; a pass is the other app on screen.

1. "Directions to <a place> by bike" (also walking, driving, transit): Maps opens with the route; tap Start.
   If the bike route shows as driving, Apple does not take `dirflg=b`: report it.
2. "Search Maps for pharmacies" / "Search Waze for work" / "Search Spotify for jazz" / "Search YouTube for pasta":
   each app opens at the search. Spotify and Waze need the app installed.
3. "Get me an Uber to <place>": with Uber installed it opens with the destination; without it Sidekick says
   Uber isn't installed and opens nothing. "Get me a Lyft": Lyft opens. "Get me a Bolt": Sidekick says it can't.
4. "Open WhatsApp", "open Notes", "open Zork": the first two open; the last is answered plainly.
5. "Call <contact>": the card shows the number; tap Call; iOS asks "Call <number>?"; confirm.
6. With Settings, Connections, Other apps / Phone controls / Maps switches off each one says it is off.
7. Offline (airplane mode): "search the web for rain" opens nothing and shows the tap-to-search link.
