# Retest on the phone: app icon shortcuts and the lock screen

Branch `feat/surface-android-shortcuts`. Not run on a phone or an emulator screen; CI compiles it
and runs the unit tests. It needs a new store build (native change).

| #   | Do                                                                                         | Pass                                                                                                   | Where                                           |
| --- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ | ----------------------------------------------- |
| 1   | Open Sidekick once, go Home, press and hold the Sidekick icon                              | Ask, Mic, Camera, Interpreter are listed (Pixel shows four; some launchers also Listen, Remember this) | **[DEVICE: the Pixel launcher]**                |
| 2   | Tap **Ask**                                                                                | The chat opens; nothing is asked and the mic stays off                                                 | **[EMU]**                                       |
| 3   | Tap **Mic**                                                                                | The chat opens and listens (as the old "Ask" shortcut did)                                             | **[EMU]**                                       |
| 4   | Tap **Camera**                                                                             | The live camera turns on                                                                               | **[EMU]**                                       |
| 5   | Tap **Interpreter** before the interpreter was ever used                                   | The chat says "Which language does the other person speak?"; answering "Spanish" opens the interpreter | **[EMU]**                                       |
| 6   | Leave the interpreter, go Home, tap **Interpreter** again                                  | The interpreter opens straight away with Spanish                                                       | **[EMU]**                                       |
| 7   | A shortcut dragged to the home screen before this update (old "Ask", "Camera")             | Still works; old "Ask" now opens the chat without the mic                                              | **[DEVICE: a shortcut from before the update]** |
| 8   | Lock the phone, pull down Quick Settings on the lock screen, tap the Ask Sidekick tile     | The phone asks for the unlock, then Sidekick opens listening                                           | **[DEVICE: the lock screen]**                   |
| 9   | Android with lock-screen widgets only: add the Sidekick widget to the lock screen, tap Ask | The phone asks for the unlock, then Sidekick opens listening                                           | **[DEVICE: lock-screen widgets]**               |

Not possible: Sidekick in the Pixel lock screen's two corner shortcuts (Android offers only its own
list there). On a Samsung phone the user can choose Sidekick in Settings → Lock screen → Shortcuts.
