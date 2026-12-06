# Retest: the phone's state (feat/phone-2-status)

Not tried on a phone: written from the code. Needs a build with the native changes (after 1.0.5).
Settings → Connections → Phone info → "Battery, storage and phone status" must be on.

Each question should log `[decide] … do:phone_info` and be answered from the readings. Compare
the answer with the phone's own Quick Settings or Settings page.

| Ask                                          | Pass                                                                                                 |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| "Is Bluetooth on?" (try on and off)          | Matches the Quick Settings tile. With earbuds connected it names them.                               |
| "Which Wi-Fi am I connected to?"             | The network's name (location permission granted and location on); otherwise says why it has no name. |
| "Am I on 5G?" on mobile data (Android 13+)   | The generation shown in the status bar.                                                              |
| "Is airplane mode on?" / "Is NFC on?"        | Matches the phone.                                                                                   |
| "Is my hotspot on?"                          | Says Android does not let apps read this. No guess.                                                  |
| "How much memory does my phone have free?"   | Total and free RAM; close to Settings → Developer options → Memory.                                  |
| "How healthy is my battery?"                 | Health, temperature, and on Android 14+ the charge cycles.                                           |
| "How long will my battery last?" (unplugged) | An estimate marked as one, or that the phone gave none.                                              |
| "How loud is my alarm volume?"               | The alarm slider's level (within a few percent).                                                     |
| "Is my phone on silent?"                     | Ring, vibrate or silent, as the volume panel shows.                                                  |
| "When is my next alarm?"                     | The Clock app's next alarm, or none.                                                                 |
| "Is dark mode on?" / "Is auto-rotate on?"    | Matches Quick Settings.                                                                              |
| "When does my screen turn off?"              | Settings → Display → Screen timeout.                                                                 |
| "Which Android version is this?"             | Version and security patch of Settings → About phone.                                                |
| "What's my default browser and keyboard?"    | Their names, as in Settings → Apps → Default apps.                                                   |
| "Which version of WhatsApp do I have?"       | The version on that app's App info page. An app not installed: says it found none.                   |
| "How many apps do I have?"                   | A count of apps with a home-screen icon.                                                             |
| "How much battery?" with the phone locked    | The short one-line reply (no model answer).                                                          |
| iPhone: "Is Bluetooth on?"                   | Says iPhone does not let apps read it and where to look. Battery, memory and iOS version answer.     |
