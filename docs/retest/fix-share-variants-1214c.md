# Retest: every build variant takes the same shares (fix/share-image-variants-1214c)

Nothing here was tried on a phone. Android, Pixel 5. Phone result on b80f74c: a picture shared from the Files app listed only the store build of Sidekick, not the replay build; text links listed both.

What was found (14 Dec): the replay and debug builds are built from the same generated main activity as the store build, with the same share filters (`plugins/with-share-target.js`: SEND for text, pictures, documents, audio, video and any file). Nothing variant-specific edits them: the replay script (`patch-replay-id.sh`) changes only the debug build type's id and name, and the debug manifest adds only the replay camera activity. So the manifest cause was not found by reading. What the filters did lack is SEND_MULTIPLE, which a Files app or gallery uses for a multi-selection (even a single picked file in some versions), so the picture case could differ between apps and installs.

What changed: the plugin adds SEND_MULTIPLE for the same types (Sidekick takes the first file, as for a single send); a test pins the filters and that no variant file touches them; `scripts/check-share-filters.mjs` reads the built APK's manifest (`aapt2 dump xmltree`) and fails the build when any share filter is missing, run in `ci.yml` for the release APK and in `replay-apk.yml` for the replay APK.

1. **[DEVICE: Pixel 5, the replay build installed next to the store build]** In the Files app open a picture, tap Share. Pass: both "Sidekick" and "Sidekick Replay" are listed (scroll the app row or tap "More" if the row is full). Choose the replay build: the chat opens with the picture.
2. **[DEVICE: Pixel 5]** In the Files app select two pictures, tap Share. Pass: both builds are listed; the chat opens with the first picture.
3. **[DEVICE: Pixel 5]** Share a link from the browser and a PDF from the Files app. Pass: both builds listed, as before.
4. **If the replay build is still missing for a picture:** note the Files app's version and the output of `dumpsys package` for the replay package's share filters (the owner's check, not a Claude session's); the CI step above means the manifest is then not the cause.
