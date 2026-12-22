# Google sign-in for Gmail send and Drive backup: owner steps, click by click

You decided this on 21 Dec 2026 (`docs/decisions/0017-owner-decisions-1221.md`). The app side is
built. Android uses Google Play services' own sign-in (`GoogleAuth.kt`), and iPhone uses Google's own
sign-in page in Apple's sign-in sheet (`src/integrations/google.ts`, `GoogleSignIn.swift`). What is
left is in Google's and Apple's consoles, and only you can sign in there. Each step gives the page to
open, what to click and what to paste. Nothing here needs a card or a payment.

**Does it cost money? No.** Sidekick asks Google only for:

| Scope (paste exactly)                        | What it allows                                         | Google's class    | Review                                                                                |
| -------------------------------------------- | ------------------------------------------------------ | ----------------- | ------------------------------------------------------------------------------------- |
| `https://www.googleapis.com/auth/gmail.send` | Send an email the person approved. It can't read mail. | **Sensitive**     | Free brand and scope verification: a privacy policy, a demo video and a justification |
| `https://www.googleapis.com/auth/drive.file` | Only the backup files Sidekick itself created          | **Non-sensitive** | None beyond brand verification                                                        |
| `https://www.googleapis.com/auth/tasks`      | Google Tasks sync, a feature that already exists       | **Sensitive**     | Free, in the same submission as gmail.send                                            |

Only **restricted** scopes need the yearly security assessment (CASA) by a paid outside assessor.
For Gmail those are the read, modify and full-mailbox scopes, and for Drive it is full `drive`.
Sidekick asks for none of them, and `GoogleAuth.kt` refuses any scope outside this table. Google's
own FAQ says: "Google does not charge the developer any fees for security assessment". The cost
people mention is the assessor's fee, and it applies only to restricted scopes.

Until verification is approved, the app still works for up to 100 **test users** you add (Step 6).
They see a "Google hasn't verified this app" screen first. Everyone else gets the app without the
Google features, which stay off by default. Nothing else in the app depends on signing in.

**Values used below.** Copy them from here.

| What                                 | Value                                                                                                                                  |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| Google Cloud project                 | `sidekick-515813`                                                                                                                      |
| Android package (store)              | `app.ondevice.sidekick`                                                                                                                |
| Android package (replay test build)  | `app.ondevice.sidekick.replay`                                                                                                         |
| Play app-signing SHA-1               | `AC:A1:1D:0F:B9:5A:1B:4B:6B:F2:33:52:7F:AF:C2:56:60:5D:E8:3A` (read from Play's own copy of build 37, the Play APK run of 21 Dec 2026) |
| Play app-signing SHA-1, Android 17+  | `47:C2:76:19:49:CF:5B:5F:2D:26:FE:10:A6:8A:2D:6A:E0:64:2F:F4` (the same copy signs Android 17 and later phones with this newer key)    |
| Upload key SHA-1                     | Read it in Play Console, Step 2 (no keystore is in the repo, and EAS holds it)                                                         |
| Debug key SHA-1 (replay build)       | `5E:8F:16:06:2E:A3:CD:2C:4A:0D:54:78:76:BA:A6:F3:8C:AB:F6:25` (read from the Replay APK run's log, 15 Dec 2026)                        |
| iOS bundle ID                        | `app.ondevice.sidekick`                                                                                                                |
| Apple Team ID                        | `8PBS672H8Y`                                                                                                                           |
| App Store ID                         | `6838426860`                                                                                                                           |
| App home page                        | `https://robert-whiteley.github.io/sidekick-site`                                                                                      |
| Privacy policy (the store listings') | `https://robert-whiteley.github.io/sidekick-site/privacy`                                                                              |
| Authorised domain                    | `robert-whiteley.github.io`                                                                                                            |
| Developer contact email              | `info@sashy.ai`                                                                                                                        |

The Android client ID `589193178601-soll8g1g6m3krjvcidu3jnl57f69kjfp.apps.googleusercontent.com` is
already in `app.json`. Client IDs are public, not secrets, and they live in `app.json`
`expo.extra.google`.

## Step 1. Turn on the three APIs (2 minutes)

Open each link, check the project picker at the top says **sidekick-515813**, and click
**Enable**. If the page says **Manage** instead, the API is already on.

1. Gmail API: https://console.cloud.google.com/apis/library/gmail.googleapis.com?project=sidekick-515813
2. Google Drive API: https://console.cloud.google.com/apis/library/drive.googleapis.com?project=sidekick-515813
3. Google Tasks API: https://console.cloud.google.com/apis/library/tasks.googleapis.com?project=sidekick-515813

## Step 2. Copy the Play signing SHA-1s (2 minutes)

Open Play Console → your app → **Test and release → App integrity → App signing**. The link is a
best guess:
`https://play.google.com/console/u/0/developers/6582912466877904203/app/4974018181388560460/keymanagement`

- **App signing key certificate → SHA-1 certificate fingerprint**: this is the key that signs every
  copy installed from Play. It should read `AC:A1:1D:0F:B9:5A:1B:4B:6B:F2:33:52:7F:AF:C2:56:60:5D:E8:3A`
  (read from Play's own signed copy of build 37). If the Console shows another value, use the
  Console's in Step 3 line A and tell Claude. Play also signs the same copy with a second, newer key
  for Android 17 and later phones (`47:C2:76:…`, line A2); the page may list it under key upgrade.
- **Upload key certificate → SHA-1 certificate fingerprint**: copy it too. You only need it if you
  sideload an EAS build that did not come through Play.

## Step 3. Android clients (5 minutes)

Open https://console.cloud.google.com/auth/clients?project=sidekick-515813 (Google Auth Platform →
Clients).

Each Android client holds **one** package and **one** SHA-1, so each line below is its own client.
First open the existing Android client. If its package is `app.ondevice.sidekick` and its SHA-1 is
the Play app-signing one, line A is done. If it has another SHA-1 (for example the upload key's),
keep it: it covers sideloaded EAS builds, so do line A as a new client.

For each line: click **+ Create client**, set Application type to **Android**, fill in the fields,
then click **Create**.

| Line | Name                          | Package name                   | SHA-1 certificate fingerprint                                 |
| ---- | ----------------------------- | ------------------------------ | ------------------------------------------------------------- |
| A    | `Sidekick Android (Play)`     | `app.ondevice.sidekick`        | `AC:A1:1D:0F:B9:5A:1B:4B:6B:F2:33:52:7F:AF:C2:56:60:5D:E8:3A` |
| A2   | `Sidekick Android 17+ (Play)` | `app.ondevice.sidekick`        | `47:C2:76:19:49:CF:5B:5F:2D:26:FE:10:A6:8A:2D:6A:E0:64:2F:F4` |
| B    | `Sidekick Android (upload)`   | `app.ondevice.sidekick`        | the upload key SHA-1 (Step 2), only if no client has it yet   |
| C    | `Sidekick replay (debug)`     | `app.ondevice.sidekick.replay` | `5E:8F:16:06:2E:A3:CD:2C:4A:0D:54:78:76:BA:A6:F3:8C:AB:F6:25` |

Leave **Enable custom URI scheme** off. Android finds the client from the package and the signing
key, so nothing goes back into the app for these. Line C uses Android's shared debug key, which is
fine for a test client that only test users can sign in to.

## Step 4. iPhone client (3 minutes), then send me one line

On the same Clients page click **+ Create client** and set Application type to **iOS**:

- Name: `Sidekick iPhone`
- Bundle ID: `app.ondevice.sidekick`
- App Store ID: `6838426860`
- Team ID: `8PBS672H8Y`

Click **Create**. The dialog shows a **Client ID** ending in `.apps.googleusercontent.com`. Copy it
and paste it to Claude in the chat. Claude puts it in `app.json` as
`expo.extra.google.iosClientId` and ships it in the next build. Until then the iPhone shows the
Google connections as "Not on iPhone yet". You don't need the iOS URL scheme the dialog also shows:
Sidekick works it out from the client ID.

## Step 5. Branding (the consent screen) (5 minutes)

Open https://console.cloud.google.com/auth/branding?project=sidekick-515813, fill in each field,
then click **Save**:

- **App name:** `Sidekick`
- **User support email:** pick your own address from the list (Google lists only you and the
  Groups you own).
- **App logo:** `assets/icon.png` from the repo (1024 px). Google wants a square image of 120 px
  or more. A new logo restarts brand review, so upload it once.
- **Application home page:** `https://robert-whiteley.github.io/sidekick-site`
- **Application privacy policy link:** `https://robert-whiteley.github.io/sidekick-site/privacy`
- **Application terms of service link:** leave empty.
- **Authorised domains → Add domain:** `robert-whiteley.github.io`
- **Developer contact information:** `info@sashy.ai`

The site already carries a Search Console verification tag (`scripts/build-site.mjs`). If the
page says the domain is not verified, open https://search.google.com/search-console, add the
property `https://robert-whiteley.github.io/sidekick-site/` and choose **HTML tag**. The tag is
already on the pages, so click **Verify**. If Google still insists on the whole domain, tell Claude:
that needs a page at `https://robert-whiteley.github.io/` (a separate repository), which Claude may
not create without you.

## Step 6. Audience and test users (2 minutes)

Open https://console.cloud.google.com/auth/audience?project=sidekick-515813.

1. **User type:** External.
2. **Test users → + Add users:** add the Google account on the Pixel 5 and any account you test with
   on an iPhone. Click **Save**.
3. Leave **Publishing status** on **Testing** until Step 8 is submitted, then click **Publish app**
   (production). With sensitive scopes this starts verification, and the app keeps working for test
   users while it runs.

## Step 7. Data access (the scopes) (2 minutes)

Open https://console.cloud.google.com/auth/scopes?project=sidekick-515813 and click **Add or remove
scopes**. In **Manually add scopes**, paste these three lines and click **Add to table**, then
**Update**, then **Save**:

```
https://www.googleapis.com/auth/gmail.send
https://www.googleapis.com/auth/drive.file
https://www.googleapis.com/auth/tasks
```

Check the table. `drive.file` is listed under non-sensitive scopes, `gmail.send` and `tasks` under
sensitive scopes, and **nothing appears under restricted scopes**. If a restricted scope is in the
table, remove it: the app never asks for one.

For each sensitive scope the page asks **How will the scopes be used?** Paste:

**gmail.send**

```
Sidekick is an on-device assistant. When the user asks it to email someone ("email Jo that I'm running late"), it shows the draft in the chat. Only after the user reads it and taps Send, or says "send it" after hearing it read back, does it send that one email from the user's Gmail account. The app cannot read, list or delete mail, which is why we ask for gmail.send and not a broader scope. The email goes straight from the phone to the Gmail API; we have no server and store nothing.
```

**tasks**

```
Users can keep the to-dos they approve in Sidekick in Google Tasks and see tasks added elsewhere. Sidekick reads and writes the user's task lists for this two-way sync only while the user has the Google Tasks switch on. Data goes directly between the phone and the Tasks API and is never sent to us.
```

`drive.file` needs no justification: it is non-sensitive. If the form asks anyway, paste:

```
Users can back up their Sidekick backup file to their own Google Drive. drive.file lets the app see only the backup files it created, not the rest of the user's Drive.
```

## Step 8. Demo video and submit (record 3 minutes, submit 5 minutes)

Record one screen video on the Pixel 5 with a test Google account, English on screen, using made-up
data only. The local session can record it with `adb shell screenrecord` while you speak, or you
can use the phone's own screen recorder. Upload it to YouTube as **Unlisted** with the title
`Sidekick – Google sign-in demo for Google verification`.

What it must show, in order:

1. **0:00** Open Sidekick. Say: "Sidekick runs on the phone. The Google features are optional and
   off by default."
2. **0:10** Settings → Connections → **Email** → turn on **Send emails from Sidekick**. Google's
   account chooser and consent screen appear, with the app name **Sidekick** and the line "Send
   email on your behalf". Hold on that screen for 3 seconds, then allow.
3. **0:35** In the chat type `Email Jo Test that the meeting moved to 3pm` (use a second test
   address). The draft card appears. Tap **Send**. Open that account's Gmail in a browser and show
   the email arrived. Say: "Sidekick only sends emails the user approves. It cannot read the inbox."
4. **1:15** Settings → Connections → **Google Drive backup** → **Back up to Google Drive**. The
   consent screen shows "See, edit, create and delete only the specific Google Drive files you use
   with this app". Allow it, run a backup, then open drive.google.com and show the single backup file.
5. **1:50** Settings → Connections → **Google Tasks** → turn on sync, allow, and approve a to-do in
   the chat. Show it at tasks.google.com.
6. **2:30** Turn the switches off and show https://myaccount.google.com/permissions, where access
   can be removed.

Google sometimes asks to see the **client ID** on the consent page. If it does, record step 2 on an
iPhone once Step 4 is done. Apple's sign-in sheet shows Google's own page at accounts.google.com, and
Google's reviewer accepts that.

Then open https://console.cloud.google.com/auth/verification?project=sidekick-515813 (Verification
center), click **Prepare for verification** (or **Submit for verification**), paste the YouTube link
in the demo video field, check that the justifications from Step 7 are there, and click **Submit**.
Google emails `info@sashy.ai` with any questions. Brand review usually takes 2 to 3 business days,
and sensitive scopes a few days to a few weeks.

## Step 9. Tell Claude

Send Claude the iPhone client ID (Step 4) and say "Google set up". Claude then:

- puts the iPhone client ID in `app.json` and builds;
- runs `docs/retest/feat-google-signin.md` on the Pixel 5 (and an iPhone when one is connected);
- marks the ledger items `backup-drive-connect` and `app-google-signin-ios` from the results.

## What only you can do, in one list

1. Enable the three APIs (Step 1).
2. Copy the two SHA-1s from Play Console (Step 2).
3. Create the Android clients A, A2, B (if needed) and C (Step 3), and the iPhone client (Step 4).
4. Branding, audience and test users (Steps 5 and 6).
5. Scopes and justifications (Step 7).
6. Record the video and submit (Step 8).
