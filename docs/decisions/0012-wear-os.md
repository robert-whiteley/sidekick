# 12. Wear OS: the phone's half is built, the watch app is designed and waits

Date: 2026-12-05 · Status: phone relay built (untested with a watch); watch app not built, deferred
by the owner on 21 Dec 2026 (decision 17)

## The wish

Tap the watch, speak, and get Sidekick's answer on the watch. The watch does no thinking: the
question goes to the phone app over the Wearable Data Layer (Google Play services, free) and the
answer comes back.

## Why the watch app is not in this change

The brief was: if it cannot be built and verified in CI to a shippable standard, deliver the phone
side and a design note rather than a broken watch app. It cannot, for four reasons, none of them
about the code being hard:

1. **Nothing can prove it works.** The Data Layer only carries messages between a paired watch and
   phone. Pairing needs the watch's companion app from the Play Store and a signed-in Google account
   on both; GitHub's runners can start a Wear emulator, but not pair one. CI could compile the watch
   app and run its unit tests, and nothing more. The first real run would be on the owner's wrist.
2. **It is a second app to release.** A Wear app is its own Gradle application module and its own
   bundle, uploaded to its own Play track (Wear OS), with its own version codes. The project's
   Android folder is generated at build time and `eas build` makes one bundle; release.yml,
   next-build-number.mjs and the Play scripts would all need a second artifact, signed with the same
   upload key, which EAS holds.
3. **It needs the owner in the Play Console.** Wear OS has to be added as a form factor (Advanced
   settings → Form factors), with Wear screenshots and a Wear review, before any track accepts a
   watch bundle.
4. **Speech on the watch is a decision, not a detail.** See "Voice" below.

So a watch app written here would be untested code behind an unbuilt release path.

## What is built: the phone relay

`WearRelay.kt` (native) and `src/features/ask/wear-relay.ts`. It is inert until a Sidekick watch app
exists: the Data Layer only delivers messages from an app with the same package name and signing
key.

- A message on `/sidekick/ask` carries `<id>\n<question>` as plain text (the watch makes the id; a
  question is cut at 2,000 characters).
- With the app's screen alive, the question goes into the one chat exactly like a typed one
  (`chatBridge.send`), so the model decides what to do with it through the same tools, and it is in
  the chat history like any other.
- When the answer is written, its words go back on `/sidekick/answer` as
  `<id>\n<status>\n<text>`: `answer` with the words (the first 4,000 characters), `failed` when it
  was stopped, failed, had no words (a card or a picture) or took more than 3 minutes (the watch
  then says the answer is on the phone), `closed` when Sidekick is not open on the phone (nothing
  was asked).
- Nothing goes online: the Data Layer is Bluetooth or the local network between the user's own two
  devices. No new permission.

Tested: the wire format and the routing (Kotlin, `WearWireTest`), and the chat round trip with a
stand-in chat (`__tests__/wear-relay-test.ts`). Not tested: any message from a real watch.

Known gaps in the relay, to close with the watch app:

- **App closed.** With Sidekick not running, the watch is told `closed`. Android does not let a
  background service open the app's screen. The listen service can already answer a spoken question
  without the screen (`AskRoute`); giving the relay that route (the answer as text instead of
  speech) is the next step, and it needs Listen to be on.
- **Confirmations.** An action that asks for a tap (Approve, Send) waits in the phone's chat; the
  watch gets `failed` after 3 minutes. The watch should say "confirm on your phone" sooner: the
  relay needs to pass on that a card is waiting.
- **One at a time.** The relay follows the end of the chat; a second message sent on the phone
  before the answer is done hides the first answer from it (the watch gets `failed`).

## The watch app, as it should be built

- **Module:** `wear/` Gradle application module added by a config plugin (written at prebuild, like
  the iPhone widget target), package `app.ondevice.sidekick`, `android.hardware.type.watch`,
  minimum Wear OS 3 (API 30), not standalone (`com.google.android.wearable.standalone` false).
  Compose for Wear OS and one Tile (androidx.wear, Apache-2.0).
- **Screens:** a Tile with one button, "Ask". It opens one screen: listening → "Asking the phone…" →
  the answer as scrolling text, with a button to hear it (the watch's own text-to-speech) and one
  to ask again. `closed` shows "Open Sidekick on your phone"; `failed` shows "The answer is on your
  phone".
- **Voice (the decision):** two ways to turn speech into the question.
  - The watch's own recogniser (`RecognizerIntent`): a few lines, but it is Google's speech service
    and may send the audio to Google. Sidekick's promise is that the voice goes nowhere.
  - Record on the watch and send the audio to the phone (`ChannelClient`), where Sidekick's own
    speech model writes it down. Keeps the promise; costs a second message type on the relay and a
    few seconds more.
    The second is the one that fits the app. The relay's text message stays for typed questions and
    for testing.
- **Release:** a second job in release.yml builds `:wear:bundleRelease`, signs it with the upload
  key (downloaded from EAS for the job), and uploads it to the `wear:internal` track with
  `scripts/play-api.mjs`; version code = the phone's + 1,000,000,000 so the two never collide.
- **Checks:** unit tests for the wire format on the watch side against the same cases as
  `WearWireTest`; a Wear emulator job that starts the app and reads the Tile (no pairing); the
  round trip on a real watch by hand (`docs/retest`).

## What the owner would need to do, when it is built

1. Play Console → the app → Advanced settings → Form factors → add Wear OS, and accept its review
   terms.
2. Add Wear screenshots to the store listing (one is enough; from the emulator job).
3. Try it on a watch.
