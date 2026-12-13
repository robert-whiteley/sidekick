# 15. Reading the screen text: a read-only Accessibility service, behind a build flag

Date: 2026-12-13 · Status: decided, **not in store builds yet** (waits for the owner's Play Console
declaration) · Asked by the owner: "build ALL the features the research marks Allowed that would be
useful, within the policy lines." Research: `docs/research/accessibility-service.md`.

## What was decided

Sidekick gets an `AccessibilityService` whose only job is to **read the text on the screen** (and,
with a second switch, remember it). It is for a general assistant that is not an accessibility tool,
so it is held to Google Play's narrowest reading of the policy. The line:

| Allowed (built)                                                                                   | Never (and a test fails if it appears)                                          |
| ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Read window text when the user asks (voice, assistant gesture, tile, widget)                      | `performAction`, `performGlobalAction`, `dispatchGesture`, any gesture          |
| Summarise or translate it; pull out dates, addresses, tracking numbers, phones, emails, links     | `takeScreenshot` or any screenshot through the service                          |
| Confirm cards and links: Sidekick's own intents act, after a tap                                  | Typing, tapping or scrolling in another app                                     |
| Reply drafts to the clipboard, Share, or the Sidekick keyboard's "Insert reply" chip (user taps)  | The service typing a reply                                                      |
| Read aloud with pause, back, next                                                                 | `android:isAccessibilityTool="true"` (it is not one)                            |
| One timeline: "what was that?" is recency as a ranking signal (no second buffer)                  | Networking in the service package; text leaving the phone                       |
| Opt-in screen memory (second switch, second disclosure), encrypted, 7 days by default, searchable | Reading password fields, or the always-excluded apps (banks, password managers) |
| Per-app exclusions, user-editable                                                                 | The AI agent, a routine or a voice command driving other apps through it        |

## How the line is enforced (not only written)

- **Read-only by configuration.** `res/xml/sidekick_screen_service.xml` asks only for
  `canRetrieveWindowContent`; no gesture, screenshot, touch-exploration or key-filter capability, and
  `isAccessibilityTool` is never set. `__tests__/screen-guard-test.ts` fails on any of the forbidden
  calls or capabilities and on networking (`java.net`, OkHttp, sockets, WebView, INTERNET) in the
  service package and the JavaScript bridge.
- **No consent by anything but a tap.** Only the disclosure's "Agree and continue" calls
  `recordConsent`; back, home, dismiss, a timeout or "Not now" close it with no consent
  (`disclosureStep`, tested). The screen settings are deliberately not in the settings registry, so
  a voice command, a routine or the agent cannot turn them on, widen them or clear an exclusion.
- **One timeline.** Screen text is `moments` rows with `kind='screen'` in the same SQLCipher
  database, embedded by the existing batched job, ranked with a recency boost (half-life 6 hours)
  after the normal fusion, so "what was that?" and "what did Sam say about the book?" use the same
  search. Without the memory switch there is no lookback and nothing is stored.
- **Backup and export.** Screen rows are left out of Drive backup and Export everything unless
  "Include in backups" is chosen; the consent switches are "this phone" settings, so a restore never
  carries consent to another phone.
- **Battery.** Window-state events only; content-change events only while memory is on, settled
  2.5 s and at least 8 s apart; skipped when the screen is off, locked, excluded, or the phone is
  hot; embedding is batched.

## The release gate

The service is **in no store build** until the owner has filed the Play Console Accessibility API
declaration with its video (`docs/local-work-needed.md`). `SIDEKICK_A11Y=1` at build time:

1. `plugins/with-screen-service.js` adds the manifest `<service>` (and removes any trace when off);
2. `modules/sidekick-native/android/build.gradle` compiles `src/a11y/java` (the service class) only
   then, so an unflagged build does not even contain the class;
3. JavaScript sees `SidekickNative.screenServiceBuilt()` is false and shows no setting, no tile
   action and no `screen_text` service path (the assist-screenshot path is unchanged).

It is on in the emulator workflow and the `development` EAS profile; `release.yml` pins it to `'0'`.
`__tests__/screen-build-flag-test.ts` checks the production manifest has no accessibility service,
that only `'1'` turns it on, and that no store workflow or profile sets it. `docs/RELEASE.md` says how
to flip it.

## Alternatives rejected

- **A separate "recent screens" buffer for lookback.** The owner wants one mechanism for all time; the
  timeline already stores, encrypts, expires, embeds and searches. A second buffer would be a second
  thing to delete and disclose.
- **Always-on reading with no memory switch.** Reading every screen all day is a different data use
  from answering when asked; it needs its own disclosure and its own switch.
- **Acting for the user (tap, type, send).** Outside what Play allows for a non-accessibility tool
  and outside what Sidekick promises; Sidekick's own intents act after a confirm card instead.
- **Screenshots through the service.** The assist path already gives one when the user asks; the
  service never takes one.

## Consequences

- Android may block the service (Advanced Protection; some apps hide their text); the feature then
  says so and falls back to the assist path.
- Any later change to what the service does (a new data use, any gesture capability) bumps
  `DISCLOSURE_VERSION`, asks everyone again, and means redoing the declaration and its video before
  the release.
- Device checks (the grant screen, a real app, the tile, the widget, the keyboard chip) are
  needs-device: `docs/retest/screen-text.md`.
