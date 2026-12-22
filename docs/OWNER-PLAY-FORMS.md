# Play Console forms: file them all in one sitting

Plain English, in the order to do them. Every answer below is copied from the repo's own docs
(`docs/store/permissions.md`, `docs/store/permissions-declaration.md`, `docs/store/data-safety.md`,
`docs/local-work-needed.md`, `docs/RELEASE-OWNER-STEPS.md`); nothing new is claimed. Where a doc says
something is unchecked, the step says what to look at on screen.

**Links.** Your app's base address is
`https://play.google.com/console/u/0/developers/6582912466877904203/app/4974018181388560460/`
(call it BASE). Only two are known exactly: the dashboard, `BASE/app-dashboard`, and App content,
`BASE/app-content/overview`. The deeper links below are my best guess at Play's address for each
page; Play moves them, so each step also has the menu path that always works (Policy and programs
→ App content, then the row named). If a guessed link shows "not found", use the menu path.

## Step 0. Get the forms to appear (one build, then you are done with builds)

Play only shows a form after a bundle that declares the permission is uploaded, and it will not roll
that bundle out until the form is filled. So Claude uploads one "forms build" to **Internal testing**
(never to production):

`gh workflow run release.yml -f track=internal -f kind=build -f forms=true`

It declares SMS, call log, phone, Health Connect and the screen-text service, and nothing else
changes (`docs/RELEASE.md`, "Play form builds"). Wait until the upload shows under
`BASE/tracks/internal-testing` (menu: Test and release → Testing → Internal testing). It stays a
draft; do not roll it out. Then open `BASE/app-content/overview`: the new rows appear there.

## Step 1. Videos (record on the laptop, upload before you start)

Five videos, recorded by the local session on the laptop in `\\wsl.localhost\Ubuntu\home\robert\sk-test` (from Windows):

| File                                | Goes with                                       |
| ----------------------------------- | ----------------------------------------------- |
| `a11y-declaration-demo.mp4`         | Step 2, Accessibility API declaration           |
| `play-sms-calllog-demo.mp4`         | Step 3, SMS and Call Log declaration            |
| `play-calls-health-demo.mp4`        | Step 4 (phone/answer calls) and Step 5 (Health) |
| `play-fgs-datasync-demo.mp4`        | Step 6, Foreground service: Data sync           |
| `play-fgs-mediaprojection-demo.mp4` | Step 6, Foreground service: Media projection    |

Upload each to YouTube as **Unlisted**, title: `Sidekick – <feature> demo for Google Play review`,
with `<feature>` being: `Read the screen text` / `texts and call history` / `answer calls and health` / `sharing a recording` / `live subtitles`.
Keep the five links open in a tab; Play asks for a link, not a file. Foreground services (Step 6)
reuse the existing link `https://www.youtube.com/watch?v=wAmXAETkeAM` for camera, location and
microphone.

## Step 2. Accessibility API declaration

- Link (best guess): `BASE/app-content/accessibility-services-declaration`. Menu: Policy and programs
  → App content → **Accessibility API declaration** (named "Accessibility Service declaration" on
  some screens).
- Source: `docs/store/permissions.md` "Read the screen text", `docs/local-work-needed.md` step 3.

Answers:

1. **Is Sidekick an accessibility tool (designed to help people with disabilities)?** Pick **No**.
2. **Why do you need the Accessibility API?** Pick **App functionality**. Paste:

```
Sidekick is an on-device assistant. Read the screen text is an optional feature, off until the user turns it on after a full-screen disclosure with its own "Agree and continue". When the user asks "what's on my screen?" (or summarise, translate, read aloud, pull out dates and tracking numbers), the service reads the text of the screen they are looking at so the on-device model can answer. With a second, separate switch (off by default) it also remembers that text so the user can search it later. There is no other Android API that gives the text of another app's screen.
```

3. **What it does not do** (paste if there is a free-text box):

```
It uses canRetrieveWindowContent only, to read text. It never taps, types, scrolls or performs gestures in other apps, takes no screenshots through the service, has no networking in the service package, and never reads password fields or excluded apps (banks and password managers are excluded by default). The AI agent cannot drive other apps through it. isAccessibilityTool is not set.
```

4. **Where does the text go / do you collect or share personal or sensitive data using the
   accessibility capabilities?** Pick **No**: the text is read and answered on the phone and never
   leaves it (`docs/store/permissions.md`: "Not collected or shared"; the repo's own checks forbid
   networking in the service). Detail if asked: kept up to 2 hours in the app's private storage, or
   up to 7 days encrypted in the phone's database only with Screen memory on; not in backups or
   Export everything unless the user chooses.
5. **Prominent disclosure and consent:** it is `ScreenDisclosure.tsx`, its own full screen; "Agree
   and continue" is the only consent, and Back, Home and "Not now" are not. Screen memory has a
   second disclosure.
6. **Video:** link of `a11y-declaration-demo.mp4` (its script is in `docs/local-work-needed.md` step 2).

Nothing from the repo says Play's exact wording; if a question on screen is not in this list, answer
from the same facts (read-only, on the phone, user-switched, nothing sent). **Check on screen:** that
the video shows the whole disclosure, the Back-is-not-consent moment and the "Not now" button.

## Step 3. SMS and Call Log: Permissions Declaration Form

- Link (best guess): `BASE/app-content/sms-call-log-declaration`. Menu: Policy and programs → App
  content → **Sensitive app permissions** (SMS and Call Log) → Start / Manage.
- Source: `docs/store/permissions-declaration.md` section 1. Review can take several weeks.

Answers:

1. **Core functionality:** pick **Default Assistant handler**.
2. **Permissions:** READ_SMS, SEND_SMS, READ_CALL_LOG. (Not requested, if it lists them:
   RECEIVE_SMS, WRITE_SMS, RECEIVE_MMS, WRITE_CALL_LOG, PROCESS_OUTGOING_CALLS.)
3. **Describe the feature** (paste):

```
Sidekick is an on-device voice assistant that users can set as their default digital assistant (Settings → Apps → Default apps → Digital assistant app). As the default assistant it answers spoken and typed requests about the user's texts and calls ("read my last text from Mum", "any new texts?", "who called me?", "any missed calls?", "call them back") and sends texts the user dictated and approved ("text Sam I'm running late": the text is read back and shown as a card that names the recipient and the exact words, with Send / Edit / Cancel; nothing is sent until the user taps Send or says yes, never from a routine). Sidekick asks for these permissions only after the user has made it the default assistant, and stops using them when it is no longer the default. Texts and call history are read on the phone only when the user asks (or a routine the user created asks), are not stored by Sidekick, and are never sent to any server; Sidekick has no servers.
```

4. **Instructions for the reviewer** (paste):

```
No account or sign-in is needed. 1) Install and open Sidekick; wait for the model download (about 3 GB, Wi-Fi). 2) Settings → Phone features → Digital assistant → choose Sidekick. 3) In Sidekick type "any new texts?" and allow the SMS permission when asked. 4) Type "who called me?" and allow the Call log permission. 5) Type "text <a test number> hello", check the card (it shows the number and the words), tap Send. 6) Choose another digital assistant; ask again: Sidekick no longer reads texts and explains how to turn it back on.
```

5. **Video:** link of `play-sms-calllog-demo.mp4`. It must show: the default-assistant card, the SMS
   prompt, the call-log prompt, the Send card with a real send, and switching the assistant away.

## Step 4. Phone permissions (READ_PHONE_STATE, ANSWER_PHONE_CALLS), only if Play lists them

- Link: the same page as Step 3 (`BASE/app-content/overview`, row for the phone permissions). Menu:
  App content → Sensitive app permissions.
- Source: `docs/store/permissions-declaration.md` section 2. **Unverified in the repo:** Play's own
  help page could not be opened when this was written; search results say these two are NOT in
  the SMS / Call Log group. **Check on screen:** if Play shows no row or form for them, you are
  done with this step. If it asks, paste:

```
Sidekick is an on-device voice assistant. With "Answer calls by voice" turned on by the user (off by default) and the phone in driving or walking mode, Sidekick says who is calling and picks up or rejects the ringing call when the user says so. READ_PHONE_STATE tells it that the phone is ringing; ANSWER_PHONE_CALLS lets it accept or end that call. Sidekick is not a phone app: it does not place itself in the call, hear, record or screen calls, and stores nothing about them. The permission is requested only when the user turns the setting on.
```

Video: link of `play-calls-health-demo.mp4` (the calls half).

## Step 5. Health apps (Health Connect and steps)

- Link (best guess): `BASE/app-content/health-apps-declaration`. Menu: Policy and programs → App
  content → **Health apps** → Manage.
- Source: `docs/store/permissions-declaration.md` ("Health apps declaration"),
  `docs/RELEASE-OWNER-STEPS.md` 10b. Play shows one row per permission; nothing goes to production
  until each has an answer.

1. **Health features** (tick): **Activity and fitness** and **Sleep management**. Leave the medical
   and research boxes unticked: Sidekick is not a medical app and gives no medical advice.
2. **Health Connect data types:** for each of Steps, Distance, Sleep, Heart rate and Exercise pick
   **Read** (no write), and paste its line:

**Steps**

```
When the user asks, for example "how many steps this week?", Sidekick reads their step counts for those days from Health Connect and tells them the numbers.
```

**Distance**

```
When the user asks, for example "how far did I walk yesterday?", Sidekick reads the distance for those days and tells them.
```

**Sleep**

```
When the user asks, for example "how did I sleep last night?", Sidekick reads the sleep sessions for those nights (times and sleep stages) and tells them how long they slept.
```

**Heart rate**

```
When the user asks, for example "what was my heart rate today?", Sidekick reads the day's average, lowest and highest heart rate and tells them.
```

**Exercise**

```
When the user asks, for example "did I work out this week?", Sidekick reads the exercise sessions for those days (type, start and length) and tells them.
```

3. **Description of the app's use of health data** (paste):

```
Sidekick is an AI assistant that runs entirely on the phone. It reads Health Connect data only at the moment the user asks a question about their own steps, distance, sleep, heart rate or workouts, and only the kind of data and the days the question is about. Each permission is requested the first time the user asks about that kind of data, after an in-app card that says what will be read and why. The numbers are given to the AI model that runs on the device to write the answer and are then discarded: Sidekick does not store health records, does not write to Health Connect, has no server and no account, and never transmits, shares or sells health data or uses it for advertising. The user can turn the feature off in Settings → Connections → Health or revoke the permissions in Health Connect at any time. Sidekick gives no medical advice and is not a medical device.
```

4. **Activity recognition (steps from the phone's counter)**, if the form still asks: feature
   **Activity and fitness**, paste:

```
Sidekick is an on-device AI assistant. When the user asks "how many steps have I taken today?", it answers from the phone's built-in step counter, which needs the activity recognition permission. Sidekick asks for the permission only the first time the user asks about steps, after an in-app notice explaining why, and the user can turn steps off in Settings. While the app is open it reads the step counter every 15 minutes to work out today's total. Only the step count is used; no other activity, health or location data is read. Step counts are stored only on the phone and are never uploaded, shared or used for ads.
```

5. **Privacy policy** is the one in Step 9 (the app's Health Connect screen links to it too).
6. **Video:** link of `play-calls-health-demo.mp4` (the Health half, if Play asks for one).

**Unchecked in the repo:** only steps recorded by the phone were tried on a real phone; sleep, heart
rate and workouts need a watch or app that writes to Health Connect. Do not claim a demo of those
unless the video shows them. Risk noted in the repo: Google may refuse an assistant as a use case for
Health Connect; the fallback is dropping the five permissions.

## Step 6. Foreground service permissions

- Link (best guess): `BASE/app-content/foreground-services-permissions`. Menu: Policy and programs
  → App content → **Foreground service permissions** → Manage.
- Source: `docs/RELEASE-OWNER-STEPS.md` section 3 and `docs/store/permissions.md`. Camera, Location
  and Microphone are already ticked off there with the video
  `https://www.youtube.com/watch?v=wAmXAETkeAM`; check they still show as answered. The forms build
  adds two types that need an answer if Play lists them:
  - **Data sync** → tick **Other** → video link → paste:

```
When the user shares a recording into Sidekick from another app, Sidekick turns it into text on the phone (who said what) so they can ask for a summary or action points. A long recording takes several minutes, so the work continues if the user leaves the app, with a progress notification until it is done. It starts immediately because the user just shared the file and is waiting for it; it stops on its own when the recording is read. The audio and text never leave the phone.
```

- **Media projection** (live subtitles of what the phone is playing) → video link → paste:

```
Sidekick shows live subtitles, optionally translated, for audio the phone is playing (a video, a podcast), for users who are hard of hearing or who do not speak the language. The user starts it in the app and approves Android's capture prompt each time. Only audio is read (no screen content), it is transcribed on the device and not stored or sent anywhere, a notification is shown while it runs, and it stops when the user taps Stop or leaves the app.
```

Short service needs nothing. Data sync uses `play-fgs-datasync-demo.mp4`; Media projection uses
`play-fgs-mediaprojection-demo.mp4`. Play's wording for this form could not be read when this was
written: if a question differs from the above, answer from the pasted text's meaning.

## Step 7. Data safety (check, edit one line)

- Link (best guess): `BASE/app-content/data-privacy-security`. Menu: Policy and programs → App
  content → **Data safety** → Manage.
- Source: `docs/store/data-safety.md`, `docs/store/permissions-declaration.md` 2c.

Keep: **Does your app collect or share any of the required user data types? No.** Texts, call
history, health data and screen text are read on the phone and never leave it, which is not
"collected" in Play's sense. Because the forms build sends texts, update the repo's own text for it
(the file still says Sidekick does not send them): "Texts the user approves on a card are sent by
Sidekick through the phone's own SMS service to the person named on the card; texts and call history
are read on the phone only when asked and are not stored." If Play's reviewer disagrees, the
fallback in the repo is Messages → SMS or MMS, **Shared**, user-initiated, purpose **App
functionality**, not collected. Deletion: "Yes, in the app (Settings → Privacy) and by uninstalling".

## Step 8. Store listing sentences

- Link (best guess): `BASE/main-store-listing`. Menu: Grow users → Store presence → Main store
  listing → Full description (English UK).
- Add both paragraphs to the full description (source: `docs/store/permissions-declaration.md` 2b,
  `docs/store/permissions.md`):

```
Notifications and texts (optional, Android). If you allow Notification access, Sidekick can read out, summarise, reply to or clear your notifications, including messages from other apps, when you ask. You choose which apps it may read; notifications an app marks private on the lock screen, and authenticator and password apps, are left alone. They are read on the phone and never leave it, and are kept only if you turn on the Notifications memory source. If you make Sidekick your phone's digital assistant, it can also read and send texts and read your call history, only when you ask.
```

```
Read the screen text (optional, off until you turn it on). Ask "what's on my screen?" over any app and Sidekick summarises, translates or reads it aloud, and offers a card for the date or tracking number it finds. It uses Android's Accessibility service to read text only: it never taps, types or changes anything in other apps, never takes screenshots with it, and sends nothing off your phone. You can exclude apps, pause it, and switch it off in Android's settings at any time. Screen memory (a second switch) lets you search what you saw later; it is encrypted on your phone and kept 7 days unless you choose otherwise.
```

The first paragraph is the repo's text and covers the Health sentence only through the privacy
policy; if you want one line for Health, use: "Health (optional): when you ask, Sidekick reads
your steps, distance, sleep, heart rate or workouts from Health Connect on the phone, never stores
or sends them." (wording of this one line is new, adapted from the Health declaration above).

## Step 9. Privacy policy update

- Link: the policy source is `docs/privacy-policy.md`; it is published on the project site. Play
  field: `BASE/app-content/privacy-policy` (menu: App content → Privacy policy) keeps the same
  site address, so only the page content changes.
- Two sentences in `docs/privacy-policy.md` are now wrong for this build and must change when these permissions go live (Claude edits the file in that commit; you publish it to the site). Play also checks that the policy matches what the form says, so publish it before you submit the forms, or at the latest before the review:
  - the line "Your texts (SMS) and call history: this version of Sidekick for Android does not read
    them and does not send texts itself" becomes: "Your texts (SMS) and call history, only if you
    make Sidekick your phone's default assistant and allow it: Sidekick reads them on the phone when
    you ask, does not store them or send them anywhere, and sends a text only after you tap Send on
    a card showing the recipient and the exact words."
  - the Health paragraph's "Health data is not in this version of Sidekick for Android" becomes: "On
    Android, Sidekick reads Health Connect data the same way, after you allow each kind."
    (Screen text and notifications are already in the policy.) Update the "Last updated" date.

## Step 10. Contacts: saving a new contact directly (check only, nothing to file)

You chose "Save new contacts" on 21 Dec 2026 (`docs/decisions/0017-owner-decisions-1221.md`). It
uses `WRITE_CONTACTS`, which every store build has declared since changing and deleting contacts
shipped. Play has **no declaration form** for it (contacts are not one of Play's restricted
permission groups), so there is no row to fill and no video. Two checks, five minutes:

1. **Data safety.** Link: `BASE/app-content/data-privacy-security` (menu: Policy and programs → App
   content → **Data safety** → Manage). Under **Contacts**, the answer stays **not collected, not
   shared**: the contact is written into the phone's own contacts on the phone and Sidekick sends
   nothing anywhere (`docs/store/data-safety.md`, "Calendar and contacts"). If the Contacts row says
   anything else, set it to not collected and save. Nothing else changes.
2. **App content overview.** Open `BASE/app-content/overview` after the next release is uploaded.
   **Check on screen:** no new row asks about contacts. If Play does show a contacts row (Play
   announced a READ_CONTACTS declaration for apps targeting Android 17, from 27 Jan 2027;
   `docs/store/permissions-declaration.md`), pick **Default Assistant / core functionality** if
   offered and paste:

```
Sidekick is an on-device assistant. It reads the user's contacts so that requests by name work ("text Sam", "what is Mia's number?"), which the Contact Picker cannot do because the person is named in speech, not picked from a list. It saves, changes or deletes a contact only after the user taps the button on a card that states exactly what will be written. Contacts are read and written on the phone and never sent anywhere by Sidekick; Sidekick has no servers.
```

The phone checks are `docs/retest/feat-write-contacts.md`.

## iOS: what Apple does not allow, and what Sidekick does instead

Apple's rules (not something this repo can change): an app cannot read the user's SMS or call
history, and cannot read the screen or text of other apps. So there is no iPhone version of the SMS
and Call Log form or the Accessibility declaration, and nothing from them is needed on the App Store.
What Sidekick does on iPhone instead, from `docs/research/feature-audit.md`:

- Texts: "opens Messages with the text" filled in; the user taps Send. Calls: opens the dialler
  (`feature-audit.md` rows "Phone calls" and "Texts: read, send"). No call history, no call audio
  (both stores give other apps none).
- Screen text: not possible on iPhone; the iPhone paths are the share sheet and the in-app
  attach (`feature-audit.md`, "Share anything into the assistant"). `docs/research/accessibility-service.md`
  and ADR 15 cover Android only.
- Health: **Apple Health support exists in the code**: `modules/sidekick-native/ios/Health.swift`,
  `src/integrations/health.ts` (it names "Apple Health" on iOS), and the HealthKit entitlement in
  `app.json` (`com.apple.developer.healthkit`). The privacy policy already describes it, and App
  Store notes are `docs/store/app-review-notes.txt`. No Play form applies; App Privacy stays "Data
  Not Collected" (`docs/RELEASE-OWNER-STEPS.md` 10b).

## After the last form

All rows on `BASE/app-content/overview` show done, then tell Claude. It removes the permissions you
want live from `blockedPermissions` (and flips `SIDEKICK_A11Y` for screen text) in a normal commit
and releases as usual (`docs/RELEASE.md`). SMS and Call Log review can take weeks; until it is
accepted keep them blocked in store builds.
