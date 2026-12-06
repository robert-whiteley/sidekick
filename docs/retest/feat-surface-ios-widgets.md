# Retest on an iPhone: widgets, Lock Screen widgets and Control Center controls

Branch `feat/surface-ios-widgets`. None of this was run on an iPhone or a simulator screen: CI
compiles the extension and checks it is inside the app, and the release dry run signs it. It needs a
new store build (the JavaScript-only update does not carry the extension).

Before each step have the model set up, so the chat is ready.

| #   | Do                                                                                                         | Pass                                                                                             |
| --- | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| 1   | Press and hold the Home Screen → Edit → Add Widget → search "Sidekick"                                     | Four widgets are offered: Sidekick (medium), Ask Sidekick, Voice question, What am I looking at? |
| 2   | Add the medium widget. Tap **Voice**                                                                       | Sidekick opens and the microphone is listening                                                   |
| 3   | Tap **Camera** on it                                                                                       | Sidekick opens on its camera; sending takes the photo and it is described                        |
| 4   | Tap **Ask** on it while Sidekick is on a Settings page                                                     | Sidekick comes forward on the chat; nothing is asked                                             |
| 5   | Add the small "Voice question" widget and tap it twice, going Home in between                              | The microphone starts both times                                                                 |
| 6   | Press and hold the Lock Screen → Customise → Lock Screen → the widget row → Sidekick; add the circular mic | After unlocking with Face ID, Sidekick opens listening                                           |
| 7   | iOS 18 or later: open Control Center, press and hold → Add a Control → search "Sidekick"                   | Three controls: Ask Sidekick, Voice question, What am I looking at?                              |
| 8   | Tap the "Voice question" control                                                                           | Sidekick opens and listens. If it only opens, note it: the app's intent did not run              |
| 9   | Tap the "What am I looking at?" control                                                                    | Sidekick opens on its camera                                                                     |
| 10  | iPhone 15 Pro or later: Settings → Action Button → Controls (iOS 18) or Shortcut → pick "Voice question"   | Holding the Action Button opens Sidekick listening                                               |
| 11  | Shortcuts app → search "Sidekick"                                                                          | Ask Sidekick, Voice question and What am I looking at? are there, each once                      |
| 12  | Settings → Assistant in Sidekick, bottom                                                                   | "Quick ways to ask" says how to add the widgets                                                  |
| 13  | With App lock on, tap a widget                                                                             | Face ID is asked first, then the action runs                                                     |

Steps 8 and 9 are the ones most worth a look: a control that opens the app relies on iOS running
the app's copy of the intent, which only a real phone shows.
