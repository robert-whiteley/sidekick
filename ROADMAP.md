# Roadmap

Each step reports what was verified **on a device** vs only built (phone results: `docs/LIMITS.md`).
Current phase details: `docs/PLAN-v2.md`. Left out or rejected on purpose: ADR 0006.

## Done (release 1)

- **Foundation:** public repo (Apache-2.0), docs, CI, privacy guard.
- **Android MVP (Pixel 5):** model download, Ask (camera, voice, typed, streaming spoken answers), background Listen (wake word, speech to text, who said it), encrypted memory with search and recall, Settings with consent, export and delete.
- **Assistant:** follow-ups, people, folders / contacts / calendar sources, web lookup, default-assistant role, photo search and OCR, tile and widget.
- **Plan v2:** one continuous chat with off the record, live camera memory (phone or USB camera) with recall of the actual frames and clips, storage screen and forecast, zero-tap first run, phone integrations with draft cards and outbox, routines, location memory, hands-free and read-back, phone controls, app lock, Google Drive backup, conversation notes, other languages heard (translated to English).

## Release 1 (launch)

- Owner steps in `docs/RELEASE-OWNER-STEPS.md`: Play Console app and first upload, website DNS (robert-whiteley.github.io/sidekick-site), store declarations (data safety, content rating, foreground services, health), Google OAuth verification (Gmail send, Tasks, Drive), store screenshots, production AAB and "go".
- **iPhone (App Store):** built from the same code (ADR 0006 "iPhone"); owner steps in `docs/RELEASE-OWNER-STEPS.md` section 10, listing in `docs/store/app-store.md`. Not yet built on EAS or run on an iPhone.
- Finish phone verification of the plan v2 work (build sk46; `docs/LIMITS.md` covers sk44–sk45).

## Release 2

- Texts and call log while Sidekick is the default assistant: built, but READ_SMS, SEND_SMS and READ_CALL_LOG stay in `app.json` `blockedPermissions` until Play approves the SMS / Call Log declaration (`docs/store/permissions-declaration.md`).

## Future

- **Health Connect and Answer calls by voice on Android (built in wave 2, left out of 1.0.3):**
  turn on after the owner submits the Health apps declaration / confirms the call permissions
  rule. Their permissions are in `app.json` `blockedPermissions` so 1.0.3 needs no Play form, and
  both features hide themselves while undeclared (iPhone keeps Apple Health). The form texts are in
  `docs/store/permissions-declaration.md` ("Health apps declaration: Health Connect" and section 2,
  "Answering calls by voice"); the steps are in `docs/RELEASE-OWNER-STEPS.md` 10b.
  Order for the next build (Play has no API for these forms; it shows them only once a build
  asking for the permissions is uploaded): 1. take them out of `blockedPermissions` and upload to
  closed testing (alpha); 2. the owner pastes the form texts in Play Console → App content (about
  10 minutes); 3. Google reviews them (days); 4. once approved, roll that build out. The privacy
  texts (`docs/privacy-policy.md`, `PRIVACY.md`, `docs/store/data-safety.md`) say both are not in
  this Android version; put the Android wording back in that build.

- **Settings text, left from wave 2:** buttons for action settings (Export everything, Add Quick Settings tile …) mostly take their title from the registry but a few keep their own verb; the speed slider has no press-and-hold help (its line is always shown); the choices of a setting are still listed on the screen as well as in the registry. SearXNG server, news feeds and the camera frame options are technical and could move under Advanced.
- **Ask Sidekick bar on a page opened by a link:** the message waits and the chat opens to answer it; answering in place would need the chat's send path mounted at the app root.
- **Voice typing keyboard (Android): built, untested on a phone.** To check on a device: it appears in the phone's keyboard list and can be switched on; the microphone works with Sidekick closed (Android allows the current keyboard to record) and while the listening service runs; first-tap load time and memory next to the chat model; that the models are freed after a minute; Enter in a chat app and in a search box; long dictation; the dark theme. Left for later: live partial words while speaking, punctuation by voice, and an optional "tidy it" pass by the chat model (it would load Gemma next to another app, so memory must be measured first).
- **No Sidekick keyboard on iPhone.** iOS does not let a keyboard extension use the microphone, with or without Full Access (Apple's custom-keyboard documentation lists it; checked 29 Nov 2026 through search results of Apple's developer pages and forums, where developers still report the recording error in 2026). The only route is a keyboard that opens the main app to record and switches back, which Apple gives no public API for. The iPhone's own keyboard has a dictation key, so nothing is built.
- **Files and photos, left for later:** renaming a photo in the photo library (Android would need the media permissions Play blocks for this app; the iPhone has no rename), acting on several found files at once ("delete all of last week's screenshots"), and acting on a file attached in the chat (the picker hands over a copy, not the original; its own Save / share already exists).
- **PDF from answers in every script:** the PDF writer uses the PDF's built-in Helvetica (Western European letters). Other scripts need an embedded font (a subset of a Noto font, OFL) or the platforms' own PDF renderers; until then such characters are counted and the reply offers a Word file.
- **Read the screen aloud with pause and skip:** the screen's words are spoken in one go; stop is the usual mute. A list or article is not yet read part by part.
- **Calls by voice, left for later:** saying the caller's name without the default-assistant role (the call notification's title could give it, through notification access), and doing it with the app fully closed (needs the listening service to host it). Screening, recording and live captions stay impossible without the dialer role.

- **The rest of the app's text in other languages:** the strings layer (`src/i18n`) and eight languages cover titles, settings names, the chat screen and Backup; setting descriptions, help sheets, first-run, code-written replies and notifications are still English. Each is a `t()` wrap plus eight table lines; the test then demands the translations.
- **Full localisation** in the 25 Parakeet v3 languages: every string, command rule, voice and test per language; each new feature then costs 25 translations (ADR 0006).
- **Auto-detect the spoken language:** needs Parakeet v3 (worse English) or a language-ID model in front of v2; now English-only plus optional translation of heard speech.
- **iPhone, after the first TestFlight build:** run it on the iPhone 13 mini (memory with the model loaded, speed, download), then the App Store listing (`docs/store/app-store.md`). Built: Siri / Shortcuts / Action Button actions (ADR 0006). Possible later: Natural voice on iPhone, a home-screen widget, a Control Center button of its own.
- **iPhone: system prompts kept read in** (the request sorter's and its reply pass's are read again on every request there; Android keeps three, `LlmEngine.kt bases`). Not possible with LiteRT-LM 0.20.0's iOS library: a kept prompt is a conversation that has the system prompt read in before any message, and only `prefill_preface_on_init` does that, which the C++ and Kotlin APIs have and the C API the iOS framework is built on does not (`c/conversation.h` has no such setter at v0.20.0 or on main, 29 Nov; nor `has_pending_message`, which would read a message in without answering). A clone of a conversation that has read nothing saves nothing. Ways on: the setter added upstream (a few lines in `c/conversation.cc`; worth an issue), or the side passes moved to the C session API (`litert_lm_session_run_prefill` on a kept session, `litert_lm_session_clone` per request, the prompt rendered with `litert_lm_conversation_render_message_to_string`), which needs an iPhone to get right. Memory to expect, from Android: each kept prompt is one more conversation's state beside the chat's; measure on the iPhone 13 mini before keeping three.
- **Speech-to-text idle time as a setting:** it is let go after three minutes without speech (`SpeechEngine.ASR_IDLE_MS`) and loaded again by the next. If the load on a real phone is slow enough to notice (the log line "speech-to-text loaded again in … ms"), make the time a setting under Advanced; the interpreter's own speech models (`Interpreter.kt`) and the iPhone (Apple's speech, nothing to release) are not covered.
- **Wearables:** Omi pendant first (open MIT protocol), then smart glasses; each needs its own connector (`docs/FUTURE-wearables.md`).
- **Several requests in one sentence, what is left** (docs/BENCH.md): the split pass's prompt is read each time (about 6 to 8 s on a Pixel 5, compound requests only) because a fourth kept prompt would push one of the phone's three out; asking it on a copy of the sorter's kept prompt, or keeping four, needs measuring on a phone. A part whose "it" is the result of the part before ("translate … and text it to Chloe") is filled wrong in the bench, a question joined to a message ("text Ana happy birthday and explain rainbows") is sometimes read as one message, and two things for the same tool in one clause ("text Tom … and send the same to Sarah") are sometimes sorted as one. After a restart the chat history shows each part as its own question.
- **Place routines with the app closed:** needs ACCESS_BACKGROUND_LOCATION and a Play declaration with review, often refused.
- **Backup and restore, what is left:** a restore replaces what is on the phone; it does not merge two phones' memories. The rolling video is not in a backup. Drive restore is Android only (no Google sign-in on iPhone). Backups Drive got before a passphrase was set are plain zips and cannot be restored in the app. Built, untested on a phone: `docs/retest/feat-data-restore.md`.
- **Monthly recurrence and end dates for routines and reminders:** only daily / weekdays / one weekday so far.
- **Camera watches with the app closed:** "tell me when you see X" runs only while Sidekick runs.
- **Android AppFunctions:** limited to allow-listed system agents, so a normal app can't use them yet.
- **The record of what Sidekick did, not yet covered:** permissions the phone asks for outside a chat card (location, microphone, notifications at first use) are not rows; Listen and the live camera being switched on or off are not rows (they show on the chat screen); a draft left without Send or Cancel has no row; rows have no filter on the Activity page (the chat's `activity` tool filters by time, app and kind).
- **Contacts, more fields:** `change_contact` changes the number, email, name and company. Address, birthday, photo and choosing which of several numbers to replace are not built (with several numbers the new one is added and the card says so). A deleted contact cannot be brought back from Sidekick.
- **Found in the 1 Dec phone tests, left for later:** spoken answers to research questions start 28–38 s after asking (text 42–52 s); asks are lost in loud noise (0.4 and up on the test scale) and when someone talks over the owner (the voice clip goes to the other speaker); "What day of the week was 29 February 2025?" still gets a plain answer (the date tool gets the other wordings); "What routines do I have?" and deleting a routine still go to the wrong tool (the line that fixed them cost 3 points on the decide bench, so it was not applied); the privacy policy still describes Health Connect and answering calls on Android although 1.0.3 leaves them out.
- **Notes in other apps:** notes are kept in Sidekick (Memory › Notes) unless "Where notes go" names a notes app; a note handed to an app can't be read back (no notes app has an API), and Google Keep may ask which account first. Not built: syncing Sidekick's notes with an app, folders or labels, pictures in notes.
- **Selfie mode in the Camera app** is a hint camera apps may ignore (there is no standard request); on iPhone no app can open Camera.
- **More app hand-offs:** Bolt and Lyft destinations (no public Bolt deep link), Netflix / eBay search, MMS pictures.
- **Self-hosted quick-fix server** (expo-open-ota, MIT) if over 1,000 monthly users: the EAS free limit.
- **Speech speed kept by the background service:** the speed set in the app isn't yet used for answers spoken from the service.
- **Bigger model on newer phones** (Gemma E4B, GPU): too slow and too big for the Pixel 5; smarter on phones with ≥ 8 GB and a fast GPU.
- **Split audio** (headset mic for commands, camera mic for conversation): only a probe exists; needs a phone that records two inputs at once, untested.
- **Model comparison on a graded set** (E2B vs E4B, int4 vs int8, frames per question): waits for a newer test phone; the Pixel 5 runs only E2B on CPU.
- **Camera pipeline measurements** (frames per second embedded, OCR per frame, video encoder load): not measured yet.
- **Recommend a better phone** when a feature is missing or slow on this one: not built.
- **Voice edits of recipient, subject and time** on a draft: text only by voice now; tap Edit for the rest.
- **Health, to check and to add:** reading Health Connect (Android) and Apple Health (iPhone) is built, read-only. Only steps recorded by the phone were tried; sleep, heart rate and workouts (watch-only data) are untested on real hardware, and the HealthKit side has not run on an iPhone. Play's Health apps declaration and the App Store's HealthKit review notes are the owner's to enter (`docs/RELEASE-OWNER-STEPS.md` 10b). Later: a watch app or tile, and writing health data (logging a workout or weight).
- **Smart home, to check and to add:** the opt-in Home Assistant connection is built against its documented REST API and tested on a fake server only: **untested on real hardware**. Later: a live device list in Settings, areas ("everything downstairs"), light colour temperature, media players beyond volume, the alarm's code asked on the card, finding the box on the network by itself, a certificate check for https boxes. No Google Home, Alexa or Apple Home: each needs an account or Apple's entitlement.
- **Automations, to check and to add:** "run my … shortcut" (iPhone) and "run my … task" (Tasker) are built and untested on real phones. Apple's x-callback (coming back to Sidekick with the shortcut's result) is left out until it works again on current iOS. Samsung Modes and Routines: no public way for an app to start a routine. Later: battery and Bluetooth triggers for Sidekick's own routines.
- **Apple Reminders, to check and to add:** built on iPhone (EventKit), untested on a real iPhone; Sidekick's own list stays the default until it is. Later: choosing which Reminders list new ones go to, moving existing Sidekick to-dos across, completed reminders in the list, location reminders.
- **Access the stores restrict, kept for a possible later update** (owner, 29 Nov 2026; detail and policy in `docs/store/permissions.md` once the app-actions work is on main): the Accessibility service (acting inside other apps; Play prohibits AI-driven use and removed the app for it once), all-files access, whole-gallery access, background location, more SMS / call-log access, reading Gmail (paid yearly assessment). Not requested now. Editing contacts directly (`WRITE_CONTACTS`) is the one to add.
- **Official city status for "nearest city":** town and city are told apart by population in the bundled place list, with no special cases; a place's official status would need more data.
