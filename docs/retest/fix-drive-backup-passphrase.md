# fix/drive-backup-passphrase

A backup goes to Google Drive only encrypted, so it needs a passphrase. All rows need a real Google sign-in, so a phone. [DEVICE]

| Row | Do                                                                                           | Expect                                                                    |
| --- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| D1  | Turn on Back up to Google Drive with no passphrase set, open Settings, Privacy               | "A backup needs a passphrase…", a Set a passphrase button, no Back up now |
| D2  | Say "back up to Google Drive now" with no passphrase                                         | Told that it waits for a passphrase; no new file in Drive                 |
| D3  | Set a passphrase, tap Back up now                                                            | A new `.sidekick` file in Drive; an older `.zip` is still there           |
| D4  | With an older `.zip` in Drive, tap Delete the older backups, then Cancel; again, then Delete | Cancel keeps it; Delete removes only the `.zip` files Sidekick made       |
| D5  | Restore from Google Drive with that passphrase                                               | The data is back                                                          |
