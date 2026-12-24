# Proposed changes to the privacy policy

For the owner to approve with the release that has the encrypted Drive backup. Nothing here is live: `docs/privacy-policy.md` and the store-hosted page are unchanged.

## 1. What an export and a backup hold

Now:

> You can see and delete any of it in the app (Memory, Storage and Privacy settings). You can export everything to a file. Uninstalling Sidekick deletes all of it.

Proposed:

> You can see and delete any of it in the app (Memory, Storage and Privacy settings). You can export it to a folder you choose: the export is not encrypted and includes where you have been and the places you named, but not voiceprints, passwords, keys or sign-ins. You can also make a backup, which is always encrypted with a passphrase you choose; the location history and the places you named are left out of it. Uninstalling Sidekick deletes what is on the phone, but not the exports and backups you saved elsewhere.

Why: the export now holds the location history and the named places, and an uninstall never removed files saved outside the app.

## 2. Google Drive backup

Now:

> **Google Drive backup:** uploads your exported backup file to your Drive. Sidekick can only see files it created.

Proposed:

> **Google Drive backup:** uploads a backup to your Drive, encrypted on your phone with a passphrase you choose. Without a passphrase nothing is uploaded. We never receive the passphrase, and nobody can recover it if you forget it. Sidekick can only see files it created. Earlier versions could upload a backup that was not encrypted; such a file stays in your Drive until you delete it, which you can do in the app.

Why: only encrypted backups are uploaded now.

## 3. A loose sentence about location

Now:

> Where you have been, if you turn on location: places are kept as points on the phone and named using a list of towns built into the app.

Proposed:

> Where you have been, if you turn on location: places are kept as points on the phone and named using a list of towns built into the app. This list of points leaves the phone only in an export you make yourself. A backup leaves out the location history, but a memory in it can still say where it was made.

Why: "kept as points on the phone" can be read as "never in a file". A weather question also sends a rounded position when online lookup is on; the policy already says that under "Weather".
