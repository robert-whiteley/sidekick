# Play permission declarations (owner: Play Console → App content)

Checked 25 Nov 2026 against Play Console Help. Sources are listed at the end.

## 1. SMS and Call Log: Permissions Declaration Form (needed before the release that has them)

The build asks for `READ_SMS`, `SEND_SMS` and `READ_CALL_LOG`. Google allows them for the
**Default Assistant handler**. Sidekick only asks for them while it is the phone's default
digital assistant, and it stops using them as soon as it isn't (every use checks the role).

**Timing:** review can take several weeks. While it runs, that release waits as "pending
publication". If launch can't wait, ship the first release without these three permissions (add
them to `blockedPermissions` in `app.json`; the features then fall back to notifications and
"open Messages ready to send") and submit them in the next release.

**Form answers:**

- Core functionality: **Default Assistant handler**.
- Permissions: READ_SMS, SEND_SMS, READ_CALL_LOG. Not requested: RECEIVE_SMS, WRITE_SMS,
  RECEIVE_MMS, WRITE_CALL_LOG, PROCESS_OUTGOING_CALLS.
- Describe the feature (paste):
  > Sidekick is an on-device voice assistant that users can set as their default digital
  > assistant (Settings → Apps → Default apps → Digital assistant app). As the default assistant
  > it answers spoken and typed requests about the user's texts and calls ("read my last text
  > from Mum", "any new texts?", "who called me?", "any missed calls?", "call them back") and
  > sends texts the user dictated and approved ("text Sam I'm running late": the text is read
  > back and shown as a card with Send / Edit / Cancel). Sidekick asks for these permissions only
  > after the user has made it the default assistant, and stops using them when it is no longer
  > the default. Texts and call history are read on the phone only when the user asks (or a
  > routine the user created asks), are not stored by Sidekick, and are never sent to any server;
  > Sidekick has no servers.
- Instructions for the reviewer (paste):
  > No account or sign-in is needed. 1) Install and open Sidekick; wait for the model download
  > (about 3 GB, Wi-Fi). 2) Settings → Phone features → Digital assistant → choose Sidekick. 3) In Sidekick type "any new texts?" and allow the SMS permission when asked. 4) Type "who
  > called me?" and allow the Call log permission. 5) Type "text <a test number> hello", check
  > the card, tap Send. 6) Choose another digital assistant; ask again: Sidekick no longer reads
  > texts and explains how to turn it back on.
- Video: required (YouTube unlisted preferred, or a cloud MP4 link). Script below.

**Demo video script (under 2 minutes, screen recording on a test phone with test texts):**

1. Open Sidekick on the chat. Type "any new texts?". Show the card "make Sidekick your
   phone's digital assistant", tap **Open settings**, pick Sidekick, go back.
2. Ask "any new texts?" again. Android's SMS permission prompt appears; tap Allow. The answer
   lists the test text.
3. Say or type "read my last text from Mum": the answer is read out.
4. "Who called me?": the Call log prompt, Allow, then the list of calls. "Call them back": a
   Call card appears; tap Cancel.
5. "Text Mum I'm on my way": the read-back and card appear; tap Send. Show the sent text in
   Google Messages.
6. Settings → Digital assistant → choose another app. Back in Sidekick, "any new texts?" now
   answers from notifications only and says how to turn it on again.

**Data safety:** the texts and call history never leave the phone, so they are not "collected"
under Play's definition. No change to the Data safety form is needed; the privacy policy says how
they are used.

## 2. Answering calls by voice (`ANSWER_PHONE_CALLS`, `READ_PHONE_STATE`)

Checked 29 Nov 2026. **Partly verified:** Play's help pages could not be opened from the build
machine, only search results of them. What those say: the restricted **Call Log** group is
`READ_CALL_LOG`, `WRITE_CALL_LOG` and `PROCESS_OUTGOING_CALLS`; `ANSWER_PHONE_CALLS` and
`READ_PHONE_STATE` are not in it, so the Permissions Declaration Form of section 1 does not
cover them. They are ordinary "dangerous" permissions under the general permissions policy:
asked at run time, used only for the feature the user sees, described in the listing and the
privacy policy. **Owner: open the "Use of SMS or Call Log permission groups" page once before
the upload and confirm the list has not changed.** If Play Console does ask about them (it asks
about new sensitive permissions under App content → Sensitive permissions), paste:

> Sidekick is an on-device voice assistant. With "Answer calls by voice" turned on by the user
> (off by default) and the phone in driving or walking mode, Sidekick says who is calling and
> picks up or rejects the ringing call when the user says so. READ_PHONE_STATE tells it that
> the phone is ringing; ANSWER_PHONE_CALLS lets it accept or end that call. Sidekick is not a
> phone app: it does not place itself in the call, hear, record or screen calls, and stores
> nothing about them. The permission is requested only when the user turns the setting on.

What is **not** built, because only the phone (dialer) app or the call-screening role may do
it: screening or blocking calls, call audio (recording, live captions), caller-ID overlays.
The caller's number is read only while Sidekick is the default assistant with the call-history
permission of section 1 (Android gives the number of an incoming call only to apps that hold
`READ_CALL_LOG`); without it Sidekick says "Someone is calling".

If the owner prefers to leave these two permissions out of a release, add them to
`blockedPermissions` in `app.json`: the setting then hides itself (`Calls.status().declared`).
**1.0.3 does this**: both are blocked until the owner confirms the rule above
(`docs/RELEASE-OWNER-STEPS.md` 10b).

**Data safety:** nothing about calls leaves the phone or is stored; no change to the form.

Sources: [Use of SMS or Call Log permission groups](https://support.google.com/googleplay/android-developer/answer/10208820)
(group list seen through search results only), [TelecomManager.acceptRingingCall / endCall](https://developer.android.com/reference/android/telecom/TelecomManager)
(need `ANSWER_PHONE_CALLS`; deprecated for wearable companions and call screening, which
should use the dialer APIs, but still the call for an app that is neither).

## 3. Other declarations

| What                                                                            | Worth applying?                                             | Why                                                                                                                                                                                                                                                                                                                                                                                                |
| ------------------------------------------------------------------------------- | ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Foreground service types (microphone, camera, location, shortService, dataSync) | **Required** (App content → Foreground service permissions) | Each type the build declares needs a description and a short video: microphone = wake word and listening the user started; camera = the live camera memory the user switched on; location = where you were, while that service runs; shortService = running a routine the user created; dataSync = turning a recording the user shared into text on the phone (text in RELEASE-OWNER-STEPS.md §3). |
| Photos and videos (`READ_MEDIA_IMAGES/VIDEO`)                                   | **No** (likely rejected)                                    | Only for apps whose core is broad photo access (galleries, editors) and where the system photo picker isn't enough. Phone search on Android reads only photo folders the user picks with the system folder picker; the permissions stay blocked in `app.json`.                                                                                                                                     |
| Exact alarms (`USE_EXACT_ALARM`)                                                | **No**                                                      | Only for alarm-clock and calendar apps; Sidekick keeps `SCHEDULE_EXACT_ALARM`, which the user allows once ("Alarms & reminders") from Sidekick's settings link.                                                                                                                                                                                                                                    |
| Full-screen intent                                                              | **No**                                                      | Default only for calling and alarm apps. Reminders use normal notifications.                                                                                                                                                                                                                                                                                                                       |
| Background location                                                             | **Not now**                                                 | One feature per declaration, a ≤30 s video and a prominent in-app notice. "Remind me when I get home" is a convenience that reviewers weigh against "can it work without background location". It can: place routines run while Listen is on. Revisit if users ask for place routines with the app fully closed.                                                                                   |
| Health apps (steps via `ACTIVITY_RECOGNITION`; Health Connect read permissions) | **Required**                                                | Listed under Play's health apps policy: the Health apps declaration (App content), with the texts at the end of this file.                                                                                                                                                                                                                                                                         |

Sources: [SMS or Call Log permission groups](https://support.google.com/googleplay/android-developer/answer/10208820),
[Permissions Declaration Form](https://support.google.com/googleplay/android-developer/answer/9214102),
[Photo and Video Permissions](https://support.google.com/googleplay/android-developer/answer/14115180),
[Foreground service and full-screen intent requirements](https://support.google.com/googleplay/android-developer/answer/13392821),
[Background location](https://support.google.com/googleplay/android-developer/answer/9799150),
[Exact alarms: Android 14 changes](https://developer.android.com/about/versions/14/changes/schedule-exact-alarms).

## Health apps declaration: ACTIVITY_RECOGNITION (as submitted)

Feature: **Activity and fitness**. Description:

> Sidekick is an on-device AI assistant. When the user asks "how many steps have I taken today?", it answers from the phone's built-in step counter, which needs the activity recognition permission. Sidekick asks for the permission only the first time the user asks about steps, after an in-app notice explaining why, and the user can turn steps off in Settings. While the app is open it reads the step counter every 15 minutes to work out today's total. Only the step count is used; no other activity, health or location data is read. Step counts are stored only on the phone and are never uploaded, shared or used for ads.

## Health apps declaration: Health Connect (to submit with the first build that has it)

**1.0.3 leaves the five permissions out** (`app.json` `blockedPermissions`; Health hides itself on
Android, `Health.kt` `declared`). Submit this form, then remove them from `blockedPermissions`
(`docs/RELEASE-OWNER-STEPS.md` 10b).

Play Console → Policy → App content → **Health apps** → Manage. The build declares five Health
Connect read permissions (no write permissions): `android.permission.health.READ_STEPS`,
`READ_DISTANCE`, `READ_SLEEP`, `READ_HEART_RATE`, `READ_EXERCISE`. Play shows one row per
permission; nothing can be uploaded to production until each has an answer.

1. **Health features** (tick): **Activity and fitness**, **Sleep management**. Leave the medical
   and research boxes unticked: Sidekick is not a medical app and gives no medical advice.
2. **Health Connect data types**: for each of the five, access **Read**, and paste:

| Data type  | Why Sidekick reads it (paste)                                                                                                                                                  |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Steps      | When the user asks, for example "how many steps this week?", Sidekick reads their step counts for those days from Health Connect and tells them the numbers.                   |
| Distance   | When the user asks, for example "how far did I walk yesterday?", Sidekick reads the distance for those days and tells them.                                                    |
| Sleep      | When the user asks, for example "how did I sleep last night?", Sidekick reads the sleep sessions for those nights (times and sleep stages) and tells them how long they slept. |
| Heart rate | When the user asks, for example "what was my heart rate today?", Sidekick reads the day's average, lowest and highest heart rate and tells them.                               |
| Exercise   | When the user asks, for example "did I work out this week?", Sidekick reads the exercise sessions for those days (type, start and length) and tells them.                      |

3. **Description of the app's use of health data** (paste):

> Sidekick is an AI assistant that runs entirely on the phone. It reads Health Connect data only at the moment the user asks a question about their own steps, distance, sleep, heart rate or workouts, and only the kind of data and the days the question is about. Each permission is requested the first time the user asks about that kind of data, after an in-app card that says what will be read and why. The numbers are given to the AI model that runs on the device to write the answer and are then discarded: Sidekick does not store health records, does not write to Health Connect, has no server and no account, and never transmits, shares or sells health data or uses it for advertising. The user can turn the feature off in Settings → Connections → Health or revoke the permissions in Health Connect at any time. Sidekick gives no medical advice and is not a medical device.

4. **Privacy policy**: already says this ("Health data, only when you ask about it"); the same text
   opens from Health Connect's own "privacy policy" link in the app (`HealthRationaleActivity`).
5. **Data safety form**: no change. Health data is processed on the device only and never leaves
   it, which is not "collected" or "shared" in Play's terms (`docs/store/data-safety.md`).

Risk: Google reviews Health Connect access by use case. If it refuses "an assistant that answers
questions about the user's own data" as a fit for Activity and fitness / Sleep management, the
fallback is to drop the five permissions from `AndroidManifest.xml` (steps for today and
yesterday keep working from the phone's own step counter, already declared above).

Only steps recorded by the phone were tried on the owner's phone; sleep, heart rate and workouts
need a watch or another app that writes to Health Connect and are untested on real hardware.

## Tasker permission (no form)

`net.dinglisch.android.tasker.PERMISSION_RUN_TASKS` is Tasker's own permission, asked the first
time the user says "run my … task". Play has no declaration for it. `<queries>` names the two
Tasker packages and Health Connect only (no `QUERY_ALL_PACKAGES`); its intent entries (apps with
a home-screen icon, players, and apps that take shared text, for listing the notes apps in
"Where notes go") name actions, not packages.

## Unencrypted traffic and minimum Android version

- `usesCleartextTraffic` is now on (`app.json`, expo-build-properties): a Home Assistant box on a
  home network is reached over plain http at the address the user typed (Smart home, off by
  default). Every address named in Sidekick's code is https (`__tests__/no-network-test.ts`). Play
  has no form for this; the pre-launch report may list it as a warning.
- `minSdkVersion` is now 26 (Android 8.0), which the Health Connect library needs. Phones that can
  run the chat model all have Android 8 or later.
