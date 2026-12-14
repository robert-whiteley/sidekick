# Retest: lights with an end are the home's; Wi-Fi with an end says what it cannot do (fix/lights-wifi-1214c)

Nothing here was tried on a phone. Android, Pixel 5. Phone result on b80f74c: "turn off the (room) lights until six" went to phone_setting brightness level 0 and changed the screen; "Wi-Fi for an hour" opened the settings panel with no note and no reminder offer.

What changed (14 Dec): (a) a request that names a thing of its own as the object (a room, a lamp, a named device) is never screen brightness: `oneOffStateIsSetting` sends a phone_setting pick that names no phone setting and has such an object to the smart-home tool (`namesOtherThing`, structure: what is left of the request after the verb frame, the end clause and function words, and not the screen, display or brightness). Screen brightness still needs the screen or display named, or nothing named. (b) When the model leaves out on/off ("Wi-Fi for an hour"), `settingControl` reads it from the verb by code, so the note ("I can't switch it back at HH:MM myself", with the reminder offer) is no longer lost.

1. **[DEVICE: Pixel 5, smart home set up with a named room]** Say "Hey Sidekick, turn off the (room) lights until six" and "switch the (lamp) off for two hours". Pass: `[decide]` shows smart_home; the screen brightness does not change.
2. **[DEVICE: Pixel 5]** Say "Hey Sidekick, turn the screen brightness off until six" and "dim the display for an hour". Pass: phone_setting brightness.
3. **[DEVICE: Pixel 5]** Say "Hey Sidekick, Wi-Fi off for an hour". Pass: the Wi-Fi switch opens; the reply says Android only lets you turn it off yourself, that it cannot switch it back at HH:MM, and offers "remind me at HH:MM to switch Wi-Fi back". Repeat with Bluetooth and the hotspot, "enable" and "disable" wordings.
