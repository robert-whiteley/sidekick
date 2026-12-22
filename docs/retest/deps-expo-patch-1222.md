# Retest: Expo SDK 58 patch updates of 22 December (deps/expo-patch-1222)

Native code changed (`expo-modules-core`, `@expo/ui`, `expo-sharing`), so the runtime version changes: this reaches phones with a store build, not with an over-the-air update. Nothing here was tried on a phone.

What changed that touches the app:

- `expo-router`: titles and options set with `<Stack.Screen options>` inside a screen are applied differently.
- `expo-modules-core` (Android): two fixes, a main-thread deadlock and a "Cannot return shared object" error.
- `expo-sharing` (Android): text and file shared together into an app. Sidekick has its own share intake and uses `expo-sharing` to send only, so this should change nothing.
- `expo-updates` and `expo-app-intents`: no code of their own changed, only the versions they depend on.

## Both phones

1. **[DEVICE]** Open Settings → Storage, Erase, a saved person, a note, and the in-app web search. Pass: each has its own title in the app's language, never a route name such as `person/[id]`, and Back returns to where you were.
2. **[DEVICE]** With the app closed, open `sidekick://settings/backup`, then go back. Pass: the right screen and title.
3. **[DEVICE]** Close and open the app three times, once after force-stopping it. Pass: it starts each time and the chat is there.
4. **[DEVICE]** Share a chat, and save a document from an answer. Pass: the system share sheet opens with the file.
5. **[DEVICE]** Settings → restore a backup made on this version. Pass: the app reloads itself and the data is back (`expo-updates` does the reload).

## Android

6. **[DEVICE]** Take a photo, play a video moment, and record a voice question. Pass: no freeze, no "Cannot return shared object" in the log.
7. **[DEVICE]** Share a picture with a caption from another app to Sidekick. Pass: the same as before the update.

## iPhone

8. **[DEVICE]** In Shortcuts, run a Sidekick shortcut, and start one by Siri. Pass: the app opens and does it.
9. **[DEVICE]** Share a web page to Sidekick. Pass: it arrives in the chat.
