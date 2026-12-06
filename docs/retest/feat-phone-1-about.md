# Retest: Sidekick knows its own state (feat/phone-1-about)

Not tried on a phone: written from the code. Needs a build with the native changes (after 1.0.5).

Ask each in the chat. In the log, each should show `[decide] … do:help` and an answer worded from
the readings (no draft card, no "I don't know").

| Ask                                   | Pass                                                                                                                                            | Where                             |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| "Which version of Sidekick is this?"  | The version and build of Settings → About.                                                                                                      | **[EMU]**                         |
| "Is my app up to date?"               | Play-installed copy with internet: yes or no, matching the Play Store's page. Log line `[store-update] current` or `newer`.                     | **[DEVICE: Play-installed copy]** |
| The same, in airplane mode            | Says it could not check; no made-up answer. Log `[store-update] unknown`.                                                                       | **[EMU]**                         |
| The same on a sideloaded APK          | Says this copy was not installed from Google Play, so it cannot tell.                                                                           | **[EMU]**                         |
| The same on iPhone                    | Yes or no, matching the App Store page (TestFlight builds ahead of the store: "yes").                                                           | **[DEVICE: iPhone]**              |
| "What's new in this version?"         | The lines of the What's new screen for the installed version.                                                                                   | **[EMU]**                         |
| "How much memory is Sidekick using?"  | A size now and a highest value; compare with `adb shell dumpsys meminfo app.ondevice.sidekick` (TOTAL RSS, within about 10%).                   | **[EMU]**                         |
| The same a day later                  | Also names the highest of the last days (the sampler's record).                                                                                 | **[DEVICE: a day later]**         |
| "Which models are installed?"         | The chat model with its size and "loaded", the memory search model, speech models; sizes as on Settings → Models.                               | **[EMU]**                         |
| "How much storage does Sidekick use?" | The Storage screen's kinds and sizes.                                                                                                           | **[EMU]**                         |
| "Which permissions do you have?"      | Allowed and not allowed lists that match the phone's App info → Permissions (routing to `app_setting` instead is a known alternative: note it). | **[EMU]**                         |
| "How much battery is Sidekick using?" | Says the phone does not tell apps, and points to the phone's battery settings.                                                                  | **[EMU]**                         |
