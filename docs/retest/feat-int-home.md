# Retest: smart home, Siri / App Intents, iPhone share (feat/int-home)

None of this has been run on a real phone; every step below is for the owner's device.

## Apple Home (iPhone, iOS 16.4+)

Needs a home set up in the Apple Home app with at least one light or plug. The App ID must have the
HomeKit capability (the build's entitlement `com.apple.developer.homekit`; EAS syncs it).

1. **[DEVICE: iPhone with HomeKit accessories]** Settings -> Connections -> Smart home. The page says it uses Apple Home. Turn Smart home on (works with no Home Assistant address).
2. **[DEVICE: iPhone with HomeKit accessories]** Ask "turn on the <room> light". iPhone shows the HomeKit permission sheet; allow it. Pass: the light switches and the reply says "Asked Apple Home to turn on ...".
3. **[DEVICE: iPhone with HomeKit accessories]** Ask "how warm is the living room" (needs a thermostat or sensor). Pass: an answer from the real values, nothing switched.
4. **[DEVICE: iPhone with HomeKit accessories]** Ask "unlock the front door" (needs a HomeKit lock). Pass: a card "Unlock Front door? This is sent to Apple Home on this iPhone and happens at once."; nothing happens until Unlock is tapped.
5. **[DEVICE: iPhone with HomeKit accessories]** Ask "run movie night" (a HomeKit scene). Pass: the scene runs.
6. **[DEVICE: iPhone with HomeKit accessories]** Deny the permission (Settings -> Privacy & Security -> HomeKit), ask again. Pass: the reply says to allow Sidekick under HomeKit.
7. **[DEVICE: iPhone and a Home Assistant box]** Save a Home Assistant address and token. Pass: requests now go to the box (reply says "your Home Assistant box").
   Log lines: `[home] request failed` only on a failure; no names or addresses are logged.

## Siri and Shortcuts intents (iPhone)

Needs a build that includes `app-intents/SidekickKeepIntents.swift` (a store build or dev client; not a JS update).

1. **[DEVICE: iPhone, Siri and Shortcuts]** Say "Add a note in Sidekick" (or run the Add a note action in Shortcuts). Give some words. Pass: Sidekick opens, a line "Saved to your notes in Sidekick." appears, and the note is in Notes (Memory).
2. **[DEVICE: iPhone, Siri and Shortcuts]** "Remember this in Sidekick", say "my locker code is 2468". Pass: "Got it, I'll remember that."; asking "what is my locker code" later answers it. With Off the record on: it says it won't keep it.
3. **[DEVICE: iPhone, Siri and Shortcuts]** In Shortcuts make: Ask Sidekick and get the answer (Question: "What is 12 times 12?") then Show Result. Pass: Sidekick opens, answers, and Shortcuts shows the same answer. If the model takes more than two minutes Shortcuts shows "Sidekick was still working on it."
4. **[DEVICE: iPhone, Siri and Shortcuts]** Both of these also work while the model is still loading for note and remember (no model involved); the ask waits its turn.

## Share to Sidekick (iPhone share sheet)

Needs a store or TestFlight build of this branch (a new app extension and the App Group
`group.app.ondevice.sidekick`; EAS creates both on the Apple account).

1. **[DEVICE: iPhone share sheet]** In Safari open a page, tap Share. "Sidekick" is among the apps. Tap it. Pass: a panel says "Saved. Open Sidekick to use it." and closes by itself.
2. **[DEVICE: iPhone share sheet]** Open Sidekick. Pass: the link is in the message box (not sent). Send it as usual.
3. **[DEVICE: iPhone share sheet]** Repeat with a photo from Photos (Pass: it is attached as a picture, asked about when sent), a PDF from Files (Pass: attached as a file), and selected text from Notes.
4. **[DEVICE: iPhone share sheet]** A file over 40 MB. Pass: Sidekick says it couldn't open the file by name, nothing hangs.
5. **[DEVICE: iPhone share sheet]** Share, then wait over a day without opening Sidekick. Pass: that share is gone.
   The extension cannot open Sidekick for you; iOS does not allow it.
