# Retest: smart home, Siri / App Intents, iPhone share (feat/int-home)

None of this has been run on a real phone; every step below is for the owner's device.

## Apple Home (iPhone, iOS 16.4+)

Needs a home set up in the Apple Home app with at least one light or plug. The App ID must have the
HomeKit capability (the build's entitlement `com.apple.developer.homekit`; EAS syncs it).

1. Settings -> Connections -> Smart home. The page says it uses Apple Home. Turn Smart home on (works with no Home Assistant address).
2. Ask "turn on the <room> light". iPhone shows the HomeKit permission sheet; allow it. Pass: the light switches and the reply says "Asked Apple Home to turn on ...".
3. Ask "how warm is the living room" (needs a thermostat or sensor). Pass: an answer from the real values, nothing switched.
4. Ask "unlock the front door" (needs a HomeKit lock). Pass: a card "Unlock Front door? This is sent to Apple Home on this iPhone and happens at once."; nothing happens until Unlock is tapped.
5. Ask "run movie night" (a HomeKit scene). Pass: the scene runs.
6. Deny the permission (Settings -> Privacy & Security -> HomeKit), ask again. Pass: the reply says to allow Sidekick under HomeKit.
7. Save a Home Assistant address and token. Pass: requests now go to the box (reply says "your Home Assistant box").
   Log lines: `[home] request failed` only on a failure; no names or addresses are logged.
