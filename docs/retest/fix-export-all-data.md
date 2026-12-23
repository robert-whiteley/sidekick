# Phone retest: export, backup and delete hold everything

Emulator rows: `rows:export` in scripts/emu-rows/rows.py. By hand only what is marked **phone**.

| Row | Do                                                                                                            | Expect                                                                                                                                                                              |
| --- | ------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| X1  | Name a place, keep a routine, change a setting, schedule a message, then Settings, Privacy, Export everything | memory.json in memory.zip has namedPlaces, locationTrack, routines, settings, waitingToSend, besides the chats, facts, people and reminders. No password, token or voiceprint in it |
| X2  | Settings, Privacy, Backup and restore                                                                         | The page says messages waiting to send come back as drafts, and that the location history and named places are not in a backup                                                      |
| X3  | Schedule a message, save a backup file, delete everything, restore the file                                   | The chat ends with the message and its card, not sent. After its time has passed and Sidekick was reopened, it is still not sent. Send on the card sends it; Cancel drops it        |
| X4  | **phone (iPhone)** Use the camera, keep a receipt sheet, then Delete everything                               | After the restart Memory and Storage show nothing, and a new export holds no camera picture and no sheet                                                                            |
| X5  | **phone (Google sign-in)** Back up to Google Drive with no backup passphrase set                              | The zip in Drive has the memories and photos, and no locationTrack, namedPlaces, settings or waitingToSend                                                                          |

X4 without an iPhone: `ios-sim.yml` with `check: wipe` puts a marked file in each folder, runs "Delete everything" and lists what is left.
