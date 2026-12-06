# Retest: changing the phone (feat/phone-3-control)

Not tried on a phone: written from the code. Needs a build with the native changes (after 1.0.5).
Settings → Connections → Phone controls: all switches on.

Each request should log `[decide] … do:phone_setting`. "Done" means the reply says it and the
phone shows it; the record (Memory → Activity) has a row for each control that acted.

| Ask                                                                                                | Pass                                                                                                                               |
| -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| "Turn Bluetooth on" (it is off, first time)                                                        | The Nearby devices prompt, then Android's "turn on Bluetooth?" box; Allow turns it on. Reply: "Android is asking you … tap Allow". |
| The same again                                                                                     | "Bluetooth is already on." and nothing opens.                                                                                      |
| "Turn Bluetooth off"                                                                               | The Bluetooth page opens; the reply says Android only lets you do it yourself.                                                     |
| "Turn Bluetooth on" after refusing the permission                                                  | The Bluetooth page opens, and the reply says so.                                                                                   |
| "Turn Wi-Fi off" / "Turn Wi-Fi on"                                                                 | The Wi-Fi panel slides up over Sidekick; already as asked: "Wi-Fi is already on."                                                  |
| "Turn on mobile data", "Turn on NFC"                                                               | The internet panel, the NFC panel.                                                                                                 |
| "Airplane mode on", "Turn on my hotspot", "Turn on location", "Battery saver on", "Dark mode on"   | Each one's own page opens (or "… is already on").                                                                                  |
| "Put my phone on silent" (first time)                                                              | Asks for Do Not Disturb access, then silent. "Put it on vibrate", "Turn the ringer back on" switch at once.                        |
| "Set the alarm volume to 80 percent"                                                               | The alarm slider shows about 80%; reply "Alarm volume 80%."                                                                        |
| "Turn the ring volume up" with Do Not Disturb on                                                   | Says Android refused.                                                                                                              |
| "Stop the screen rotating" / "Let it rotate"                                                       | Auto-rotate tile off / on (first time: asks for Modify system settings).                                                           |
| "Make the screen turn off after two minutes"                                                       | Settings → Display → Screen timeout shows 2 minutes.                                                                               |
| "Change which speaker the music plays on"                                                          | Android 14+: the output switcher sheet. Older: the media output panel or sound settings.                                           |
| "Open developer options", "Open default apps", "Open the wallpaper settings", "Open system update" | The page; where the phone has none, the Settings app, and the reply still names the page.                                          |
| "Brightness to 30 percent", "Do Not Disturb on", "Torch on"                                        | As before this change.                                                                                                             |
| iPhone: "Torch on", "Brightness up"                                                                | Done on the phone.                                                                                                                 |
| iPhone: "Turn Bluetooth on", "Volume up", "Open the language settings"                             | Says iPhone does not allow it and where the switch is; nothing claims to be done.                                                  |
