# Phone retest: backup and restore (branch `feat/data-restore`)

Not tried on a real phone. Needs a build with the native part (after 1.0.5); on an older build
the page says "This version of the app can't do backups yet" and that is the pass for that build.

Watch the log with `adb logcat -s ReactNativeJS | grep '\[backup\]'` (Android) or Console (iPhone).

## 1. Make a backup file (Android and iPhone)

1. Have some data first: a few questions, a photo question, a saved fact, a reminder, a routine,
   one named person (Listen), "How Sidekick answers" set to something.
2. Settings → Privacy → Backup and restore. Type a passphrase twice (8+ characters), Set passphrase.
3. Save a backup file, choose a folder (Downloads / Files).
4. Pass: the page says `Saved "Sidekick backup <date>.sidekick" (… MB)`; the file is in the
   folder; the log has `[backup] format check passed` then
   `[backup] made: N rows, M files, … MB, … ms sealing`.
   Fail: `[backup] format check FAILED` (this build's encryption differs from the reference:
   report it, do not use backups from this build).
5. Open the file in a text viewer: after the first line `SIDEKICK-BACKUP` nothing is readable.
6. Note the sealing time and file size on the Pixel 5 (the key takes about 1 to 2 s; then the
   files at disk speed).

## 2. Restore on the same phone

1. Settings → Privacy → Delete everything (or reinstall), set the app up again.
2. Backup and restore → Restore from a file → pick the file → type a WRONG passphrase → Restore
   this backup → Restore. Pass: "That passphrase doesn't open this backup", nothing changed, the
   file is still chosen.
3. Type the right passphrase. Pass: "Restored N items and M files. Restarting Sidekick…", the
   app restarts, log `[backup] restored: N rows, M files, … ms`.
4. Check: the chat shows the earlier exchanges; Memory has the facts, people (with names), notes
   and reminders; the photo opens from its chat bubble; the routine is listed and fires;
   "How Sidekick answers" is back; a spoken question is still recognised as yours (voiceprint).
5. Ask something only memory knows ("what is my dentist called?"). The first try may search by
   words only; after a minute idle (log `[embed] N items`) search by meaning works again.
6. If the app does not restart by itself: the page says "Restored. Close Sidekick and open it
   again". Report which phone; the data must be there after reopening.
7. Phone search folders are empty after a restore on purpose: pick them again.

## 3. Files that must be refused

- Pick any other file (a PDF): "This file is not a Sidekick backup."
- Cut a backup file short on a computer (`head -c 100000`): "damaged or incomplete. Nothing was changed."

## 4. Across phones

Make the file on the Pixel, restore it on the iPhone, and the other way round. Pass: as in 2.
This is the real check that Android and iPhone write the same bytes (the builds each open the
same reference file first, but a whole backup has not crossed phones yet).

## 5. Google Drive (Android, with Drive backup connected)

1. With a passphrase set: Settings → Privacy → Google Drive backup → Back up now. Pass: Drive
   shows `Sidekick backup <date>.sidekick`.
2. Backup and restore → Restore from Google Drive: the file is listed with its date and size;
   tap it, type the passphrase, restore as in 2.
3. Without a passphrase (Forget passphrase on this phone): Back up now uploads the `.zip` as
   before, the Privacy page says these can't be restored in the app, and the Drive list on the
   Backup page does not show the zip.
4. On a second Android phone signed in to the same Google account, after turning on "Back up to
   Google Drive" in Connections: the list shows the first phone's `.sidekick` files.

## 6. By chat

"Make an encrypted backup file of my Sidekick data" → the Backup page opens and the reply says
what to tap. The passphrase is never asked for in the chat.
