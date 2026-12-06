# Retest: layouts, safe areas and text size (fix/layout-safe-areas)

Not tried on a phone: written from the code. The jest tests check the insets and styles that are
passed on, not what the phone draws. Needs a build with this change (JS only; an OTA update is enough).

Do each on an iPhone with a notch or Dynamic Island, and on an Android phone with gesture and with
three-button navigation. Pass means nothing is hidden, cut off or covered; every button can be tapped.

| Do                                                                            | Pass                                                                                                                     | Where                          |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------ |
| iPhone: Settings → About (and What's new, Privacy, Licences, Models, Storage) | The first line ("Sidekick 1.x (build n)") is fully visible under the title bar, not behind it. Scroll up and down: same. | **[DEVICE: iPhone]**           |
| Same pages, on Android                                                        | First line under the title bar; the Ask Sidekick bar sits above the navigation bar / home indicator, not under it.       | **[EMU]**                      |
| On any page, tap the Ask bar field                                            | The field stays above the keyboard with no gap between it and the keys, on both phones.                                  | **[EMU]**                      |
| Chat: tap the field                                                           | The composer sits right on the keyboard (no empty strip the height of the home indicator).                               | **[EMU]**                      |
| Chat: menu (top left) at Settings → Display size and text → largest           | The menu opens right under the bar; every item is readable. Same with Off the record on: the banner wraps to two lines.  | **[EMU]**                      |
| Settings → Display size and text → largest, then each Settings page           | Titles and rows wrap, nothing is cut off; segmented choices (e.g. keep video for) fit the width and their labels wrap.   | **[EMU]**                      |
| Open a saved photo or clip full screen                                        | The close button is below the notch / status bar, not under it; the controls are above the home indicator.               | **[EMU]**                      |
| Chat → screenshot → crop; Photos → Erase                                      | The buttons at the bottom are above the home indicator / navigation bar; the top text is below the status bar.           | **[EMU]**                      |
| Turn the phone sideways (Settings, About, chat, a sheet, a dialog)            | Nothing sits under the notch or camera cut-out; text, the Ask bar and sheets keep clear of both sides.                   | **[EMU]**                      |
| iPhone SE / a small Android (or Display size → largest)                       | Sheets scroll, dialogs scroll, no button is out of reach.                                                                | **[EMU]**                      |
| Tablet / iPad                                                                 | Pages are readable; the Ask bar spans the bottom; sheets and dialogs are not clipped.                                    | **[DEVICE: a tablet or iPad]** |

If the iPhone About page still has its first line under the bar, say which iOS version and whether
the title is large or small: that is the one thing the code cannot show.
