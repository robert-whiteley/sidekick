# Retest: the phone's state (feat/phone-2-status)

Not tried on a phone: written from the code. Needs a build with the native changes (after 1.0.5).
Settings → Connections → Phone info → "Battery, storage and phone status" must be on.

Each question should log `[decide] … do:phone_info` and be answered from the readings. Compare
the answer with the phone's own Quick Settings or Settings page.

| Ask                                          | Pass                                                                                                 | Where                                            |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| "Is Bluetooth on?" (try on and off)          | Matches the Quick Settings tile. With earbuds connected it names them.                               | **[DEVICE: Bluetooth hardware]**                 |
| "Which Wi-Fi am I connected to?"             | The network's name (location permission granted and location on); otherwise says why it has no name. | **[DEVICE: real Wi-Fi and location]**            |
| "Am I on 5G?" on mobile data (Android 13+)   | The generation shown in the status bar.                                                              | **[DEVICE: mobile data, 5G]**                    |
| "Is airplane mode on?" / "Is NFC on?"        | Matches the phone.                                                                                   | **[DEVICE: NFC and airplane mode on the phone]** |
| "Is my hotspot on?"                          | Says Android does not let apps read this. No guess.                                                  | **[EMU]**                                        |
| "How much memory does my phone have free?"   | Total and free RAM; close to Settings → Developer options → Memory.                                  | **[EMU]**                                        |
| "How healthy is my battery?"                 | Health, temperature, and on Android 14+ the charge cycles.                                           | **[DEVICE: battery health and cycles]**          |
| "How long will my battery last?" (unplugged) | An estimate marked as one, or that the phone gave none.                                              | **[DEVICE: battery estimate, unplugged]**        |
| "How loud is my alarm volume?"               | The alarm slider's level (within a few percent).                                                     | **[EMU]**                                        |
| "Is my phone on silent?"                     | Ring, vibrate or silent, as the volume panel shows.                                                  | **[EMU]**                                        |
| "When is my next alarm?"                     | The Clock app's next alarm, or none.                                                                 | **[EMU]**                                        |
| "Is dark mode on?" / "Is auto-rotate on?"    | Matches Quick Settings.                                                                              | **[EMU]**                                        |
| "When does my screen turn off?"              | Settings → Display → Screen timeout.                                                                 | **[EMU]**                                        |
| "Which Android version is this?"             | Version and security patch of Settings → About phone.                                                | **[EMU]**                                        |
| "What's my default browser and keyboard?"    | Their names, as in Settings → Apps → Default apps.                                                   | **[EMU]**                                        |
| "Which version of WhatsApp do I have?"       | The version on that app's App info page. An app not installed: says it found none.                   | **[EMU]**                                        |
| "How many apps do I have?"                   | A count of apps with a home-screen icon.                                                             | **[EMU]**                                        |
| "How much battery?" with the phone locked    | The short one-line reply (no model answer).                                                          | **[EMU]**                                        |
| iPhone: "Is Bluetooth on?"                   | Says iPhone does not let apps read it and where to look. Battery, memory and iOS version answer.     | **[DEVICE: iPhone]**                             |
