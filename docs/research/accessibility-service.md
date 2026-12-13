# Can a general assistant use Android's AccessibilityService on Google Play?

Research 13 Dec 2026. Question from the owner: someone from Klara said it uses Android's Accessibility
Service ("only when you explicitly turn it on") to capture lightweight text instead of video or pixels;
an earlier answer said the API is only allowed for accessibility apps. Which is true, and what would it
mean for Sidekick? Nothing is built; this is research and a plan.

Sources were read on 13 Dec 2026 (Play Console Help pages, Android developer docs, the Android
Developers Blog, Klara's site and Play listing). Where a claim rests only on press coverage, or on a
beta, it is marked **(secondary)** or **(unconfirmed)**.

## 0. What Sidekick already does (checked in the repo)

The brief assumed "what's on my screen" uses media projection. It does not.

- **"What's on my screen?"** is Android's **assist API**, not screen capture. `AssistSession`
  (`modules/sidekick-native/android/src/main/java/dev/sidekick/engine/Assist.kt`) is a
  `VoiceInteractionSession`. When the user picks Sidekick as the phone's digital assistant and does the
  assist gesture (long-press home, corner swipe), the system hands it a screenshot (`onHandleScreenshot`)
  and the view tree (`AssistStructure`, via `onHandleAssist`). Sidekick walks the tree for text, leaves
  out hidden views and password fields, caps it, stores it in the app's own settings and opens the Ask
  screen (`src/engine/entry-points.ts`). This is one shot, on a user gesture, and needs only
  `BIND_VOICE_INTERACTION` (`docs/store/permissions.md`: no Play form).
- **Media projection** (`PlaybackCapture.kt`, `PlaybackCaptureService`, type `mediaProjection`) is used
  only for **subtitles of audio the phone is playing**. No virtual display is created, so the screen is
  never captured. It is not part of "what's on my screen". Its Play foreground-service declaration is
  still to be filed (`docs/store/permissions.md`).
- Other screen-adjacent paths already in the app: notification listener (`NotificationCapture.kt`,
  `NotificationHub.kt`), the Sidekick voice keyboard (`VoiceKeyboard.kt`, an input method), text
  selection "Process text" (`ProcessTextActivity.kt`), the share sheet, usage stats (screen time), and
  phone actions through intents (`PhoneControls.kt`, `Intents.kt`, `Tasker.kt`).
- There is **no AccessibilityService** anywhere in the repo, and the privacy policy says nothing sends
  data off the phone (`docs/privacy-policy.md`).
- Sidekick also has an agent layer that plans multi-step tasks (`src/engine/agent-logic.ts`,
  `decide.ts`). That matters for section 1: a reviewer who sees an AI agent and an accessibility service
  in one app will look hard at the "autonomous" rule.

## 1. Verdict

**Yes, a non-accessibility general assistant may use AccessibilityService on Google Play. Klara is
right and the earlier answer was too strong.** It is restricted, not banned. The conditions are: do not
set `isAccessibilityTool`; show a prominent in-app disclosure and get an affirmative tap before the
service is enabled; document the use in the Play listing; complete the Play Console accessibility
declaration with a demo video; use narrower APIs where they can do the job; and never let the service
"autonomously initiate, plan, and execute actions or decisions".

The Play help page says it plainly, in the paragraph that describes the declaration:

> "We are not blocking use of this API, but we will require prominent disclosure of the API's use for
> any app that is not an accessibility tool."

Policy text, quoted from the current Play Console Help articles
([Use of the AccessibilityService API](https://support.google.com/googleplay/android-developer/answer/10964491?hl=en),
[Permissions and APIs that Access Sensitive Information](https://support.google.com/googleplay/android-developer/answer/16558241?hl=en)):

1. **Who may set the flag.** "Only services that are designed to help people with disabilities access
   their device or otherwise overcome challenges stemming from their disabilities are eligible to declare
   that they are accessibility tools." And, aimed squarely at Sidekick: "A general assistant that is
   voice-activated, for example, that targets a large user population but would help users with motor
   impairments in some situations, would not qualify as an accessibility tool." The list of non-tools
   includes "antivirus software, automation tools, assistants, monitoring apps, cleaners, password
   managers, and launchers". So Sidekick must **not** set `isAccessibilityTool="true"`. The Android
   Developers Blog adds: "If an app is not an accessibility tool but requests accessibility permissions
   and sets isAccessibilityTool=true, Play will reject it and Google Play Protect will block it on user
   devices"
   ([blog](https://developer.android.com/blog/posts/enhancing-android-security-stop-malware-from-snooping-on-your-app-data)).
2. **Prominent disclosure and consent for non-tools.** "Apps not eligible for the IsAccessibilityTool
   attribute must meet the prominent disclosure and consent requirements described in Google Play's User
   Data policy. Those apps must include a prominent disclosure that: Must be within the app itself,
   cannot only be in the app description or on a website; Must be displayed in the normal usage of the
   app and not require the user to navigate through a menu or settings; Must describe the data being
   accessed or collected through the AccessibilityService API; Must explain how the data will be used
   and/or shared; Must require affirmative user action for consent (for example, tap to accept, or tick a
   check box); Cannot only be placed in a privacy policy or terms of service; and Cannot be included with
   other disclosures pertaining to personal or sensitive data collection. This should be a separate
   disclosure indicating why the app requires the AccessibilityService API and any potential use cases."
   The User Data policy adds that consent "Must not interpret navigation away from the disclosure
   (including tapping away or pressing the back or home button) as consent", must not be an
   "auto-dismissing or expiring" message, and must be given before the app starts to access the data
   ([User Data policy](https://support.google.com/googleplay/android-developer/answer/9888076?hl=en)).
   The video guidance also says: "In-app prominent disclosure cannot be substituted with
   AccessibilityService_description or AccessibilityService_htmlDescription."
3. **The declaration.** "If you have not declared your app to be an accessibility tool but use the
   AccessibilityService API ... you will be required to complete an accessibility declaration in Play
   Console." Questions: why the app needs the API (options include "App functionality", "Personalization"),
   "Do you collect and/or share personal or sensitive data using the accessibility capabilities?", which
   data types (a long list: messages, web browsing history, "Page views and taps in app", and so on), and
   "a link to a short video which shows the prominent disclosure shown to users in your app." The video
   must show: opening the app, the flow to the disclosure, the full disclosure (scrolled slowly if
   long), the flow when the user consents including granting the permission, the flow when the user does
   **not** consent (including triggering the disclosure again), and a core feature using the capability.
   "If you change how your app uses this API, you must submit the form again."
4. **Listing.** "The use of the Accessibility API must be documented in the Google Play listing." (Same
   Sensitive Information article.) Disclosures "cannot be a substitute for privacy policy or other app
   descriptions."
5. **Narrower APIs first.** "Apps must use more narrowly scoped APIs and permissions in lieu of the
   Accessibility API when possible to achieve the desired functionality."
6. **What is prohibited.** The API "cannot be used to: Change user settings without their permission or
   prevent the ability for users to disable or uninstall any app or service ...; Work around Android
   built-in platform security controls, privacy controls and notifications; or Change or leverage the
   user interface in a way that is deceptive". It "is not designed and cannot be requested for: remote
   call audio recording; an app that autonomously initiates, plans, and executes actions or decisions".
7. **The AI-agent line.** From the AccessibilityService article, section "Guidance for Apps using
   Accessibility API for Automation":

   > "Any use of the Accessibility API that enables an app to autonomously initiate, plan, and execute
   > actions or decisions is strictly prohibited. This does not prohibit deterministic, rule-based
   > automation, where behavior follows a static, human-defined script (for example, 'If Trigger X
   > occurs, perform Action Y')."

   Only verified accessibility tools (flagged) are exempt "provided this functionality is for the app's
   core purpose of assisting people with disabilities". Also: "Apps using the Accessibility API for
   automation purposes must ensure that all actions performed on a user's behalf are for a narrow and
   clearly understood purpose." A third-party summary dates this clause to 28 Jan 2026 **(unconfirmed;
   the Play pages carry no date)**. The "Preview" article for upcoming Play policy changes
   ([answer 16909972](https://support.google.com/googleplay/android-developer/answer/16909972?hl=en))
   lists changes effective 27 Jan, 14 Apr and 25 Aug 2027 (location button, contacts, AppFunctions,
   local network). None of them changes the accessibility text, which is identical to the current page.

8. **Enforcement.** "Deceptive and non-declared uses of these APIs may result in a suspension of your
   app and/or termination of your developer account."

**Reading for Sidekick.** A read-only service, enabled by the user after a real disclosure, that feeds
text to an on-device model and answers the user, is inside the policy. Anything where the model decides
and taps through other apps is the thing the policy now calls "strictly prohibited" for a non-tool.
Keep that boundary in the code, not only in the wording: the service config should not request
`canPerformGestures`, and the service should never call `performAction`, `dispatchGesture` or
`takeScreenshot`.

**Where the earlier answer came from, and why it is only half right.** The platform class doc says:
"Accessibility services should only be used to assist users with disabilities in using Android devices
and apps"
([AccessibilityService reference](https://developer.android.com/reference/android/accessibilityservice/AccessibilityService)).
That is design guidance. The enforceable rule for Play apps is the Play policy above, which expressly
makes room for non-tools with disclosure. Android also adds friction for non-tools (section 2).

**Klara, checked.** Klara (Play listing `com.klara`, "Productivity", 10K+ downloads, 4.6 stars, updated
11 Dec 2026) is live on Play, not an accessibility tool by its own description, and says so:
"Klara uses Android's Accessibility Service API as a core part of its functionality. With your clear
permission, Klara reads text content displayed on your screen ... Klara does not perform any touch
actions, navigation gestures, or control other apps. It only reads visible text." Its site: "Klara uses
Android's Accessibility Service—only after you explicitly turn it on—to capture readable text on screen
across your apps so you can search it later without taking screenshots." Differences that matter for
Sidekick: Klara keeps text in an on-device SQLite database but, for its AI features, **shares the last 5
days of text with OpenAI** (its own disclosure), whereas Sidekick's model runs on the phone. Whether
Klara has set `isAccessibilityTool` cannot be told from the listing **(unverified)**.
([Klara site](https://www.klaraapps.com/),
[Play listing](https://play.google.com/store/apps/details?id=com.klara)). A user review quoted on the
site mentions "screen-captured OCR", which conflicts with "no screenshots"; I did not test the app.

## 2. Risks

**Play review, rejection and suspension.**

- The declaration and demo video are reviewed by a person. Likely causes of rejection: a disclosure
  that is merged with other text, buried in Settings, or consented to by tapping away; the use not
  described in the listing; a reviewer asking "why not the assist API?" (Sidekick already has it, so the
  answer must be concrete: see section 4); and any sign of the agent driving other apps.
- Setting `isAccessibilityTool="true"` to get an easier path is the one move that is clearly punished
  ("Play will reject it and Google Play Protect will block it"). Don't.
- Changing the use later (say, adding gestures) requires a new declaration. An undeclared change is the
  suspension case quoted above. The declaration question "Do you collect and/or share" is answered by
  Play's Data safety meaning: "'Collect' means transmitting data from your app off a user's device", and
  "User data accessed by your app that is only processed locally on the user's device and not sent off
  device does not need to be disclosed"
  ([Data safety help](https://support.google.com/googleplay/android-developer/answer/10787469?hl=en)).
  On-device-only screen text is therefore "not collected". Two traps: "On-device transfer to another
  app" does count as **sharing** (so a hand-off of screen text to another app by intent should be
  disclosed or avoided), and Sidekick's Google Drive backup would upload screen memory if it were
  included in the export (section 4).

**Platform friction for non-tools (all on a user's phone, not Play).**

- **A system notice.** The `android:isAccessibilityTool` attribute docs: "If this flag is false, system
  will show a notification after a duration to inform the user about the privacy implications of the
  service"
  ([AccessibilityServiceInfo](https://developer.android.com/reference/android/accessibilityservice/AccessibilityServiceInfo)).
  A privacy-first brand will see this notice; the in-app text should explain it ahead of time.
- **The user must turn it on themselves.** "Starting an accessibility service is triggered exclusively
  by the user explicitly turning the service on in device settings" (AccessibilityService reference).
  The app can deep-link to `Settings.ACTION_ACCESSIBILITY_SETTINGS` but cannot enable itself. The system
  dialog that follows is frightening ("full control"; "can observe your actions"); the capability flags
  you declare shape that text (read-only without gestures gives a milder warning).
- **Android 16: sensitive views are hidden from non-tools.** `accessibilityDataSensitive` (and
  `setFilterTouchesWhenObscured`) lets an app mark a view so that "any app requesting accessibility
  permission that hasn't explicitly declared itself as a legitimate accessibility tool
  (isAccessibilityTool=true) is denied access to that view" (Android Developers Blog, link above).
  Banking and password screens will increasingly show up blank to Sidekick. This is a feature for the
  privacy story: say "some apps hide their text from every app that is not a screen reader".
- **Android 17, Advanced Protection Mode (secondary, unconfirmed final behaviour).** In Android 17
  beta, with Advanced Protection on, apps that are not accessibility tools cannot be granted the
  accessibility permission and existing grants are revoked, with a "Restricted by Advanced Protection"
  style message. Press reports describe it as opt-in for users and not in stable Android 16 QPR3
  ([Android Authority](https://www.androidauthority.com/android-17-beta-2-advanced-protection-mode-accessibility-apps-3648860),
  [Malwarebytes](https://www.malwarebytes.com/blog/mobile/2026/03/google-cracks-down-on-android-apps-abusing-accessibility),
  [The Hacker News](https://thehackernews.com/2026/03/android-17-blocks-non-accessibility.html)). Google
  has not documented it in the pages I could read. The platform offers `AdvancedProtectionManager`
  ([reference](https://developer.android.com/reference/android/security/advancedprotection/AdvancedProtectionManager))
  to detect the mode. So: the feature must degrade to the assist API, never be the only path, and the
  app should say clearly when the phone blocks it.
- **Sideloads (Android 13+ "restricted settings").** An app installed outside Play (for example from a
  downloaded APK) cannot be given accessibility access until the user opens App info, taps the menu and
  chooses "Allow restricted settings"; the toggle is greyed with "for your security, this setting is
  currently unavailable", and the option appears only after a first attempt is blocked. Apps installed
  with a session-based installer (stores) are exempt
  ([9to5Google](https://9to5google.com/2022/05/06/android-13-sideloaded-accessibility/),
  [Esper](https://www.esper.io/blog/android-13-sideloading-restriction-harder-malware-abuse-accessibility-apis),
  [Kaspersky on Android 13 and 14](https://www.kaspersky.com/blog/android-restricted-settings/49991/)
  (all secondary; the developer docs I read do not describe it)). Sidekick is on Play, so most users
  never see this. For GitHub or other APK installs, add a short "if the switch is greyed out" help card.

**User trust.** The privacy-first position ("no servers, no telemetry") is the product. An accessibility
permission is the most alarming screen Android has; it reads everything the user sees, including other
people's messages. Mitigations: on-demand mode by default (reads only when asked, stores nothing);
timeline off by default and a separate switch; excluded apps list that starts non-empty; visible
indicator and one-tap pause; delete-all; no network code path from the screen-text module (test that);
say what Android itself shows. Be honest in the listing that the service can see everything on screen
and that Sidekick uses it only as described.

**Battery and performance.** Android's own note: `typeAllMask` "can be resource intensive because it
forces the system to notify your application of every accessibility event that occurs across the entire
OS" (AccessibilityService guide,
[developer.android.com](https://developer.android.com/guide/topics/ui/accessibility/service)). On-demand
reads cost nothing between requests (no events subscribed beyond window changes). The timeline is the
cost: subscribe only to window-state and a throttled content-change, `notificationTimeout` of several
hundred milliseconds, snapshot after the screen settles, hash and de-duplicate, skip when the screen is
off, store text only (never run the LLM or embedder in the service path; embed later while charging, as
`Embedder.kt` and `Thermal.kt` already allow). Klara's claim of "minimal" battery impact is its own and
unmeasured by me.

## 3. What a general assistant could do with it

Status key: **Allowed** (inside the policy as long as the conditions in section 1 are met),
**Grey** (defensible but depends on how it is built and shown, or a reviewer could object),
**Prohibited** (for a non-accessibility app, or against a platform control). "Narrower API" is what
Sidekick could use instead; the policy asks for it first. "Fit" is the check against the on-device,
privacy-first design.

| #   | Feature                                                                                                              | Status                                                                                                                             | Narrower API today                                                         | Fit with on-device, privacy-first                                                                                                                                   |
| --- | -------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | "What's on my screen" from text, on demand, without making Sidekick the default assistant (tile, widget, voice)      | **Allowed**                                                                                                                        | Assist API (needs default-assistant role + gesture). Already built.        | Good: text read on tap, kept only for the question, lighter than a screenshot plus OCR. Loses pictures and charts.                                                  |
| 2   | Summarise or translate any app's text ("summarise this article", "translate this chat")                              | **Allowed**                                                                                                                        | Share sheet, Process text (needs the user to select or share)              | Good: the on-device model does it; nothing leaves.                                                                                                                  |
| 3   | Pull dates, addresses, tracking numbers, phone numbers from the screen into a card (calendar event, map, track link) | **Allowed**                                                                                                                        | Process text on a selection                                                | Good: Sidekick's own confirm card and intents do the action; the service only reads.                                                                                |
| 4   | Context-aware replies ("reply to this message", "say yes and suggest 3pm"): read the visible thread, draft a reply   | **Allowed** to read and draft                                                                                                      | Notification reply for notifications                                       | Good. Put the draft on the clipboard, in the Sidekick keyboard or a share, **not** typed into the other app by the service.                                         |
| 5   | Read a chat or article aloud, including new messages as they arrive while the thread is open                         | **Allowed**                                                                                                                        | Notification listener (messages that notify); assist (one shot)            | Good: text to speech is on-device. Narrower API covers notified messages, so use it first.                                                                          |
| 6   | Opt-in screen memory: a timeline of text seen, "what did Sarah say about the book?"                                  | **Allowed, with conditions** (highest scrutiny of the allowed; Klara is live)                                                      | None (nothing else gives it)                                               | Strong fit with Sidekick's memory, only if stored on the phone, encrypted, excludable, deletable, off by default.                                                   |
| 7   | Search across apps' content (the timeline, searched by word or meaning)                                              | **Allowed** (follows from 6)                                                                                                       | Phone search for photos and files already exists                           | Good: the existing embedder and memory database. Also needs to be excluded from backup unless the user chooses.                                                     |
| 8   | Spoken or typed "what was that page/number/link I just saw?" (last few minutes of screen text, short rolling buffer) | **Allowed** (a smaller version of 6, lowest data kept)                                                                             | None                                                                       | Best privacy trade: minutes, in memory or encrypted, auto-expiring; same service.                                                                                   |
| 9   | Turning what is on screen into a reminder ("remind me before this ticket expires")                                   | **Allowed** if user asks; **Grey** if proactive                                                                                    | Notification listener for notified items                                   | Good when asked. Proactive scanning with no ask edges toward "autonomously initiate ... decisions"; keep to suggestions.                                            |
| 10  | Proactive nudges from screen text ("you've seen three emails about that flight")                                     | **Grey**                                                                                                                           | Notification-based nudges from own data                                    | A notification the user can ignore is defensible. Anything that then acts without a tap is not.                                                                     |
| 11  | Single, user-commanded UI actions: "go back", "home", "scroll down", "open recents", "tap Send" after a spoken ask   | **Grey** (deterministic, user-initiated, narrow; but not a static script)                                                          | Intents, Tasker, existing phone controls                                   | Possible later, as a separate declared capability. Needs `canPerformGestures` or global actions, which changes the system warning and the review. Avoid in phase 1. |
| 12  | Fill forms or text fields for the user ("put my address in this form")                                               | **Grey** for pasting a user-provided value into the focused field; **Prohibited** if the model finds fields and completes the flow | Autofill service/framework, Sidekick keyboard (types into the field today) | The keyboard route already does most of it with a user-chosen input method, no accessibility needed.                                                                |
| 13  | Do things in other apps for the user ("book the ride", "order my usual", multi-step flows the model plans)           | **Prohibited**                                                                                                                     | App links, intents, AppFunctions when they open to third-party agents      | Directly the quoted clause. Do not build. The app's agent layer must never be wired to the service.                                                                 |
| 14  | Auto-dismiss pop-ups or ads, auto-accept permission dialogs, tap through consent screens                             | **Prohibited**                                                                                                                     | n/a                                                                        | "Work around Android built-in platform security controls, privacy controls and notifications" and deceptive UI use.                                                 |
| 15  | Read password fields, one-time codes, banking and health screens, or hidden (`accessibilityDataSensitive`) views     | **Prohibited in spirit** (bypass); the platform hides some of it anyway                                                            | n/a                                                                        | Against the design. Skip password fields (`isPassword`), respect secure windows, default-exclude finance and password apps.                                         |
| 16  | Screenshots through the service (`canTakeScreenshot`, `takeScreenshot`) for pictures the tree lacks                  | **Grey**                                                                                                                           | Assist screenshot (already used)                                           | Not needed: keeps the "text, not pixels" message true. Don't declare the capability.                                                                                |
| 17  | Recording or transcribing calls' audio via the service                                                               | **Prohibited**                                                                                                                     | n/a                                                                        | Named in the policy ("remote call audio recording"). Sidekick already declines call audio.                                                                          |
| 18  | Labelling the app as an accessibility tool (screen reader for blind users)                                           | **Prohibited** for Sidekick's current purpose                                                                                      | n/a                                                                        | "would not qualify as an accessibility tool". A separate real screen reader would be a different app.                                                               |

Notes on the table:

- Items 1 to 3 and 5 are the "narrowly scoped API exists" cases. Each is a reason a reviewer could ask
  "why not Assist or Process text?". The honest reason for adding the service is **reach and
  continuity**: the assist API needs the default-assistant role and a gesture, and cannot run from a
  Quick Settings tile, a widget or a spoken command to a different default assistant; Process text needs
  a selection; neither can look back at what was on screen a minute ago (item 8) or build a timeline
  (item 6).
- "Deterministic, rule-based automation" is permitted in the policy ("If Trigger X occurs, perform
  Action Y"). A user-defined rule such as "when this app opens, show my summarise chip" is fine; a rule
  whose action is chosen by the model at run time is not deterministic.
- Hand-off to another app (items 3, 4) counts as **sharing** in the Data safety sense if text is
  transferred "to another app directly on the device". Pass only what the user confirmed on the card
  (a date, an address), not the screen's text.

## 4. Recommendation and plan

**Recommendation: build it, narrowly, and as a complement.** Keep the assist path as the one-shot
"what's on my screen" (it needs no declaration and covers pictures through the screenshot). Add one
**read-only** accessibility service as an opt-in extension that does what assist cannot: be asked from a
tile, widget or voice without the default-assistant role; remember the last few minutes; and, as a
separate second switch, keep a searchable timeline. Do not build any item marked Prohibited, and do not
give the service any way to act on other apps. Lead with item 1/8 in phase 1; the timeline (item 6) is
the real differentiator against Klara but is also the main review and trust risk, so ship it second.

Replace or complement: **complement.** It replaces nothing:

| Need                                           | Path                                                                                  |
| ---------------------------------------------- | ------------------------------------------------------------------------------------- |
| Picture-like screens (charts, photos)          | Assist screenshot, then the on-device vision/OCR path (unchanged)                     |
| One-shot ask with the assist gesture           | Assist API (unchanged)                                                                |
| Ask from tile, widget, voice, no role          | New accessibility service, on demand                                                  |
| Last minutes, timeline, search                 | New accessibility service, opt-in                                                     |
| Phone has Advanced Protection or user declines | Falls back to assist, Process text, share sheet; the app says what is blocked and why |

Media projection stays as it is (audio subtitles only).

### Phased plan

**Phase 0: owner decisions and prerequisites (no code).**

- Decide the line in writing, in an ADR in `docs/decisions/` (next free number): the service is
  read-only; the agent layer can never call it to act; no `isAccessibilityTool`.
- Draft the listing text and the disclosure (below) and check them against the checklist in section 1.
- Record two target-device test phones (one Android 16, one with Advanced Protection if available) for
  the declaration video.

**Phase 1: on-demand screen text (smallest thing that is worth the declaration).**

- `SidekickScreenService` (a new `AccessibilityService` in
  `modules/sidekick-native/android/src/main/java/dev/sidekick/engine/`), declared in the module's
  manifest with `BIND_ACCESSIBILITY_SERVICE`, config in
  `res/xml/` with: `canRetrieveWindowContent="true"`; **no** `canPerformGestures`, **no**
  `canTakeScreenshot`, no `typeAllMask`; event types limited to window state changes; a
  `notificationTimeout`; `isAccessibilityTool` left unset (false); a `description` that is accurate
  and short (it cannot replace the disclosure).
- Reuse the text walker in `Assist.kt` (visible views, labels, hints, password fields skipped) on
  `rootInActiveWindow` and its secondary windows, so both paths give the same text to
  `src/engine/screen-read.ts` / `entry-points.ts`. Add a pure-logic helper with Jest tests (skip rules,
  length cap, de-duplication).
- Entry points: Quick Settings tile (`AskTileService.kt`), widget, voice ("what's on my screen" when no
  assist session). Result opens the same Ask screen. Nothing stored beyond the existing recent-view
  keep (two hours, `recent-view-logic`), which the user can clear.
- Settings: Settings → Phone → "Read the screen text" with status (off, waiting for Android's switch,
  on), Pause, Excluded apps (starts with password managers and a few banking and health apps by
  package; user adds more), and a link to the privacy page.
- Guard rail test: a lint-style Jest/grep test that fails the build if the module references
  `performAction`, `dispatchGesture`, `performGlobalAction`, `takeScreenshot`, or any network class
  (`java.net`, OkHttp) in the screen service package.
- Play Console: accessibility declaration (below), listing text, privacy policy and Data safety
  changes. Do not release before the declaration and video are accepted: the declaration is tied to
  the release that carries the service.

**Phase 2: rolling buffer and opt-in timeline.**

- 2a. "What was that?" buffer: last ~10 minutes of text in memory or the encrypted database, expiring;
  no switch beyond the phase 1 consent plus a visible indicator.
- 2b. Timeline: a second, separate switch and a second disclosure (new data use: stored text). Settings:
  retention (default 7 days), excluded apps, pause for N minutes, delete all, "off the record" (the
  existing mode) pauses it. Stored in the existing encrypted memory database; embedded later while
  charging; **excluded from the Google Drive backup and from "Export everything" unless the user ticks
  it** (otherwise the screen text would leave the phone). Search from chat and from Memory.
- Power: debounce, skip screen-off, de-duplicate by hash, stop under thermal pressure
  (`ThermalPolicy.kt`). Measure battery on a test phone over a day and record it in `docs/phone-results`.
- The declaration must be updated (new "App functionality" use, data types incl. messages) because
  "If you change how your app uses this API, you must submit the form again."

**Phase 3: polish that stays inside the line.** Reading a chat aloud with pause and skip (the ROADMAP
already lists it as left for later); reply drafts through the keyboard; "extract and confirm" cards for
dates, addresses and tracking numbers; a chip that appears over chosen apps only if the user created
that rule (deterministic). Revisit item 11 (user-commanded global actions) only as a separate
declaration after phase 1 has been accepted.

**Never:** items 13 to 18.

### Opt-in UX and disclosure wording

Flow for the first use (from the tile, or Settings → Read the screen text): (1) the feature screen
explains the benefit; (2) the **disclosure screen** below, alone on the screen, shown in the normal use
path and not behind a menu; (3) the user taps **Agree and continue** (a visible second button, **Not
now**, which only closes the screen; back or home never counts as consent); (4) only then Sidekick opens
Android's Accessibility settings and, once back, shows a short guide ("Find Sidekick under Downloaded
apps, turn it on; Android will warn you, this is why"); (5) the app verifies the service is connected
and shows the status. Declining must leave every other feature working, and tapping the feature again
shows the disclosure again (the video must show this).

Draft disclosure (phase 1), written to the Play format "[This app] collects/accesses ... to enable
[feature]":

> **Let Sidekick read the text on your screen?**
>
> Sidekick uses Android's Accessibility service to read the text shown on your screen, including text
> from other apps, such as messages, web pages and emails, when you ask it a question like "what's on my
> screen?" or "summarise this". It does this only when you ask. It does not tap, type or change
> anything in other apps, and it does not take screenshots with this service.
>
> The text is read and answered on your phone by Sidekick's on-device model. It is not sent to us or to
> anyone else, and Sidekick has no servers. It is kept only until you close the answer (up to 2 hours
> for "recent screens"; you can clear it any time). Some apps hide their text from every app that is
> not a screen reader; Sidekick will not see that. You can exclude apps in Settings, and switch this off
> any time in Android's Accessibility settings.
>
> This is not an accessibility tool. Android will warn that the service can "see what's on your screen".
> That is correct: it can see it, and this is the only way Sidekick uses that access.
>
> [Not now] [Agree and continue]

Phase 2b needs its own screen: "Sidekick can also remember the text you see in apps, so you can search it
later ('what did Sam say about the book?'). It keeps it on this phone, encrypted, for 7 days (you
choose), skips password fields and the apps you exclude, and deletes it when you tell it to. It is not
included in backups unless you turn that on. This is off until you agree below."

Listing text (must document the use): a short paragraph in the full description, for example: "Optional
Accessibility service: if you turn it on, Sidekick can read the text on your screen when you ask about
it (and, only if you turn on Screen memory, remember it on your phone). It never taps or types in other
apps. Nothing leaves your phone. This is not an accessibility tool."

### Play Console steps for the owner

1. Pre-checks: the app's `targetSdk` is 31 or higher (so the declaration applies). Do not add
   `android:isAccessibilityTool="true"` to the service's metadata.
2. In the release that adds the service, open **Policy and programs → App content → Accessibility
   Service declaration** (the form named in the Play help; the menu names move, so use Play's search if
   it differs).
3. Choose "not an accessibility tool". Answer the questions in the Play article: why the API is needed
   ("App functionality"; add "Personalization" only if a feature does that), "Do you collect and/or
   share personal or sensitive data using the accessibility capabilities?" (see below), and the data
   types if yes.
4. Record the **video** on a real phone: open Sidekick; the flow to the disclosure; the full disclosure
   (scroll slowly if long); tap **Agree** and the grant in Android settings; the feature working (ask
   "what's on my screen?" over another app); then the flow with **Not now**, and triggering the
   disclosure again. Add captions; the page asks for voice-over or captions where it is not obvious.
   Upload to an unlisted video link.
5. Answering "collect and/or share": on-device-only reading is "not collected" under the Data safety
   meaning of collect (off-device transmission). The owner decides; being conservative here costs
   nothing but a longer review. If the timeline is included in backups, or if text is handed to another
   app, say yes for those.
6. Update **Data safety** (probably unchanged: nothing leaves the device), and the store listing text
   (above). Add the new use to `docs/store/permissions.md` under "Sensitive, no form" with the
   declaration text and video script, as that file does for the other services.
7. If the declaration is rejected: read the reviewer note, fix the specific item (usually disclosure
   placement or missing listing text), resubmit. Do not ship the service in a release before it is
   approved.
8. Any later change to what the service does (new data use, any gesture capability) means redoing the
   declaration before the release.

### Privacy-policy changes (`docs/privacy-policy.md`, `PRIVACY.md`, store text)

- Under "What stays on your phone": add a bullet for **screen text** (only if the user turns on the
  accessibility service: what is read, that it is read when asked, kept for up to 2 hours, or with
  Screen memory kept for the days chosen, encrypted, on the phone only, skipping password fields and
  excluded apps). Update "Last updated".
- State plainly: Sidekick does not use the service to tap, type or control other apps, does not
  screenshot through it, does not send the text anywhere, and can be switched off in Android settings.
- Say that **screen text is not part of Google Drive backups or "Export everything" unless the user
  chooses**.
- Mention that Android's Advanced Protection and some apps can block it, so the feature may be
  unavailable.
- Add the accessibility service to `docs/store/permissions.md` (table of sensitive services) and
  `ARCHITECTURE.md` (a new row for the service next to `AssistSession` and the notification listener).
- Keep the claim "we don't collect anything" true: add the guard-rail test above so that it stays true.

## 5. Sources

Primary (read 13 Dec 2026):

- Play: [Use of the AccessibilityService API](https://support.google.com/googleplay/android-developer/answer/10964491?hl=en)
- Play: [Permissions and APIs that Access Sensitive Information](https://support.google.com/googleplay/android-developer/answer/16558241?hl=en)
  (section "Accessibility API") and its
  [policy preview](https://support.google.com/googleplay/android-developer/answer/16909972?hl=en)
- Play: [User Data policy, prominent disclosure and consent](https://support.google.com/googleplay/android-developer/answer/9888076?hl=en)
- Play: [Data safety section help](https://support.google.com/googleplay/android-developer/answer/10787469?hl=en)
- Android: [AccessibilityService reference](https://developer.android.com/reference/android/accessibilityservice/AccessibilityService),
  [AccessibilityServiceInfo (isAccessibilityTool, flags)](https://developer.android.com/reference/android/accessibilityservice/AccessibilityServiceInfo),
  [Create your own accessibility service](https://developer.android.com/guide/topics/ui/accessibility/service),
  [AdvancedProtectionManager](https://developer.android.com/reference/android/security/advancedprotection/AdvancedProtectionManager)
- Android Developers Blog: [Stop malware from snooping on your app data (accessibilityDataSensitive)](https://developer.android.com/blog/posts/enhancing-android-security-stop-malware-from-snooping-on-your-app-data)
- Klara: [site](https://www.klaraapps.com/), [Play listing](https://play.google.com/store/apps/details?id=com.klara)

Secondary (press, marked in the text): Android Authority, Malwarebytes, The Hacker News (Android 17
Advanced Protection and accessibility); 9to5Google, Esper, Kaspersky (restricted settings on sideloads).

Not reached from this session: the Android 13 behaviour-change page's wording on restricted settings
(not found in the developer pages read), any dated Google announcement for the "autonomously initiate,
plan, and execute" sentence, and a third-party AI assistant's accessibility declaration (those are not
public). The owner can check the live Play Console form for any wording change before filing.
