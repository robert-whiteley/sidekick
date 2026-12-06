# Phone retest: moving to a new phone (branch `feat/data-transfer`)

Not tried on a real phone. Needs two phones with a build that has backups
(`docs/retest/feat-data-restore.md` first).

## 1. Android to Android (Quick Share)

1. **[DEVICE: Quick Share between two phones]** Old phone: Settings → Privacy → Backup and restore, passphrase set. Tap "Send a backup to
   another phone". Pass: the status counts items, then says "Encrypting…", then the phone's
   share sheet opens with the file `Sidekick backup <date>.sidekick`; log
   `[backup] made: N rows, M files, … MB`.
2. **[DEVICE: Quick Share between two phones]** Choose Quick Share and the new phone; accept there. The file lands in Downloads.
3. **[DEVICE: a second phone]** New phone: install Sidekick, finish set-up. Then either
   - Files → Downloads → long-press the file → Share → Sidekick. Pass: Sidekick opens on the
     Backup page with the file named and a passphrase box (not as a chat attachment); or
   - Settings → Privacy → Backup and restore → Restore from a file → pick it.
4. **[DEVICE: a second phone]** Type the passphrase, Restore this backup, Restore. Pass: as in the restore retest, step 2.4.
5. **[EMU]** A backup over 400 MB shared to Sidekick: the chat says the file is too big. Pass: "Restore
   from a file" still restores it.

## 2. iPhone to iPhone (AirDrop)

1. **[DEVICE: iPhone AirDrop]** Old iPhone: "Send a backup to another phone" → AirDrop → the new iPhone.
2. **[DEVICE: iPhone AirDrop]** New iPhone: the file opens in Files (save it there if asked). In Sidekick: Restore from a
   file → pick it → passphrase → restore.

## 3. Android to iPhone, iPhone to Android

**[DEVICE: an iPhone and another phone]**

Send the file any way both phones have (a cable and a computer, a memory stick, an online
drive the user picks). Restore as above. Pass: the same result; this is the first real check
that the two phones' files are the same.

## 4. The made file is tidied

**[EMU]**

On the old phone, a day later, open the Backup page. Pass: the app's storage use has dropped by
the backup's size (Storage screen), and sending again makes a new file.
