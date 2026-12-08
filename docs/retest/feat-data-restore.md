# Phone retest: backup and restore (branch `feat/data-restore`)

Not tried on a real phone. Needs a build with the native part (after 1.0.5); on an older build
the page says "This version of the app can't do backups yet" and that is the pass for that build.

Watch the log with `adb logcat -s ReactNativeJS | grep '\[backup\]'` (Android) or Console (iPhone).

## 1. Make a backup file (Android and iPhone)

1. **[EMU]** Have some data first: a few questions, a photo question, a saved fact, a reminder, a routine,
   one named person (Listen), "How Sidekick answers" set to something.
2. **[EMU]** Settings → Privacy → Backup and restore. Type a passphrase twice (8+ characters), Set passphrase.
3. **[EMU]** Save a backup file, choose a folder (Downloads / Files).
4. **[EMU]** Pass: the page says `Saved "Sidekick backup <date>.sidekick" (… MB)`; the file is in the
   folder; the log has `[backup] format check passed` then
   `[backup] made: N rows, M files, … MB, … ms sealing`.
   Fail: `[backup] format check FAILED` (this build's encryption differs from the reference:
   report it, do not use backups from this build).
5. **[EMU]** Open the file in a text viewer: after the first line `SIDEKICK-BACKUP` nothing is readable.
6. **[DEVICE: sealing time on the Pixel]** Result 7 Dec 2026 (Pixel 5): **FAIL**. No backup made. "Save a backup file" (passphrase set, Documents folder picked) logs `[backup] format check FAILED` and nothing else. formatWorks (src/backup/self-check.ts) threw no error, so one of its checks came back false: wrong-passphrase refusal, files === 2, or the manifest text. It does not log which one. Build d00fc85. Note the sealing time and file size on the Pixel 5 (the key takes about 1 to 2 s; then the
   files at disk speed).

## 2. Restore on the same phone

1. **[EMU]** Settings → Privacy → Delete everything (or reinstall), set the app up again.
2. **[EMU]** Backup and restore → Restore from a file → pick the file → type a WRONG passphrase → Restore
   this backup → Restore. Pass: "That passphrase doesn't open this backup", nothing changed, the
   file is still chosen.
3. **[EMU]** Type the right passphrase. Pass: "Restored N items and M files. Restarting Sidekick…", the
   app restarts, log `[backup] restored: N rows, M files, … ms`.
4. **[DEVICE: voiceprint: a spoken question]** Check: the chat shows the earlier exchanges; Memory has the facts, people (with names), notes
   and reminders; the photo opens from its chat bubble; the routine is listed and fires;
   "How Sidekick answers" is back; a spoken question is still recognised as yours (voiceprint).
5. **[EMU]** Ask something only memory knows ("what is my dentist called?"). The first try may search by
   words only; after a minute idle (log `[embed] N items`) search by meaning works again.
6. **[EMU]** If the app does not restart by itself: the page says "Restored. Close Sidekick and open it
   again". Report which phone; the data must be there after reopening.
7. **[EMU]** Phone search folders are empty after a restore on purpose: pick them again.

## 3. Files that must be refused

**[EMU]**

- Pick any other file (a PDF): "This file is not a Sidekick backup."
- Cut a backup file short on a computer (`head -c 100000`): "damaged or incomplete. Nothing was changed."

## 4. Across phones

**[DEVICE: a second phone and an iPhone]**

Make the file on the Pixel, restore it on the iPhone, and the other way round. Pass: as in 2.
This is the real check that Android and iPhone write the same bytes (the builds each open the
same reference file first, but a whole backup has not crossed phones yet).

## 5. Google Drive (Android, with Drive backup connected)

1. **[DEVICE: Google Drive, a real account]** Result 7 Dec 2026 (Pixel 5): **FAIL**. Blocked: turning on Back up to Google Drive opens the account chooser; after picking the test account, it closes and the switch stays off. No log line and no message, because connectGoogle (src/integrations/google.ts) drops the error. The likely cause is that the replay package or debug signing key is not registered with the Google OAuth client, but that is not confirmed. With a passphrase set: Settings → Privacy → Google Drive backup → Back up now. Pass: Drive
   shows `Sidekick backup <date>.sidekick`.
2. **[DEVICE: Google Drive, a real account]** Result 7 Dec 2026 (Pixel 5): **FAIL**. Blocked: Drive could not be connected (see row 1). Backup and restore → Restore from Google Drive: the file is listed with its date and size;
   tap it, type the passphrase, restore as in 2.
3. **[DEVICE: Google Drive, a real account]** Result 7 Dec 2026 (Pixel 5): **FAIL**. Blocked: Drive could not be connected (see row 1). Without a passphrase (Forget passphrase on this phone): Back up now uploads the `.zip` as
   before, the Privacy page says these can't be restored in the app, and the Drive list on the
   Backup page does not show the zip.
4. **[DEVICE: a second phone, real account]** On a second Android phone signed in to the same Google account, after turning on "Back up to
   Google Drive" in Connections: the list shows the first phone's `.sidekick` files.

## 6. By chat

**[EMU]**

"Make an encrypted backup file of my Sidekick data" → the Backup page opens and the reply says
what to tap. The passphrase is never asked for in the chat.

## 7. The format check on the Pixel 5 (branch `claude/backup-fixes`)

Watch: `adb logcat -s ReactNativeJS SidekickBackup | grep -E 'backup|google'`.

1. **[DEVICE: Pixel 5, Android below 13]** Backup and restore → Save a backup file → choose a folder. Pass: four lines
   `[backup] check wrong passphrase refused: ok`, `right passphrase opens: ok`, `file count is 2: ok`,
   `manifest text matches: ok`, then `[backup] format check passed` and `[backup] made:`. Fail: the line
   that says FAILED names the check; `code io, <Error kind>` is a native error (also in logcat tag `SidekickBackup`).
2. **[DEVICE: Pixel 5, Google account]** Settings → Connections → Google Drive backup → Back up to Google Drive, with the owner step done
   (docs/store/oauth-verification.md, "Replay and other debug builds"). Pass: consent screen, switch stays on.
3. **[DEVICE: Pixel 5, Google account]** Same switch before the owner step (or with a wrong account setup). Pass: the switch stays off, a red line
   under it says Google does not recognise this build, and the log has `[google] drive sign-in failed: ... status 10`.
