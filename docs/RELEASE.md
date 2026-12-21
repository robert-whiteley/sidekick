# Releasing Sidekick on Google Play (and the App Store)

One app, `app.ondevice.sidekick`, on Google Play (the iPhone version: section E; plus small over-the-air quick fixes via EAS Update while the user base is small; see D). EAS builds the app bundle in the cloud, and `eas submit` uploads it. fastlane (`fastlane/`) pushes listing text and changelogs and moves releases between tracks. `scripts/release.sh` runs it all. It is a **dry run unless `--real`** is given.

Nothing here costs money. EAS free plan: up to 15 Android cloud builds (expo.dev/pricing, checked 25 Nov 2026; queued, low priority) and EAS Update for up to 1,000 monthly active users (no overage on the free plan: above the limit updates stop being served). When builds run out, build locally (`cd android && ./gradlew bundleRelease`) and upload the `.aab` with fastlane: free at any size. Play is already paid (one-off). OAuth sensitive-scope verification is free.

## A. Owner steps (once, in this order)

1. **Create the app** in Play Console: Create app → name "Sidekick", default language English (United Kingdom), App, Free. Accept the declarations. The package name is set by the first upload.
2. **Closed test, if this account needs it.** Personal developer accounts created after 13 November 2023 need **at least 12 testers opted in continuously for the preceding 14 days** before "Apply for production" unlocks. Google's review usually takes 7 days or less ([Google](https://support.google.com/googleplay/android-developer/answer/14151465), checked 25 Nov 2026). Organisation accounts are exempt. Start this early: it is the longest wait.
   - Test and release → Testing → Closed testing → create the track (name it "Closed testing"; the API calls it `alpha`) → add a Google Group or an email list of 12+ testers → share the opt-in link.
   - Testers must **stay opted in** for 14 days in a row. Anyone who leaves restarts their count.
   - Then Dashboard → Apply for production. You answer questions on how testers were recruited, their feedback and what changed. Tell Claude what testers said, and it drafts the answers.
3. **First upload by hand.** Play's API can't create the first release.
   - Claude runs `scripts/release.sh ship --real` up to the build and gives you the `.aab` download link from EAS. Or the owner runs: `npx eas-cli build -p android --profile production`.
   - In Play Console, Test and release → Testing → Internal testing → Create release → upload that `.aab` → accept **Play App Signing** → save. This fixes the package name.
4. **Give the existing Play service account access to this app.**
   - Play Console → Users and permissions → the service account's email (the one Pocket Animals uses) → App permissions → add Sidekick.
   - Grant: Releases (manage testing tracks, release to production), Store presence (edit listing), App access (view app information).
   - Put its JSON key at `./google-service-account.json` in this repo folder. It is gitignored; never commit it. Pocket Animals' key file can be copied locally, the same account.
5. **Website (privacy policy, support, data deletion).** The site is the public repo `robert-whiteley/sidekick-site`, served free by GitHub Pages at https://robert-whiteley.github.io/sidekick-site. Enter https://robert-whiteley.github.io/sidekick-site/privacy in App content → Privacy policy and in the OAuth consent screen; https://robert-whiteley.github.io/sidekick-site/delete-data where Play asks for a deletion link. `scripts/build-site.mjs` regenerates the site's privacy page from `docs/privacy-policy.md` (the same text as in the app).
6. **Support email: info@sashy.ai.** Already in `app.json` `expo.extra.support.email` (turns on About → Send feedback). Put the same in Play Console → Store settings → Store listing contact details.

7. **Store images.** See `fastlane/IMAGES.md`: icon 512 px, feature graphic 1024 × 500, and 2–8 phone screenshots with test data only.
8. **App content forms.** Claude has written the answers; paste them:
   - Data safety: `docs/store/data-safety.md`
   - Content rating, target audience, ads, app access: `docs/store/content-rating.md`
   - Foreground service declaration and demo video: `docs/store/permissions.md`. The video is unlisted on YouTube, recorded on the phone.
9. **Google OAuth verification**, for Gmail send and Google Tasks: `docs/store/oauth-verification.md`.
   - Add the **Play App Signing SHA-1** (Play Console → App integrity) to the Android OAuth client, or sign-in fails in store installs.
   - Submit the scope justifications and the demo video.
   - Until approved, only listed test users can sign in. The rest of the app is unaffected.

## B. Claude steps (each release)

1. `scripts/release.sh check`: typecheck, lint and tests; store text lengths; no secret files tracked; legal texts in sync; quick fixes never check automatically (`updates.checkAutomatically` must be `NEVER`; the app checks only when "Get quick fixes" is on).
   1a. **Expectations bench, before every release.** `gh workflow run model-benches.yml --ref main -f bench=expect` (about 25 minutes, three parts) and read its score line and misses: the owner's standing rule is that the app works in every way a person expects of an assistant (examples are classes, not one-offs; `docs/research/expected-behaviours.md`). Note the pass rate per group in the release notes' working file and in the matching `docs/requirements.yml` items (`app-expect-*`). A group that fell since the last release is fixed by class, or the release waits; a new class the owner reports is added to `bench/answers/expect-scenarios.ts` first, then fixed. Run `-f bench=decide,fill,context,agent` the same way if the change touched the sorter, tools or prompts.
2. Write plain-words notes (one change per line) and run `scripts/release.sh bump --version 1.0.1 --notes notes.txt --real`. This adds the entry to `src/content/changelog.ts` (shown in the app under What's new, once after the update) and sets `app.json` version. Commit, PR, merge.
3. Verify on the test phone first (preview build or dev build). Report what was checked on the device.
4. `scripts/release.sh ship --real`:
   - runs the checks;
   - builds on this machine (`eas build --local`) with versionCode N, one more than the highest build number either store has seen (`scripts/next-build-number.mjs`; needs the App Store Connect key too);
   - `eas submit` uploads to **internal, as a draft**;
   - writes the Play "What's new" (`fastlane/.../changelogs/<versionCode>.txt`) and attaches it.

   Use `--track alpha` to submit straight to closed testing.

5. Roll out the draft: `gh workflow run play-rollout.yml -f version_code=<versionCode> -f track=<track>` (or in Play Console). Or promote:
   - `scripts/release.sh promote --from internal --to alpha --real` (closed test)
   - `scripts/release.sh promote --from alpha --to production --rollout 0.2 --real` (20% staged), then `--rollout 1`.
6. Listing text changes: edit `fastlane/metadata/android/en-GB/*.txt`, run `node scripts/check-store-text.mjs`, then `scripts/release.sh metadata --real`. Add `--images` once the images exist.

Production releases and quick fixes need the owner's go-ahead (the session hook asks); secret files can't be committed (`scripts/check-privacy.sh`). fastlane needs Ruby and `bundle install` once (`Gemfile`).

## E. iPhone (App Store)

The same app for iPhone, bundle ID `app.ondevice.sidekick`, App Store Connect Apple ID `6838426860`
(`eas.json` → `submit.production.ios.ascAppId`). The App Store Connect record (name "Sidekick –
On-device AI", version 1.0) exists, and EAS holds the iOS distribution certificate, provisioning
profile and App Store Connect API key, so build and upload run without prompts. No Mac is needed.
Listing texts and form answers: `docs/store/app-store.md`; owner clicks: `docs/RELEASE-OWNER-STEPS.md`
section 10.

- Build: `npx eas-cli build -p ios --profile production` (cloud; EAS free plan, low-priority queue).
  Store builds go through `release.yml`, which sets the build number (see below).
- Upload to TestFlight: `npx eas-cli submit -p ios --profile production --latest`. TestFlight
  processing takes 10–30 minutes; then the owner installs it.
- Quick fixes: `scripts/release.sh update` publishes to both platforms; an update reaches an iPhone
  build only if its runtime version (native fingerprint) matches.
- Native side: `modules/sidekick-native/ios/` (Swift). `pod install` on the EAS machine downloads the
  LiteRT-LM xcframework (pinned SHA-256) into `modules/sidekick-native/ios/vendor/` and bundles the place list (both gitignored).
  `ios/` is generated (prebuild); never commit it.
- Not in China mainland (Pricing and Availability); see ADR 0006.
- iPhone screenshots: `node scripts/iphone-screenshots.mjs <folder>` turns iPhone 13 mini screenshots
  into the 6.5" size (1284 × 2778 JPEG).

**Review submission**: `node scripts/asc-submit.mjs --video <screen-recording link>` sets the App Review
notes (`docs/store/app-review-notes.txt`, the link goes in place of `{{RECORDING_LINK}}`), attaches the newest
processed build and submits, or resubmits after a rejection. `--notes-only` and `--attach-only` stop
earlier. Recording steps: `docs/store/APPLE-REVIEW-RECORDING.md`. It needs the team's App Store Connect API key. On the laptop: `ASC_ENV_FILE=~/pocket_animals/frontend/fastlane/.env` (the key
Pocket Animals uses). From a cloud session this needs GitHub secrets `ASC_KEY_ID`, `ASC_ISSUER_ID` and
`ASC_KEY_P8` added by the owner; until then submit from the laptop. Content rights are set on the app (no
third-party content). An empty extra draft submission sits in App Store Connect; harmless.

## Releasing from a session

From a pushed branch in one command: `node scripts/ship.mjs <branch or PR number> --release`
(`--track alpha` for a closed test) starts the checks the change needs, waits, squash-merges when
they are green, waits for CI on main, starts `release.yml` there, waits for it and prints the
stores' state. Without `--release` the same command stops after the merge and never starts a
release; with it the session hook asks the owner before the command runs. ("Checks" in
ARCHITECTURE.md has the rest: `--no-merge`, `--retry-failed`, which checks run for which paths.)

`gh workflow run release.yml` (track `store` by default) is one go-ahead for the whole release:

1. **Update or build**, worked out, not guessed: `scripts/ship-kind.mjs` compares this commit's
   native fingerprint (app.json `runtimeVersion.policy: fingerprint`) with the newest finished
   store build's. The same on both platforms: only JavaScript and assets changed, so an EAS update
   goes to the production channel and no store build is made. Otherwise both stores are built from
   the same commit. `-f kind=build|update` overrides.
2. **Builds** are uploaded by their EAS ids. A build that does not finish is reported with EAS's
   reason (cancelled, by whom, or the error) in the run's summary.
3. **Track store:** Play's draft becomes a completed production release (`scripts/play-rollout.mjs`),
   and the iPhone build goes to App Store review as the next version, released automatically once
   approved (`scripts/asc-submit.mjs`, the recording link kept from the earlier review notes, What's
   New from the changelog). While another version is in review, Apple takes no second one: the
   **App Store submit** workflow (every 15 minutes, `--if-ready`) sends it once nothing is in review.
   Other tracks: Play's draft on that track (`play-rollout.yml` rolls it out) and TestFlight only.

The owner's go-ahead in the session ("build it", "I approve that build") covers all of this: the
guard (`scripts/claude-guard.py`) lets it start without asking again.

## D. Quick fixes (EAS Update)

- For JS/asset-only fixes: `scripts/release.sh update --notes notes.txt --real` (channel `production`; `--channel preview` for test builds). Native changes (Kotlin, new native packages, app.json plugins/permissions) need `ship`: the runtime version is the native fingerprint, so an update only reaches builds it is compatible with.
- In the app: Settings → Advanced → **Get quick fixes** (on, Recommended). Checks only on Wi-Fi, at most every 6 h; a downloaded fix applies on the next cold start (never mid-use). Off = Sidekick never contacts Expo. The request carries runtime version, platform, channel and current update id; Expo sees the IP (privacy policy item 6).
- **At ~800 monthly users** (Play Console → Statistics → monthly active users), act before the free 1,000-MAU limit: either switch the default to off and ship fixes as Play builds only (free at any size; owner's long-term plan), or self-host the update server: **expo-open-ota** (github.com/axelmarciano/expo-open-ota: MIT except its `ee/` enterprise folders, which are not needed; active, last push 23 Nov 2026; implements the Expo Updates protocol, runs on free hosting with S3-compatible storage) and point `updates.url` at it in the next build. Expo itself (the SDK, MIT) stays free; only EAS cloud services have paid tiers, and none is required.

## C. Known issues before launch

- **Saving to the gallery** now runs without READ_MEDIA permissions (blocked for Play's photo policy). Check Save in the moment player on the phone.
- **CALL_PHONE** is now declared. Check "call Sam" on the phone.
- **Background playback** of saved clips is off (no mediaPlayback service). Clips stop if the app is left.

## Accessibility service flag (screen text)

The screen-text Accessibility service (ADR 15, `docs/decisions/0015-screen-text-service.md`) is **not in store builds** until the owner has filed the Play Console Accessibility API declaration with its demo video (`docs/local-work-needed.md`). It is behind the build flag `SIDEKICK_A11Y`:

- **Off (default):** unset, `0` or anything but `1`. The manifest has no accessibility service, the Kotlin service class is not compiled (`src/a11y/java`), and Settings shows no "Read the screen text". `release.yml` pins `SIDEKICK_A11Y: '0'` on the Android build job.
- **On:** `SIDEKICK_A11Y=1` at prebuild/Gradle time. The emulator workflow (`android-emu.yml`) and the `development` EAS profile set it; locally: `SIDEKICK_A11Y=1 npx expo prebuild --platform android && cd android && ./gradlew assembleDebug`.
- **To ship it:** after Play accepts the declaration, change `SIDEKICK_A11Y` to `'1'` in the Android job's env in `release.yml` and update `__tests__/screen-build-flag-test.ts` (it pins `'0'`) in the same commit. Never set it in the `production` or `preview` EAS profile first.

`__tests__/screen-build-flag-test.ts` fails if the production manifest gains an accessibility service or a store workflow turns the flag on.

## Play form builds (`forms`)

Play Console shows a declaration form (SMS and Call Log, Accessibility API, Health apps, phone permissions) only after a bundle that declares the permission has been uploaded, and it blocks rolling that bundle out until the form is filled. Store builds keep these permissions out (`app.json` `blockedPermissions`, the `SIDEKICK_A11Y` flag), so the forms never appear. A forms build is one upload that declares them all, so the owner can file every form in one sitting (`docs/OWNER-PLAY-FORMS.md`).

- **Run it:** `gh workflow run release.yml -f track=internal -f kind=build -f forms=true`. The `forms` input (boolean, default false) sets `SIDEKICK_FORMS=1` and `SIDEKICK_A11Y=1` on the Android job.
- **Internal track only.** The `plan` job fails the run at once, before anything is built, unless `track=internal` and `kind=build` (an EAS update cannot carry permissions); the Android job checks `track=internal` again. Never roll the bundle out to testers outside the owner's own list, and never promote it: it declares permissions Play has not approved yet.
- **What the flag does** (`app.config.js`, `plugins/with-screen-service.js`, `modules/sidekick-native/android/build.gradle`): `SIDEKICK_FORMS=1` takes exactly `READ_SMS`, `SEND_SMS`, `READ_CALL_LOG`, `READ_PHONE_STATE`, `ANSWER_PHONE_CALLS` and the five `android.permission.health.READ_*` permissions out of `blockedPermissions` at prebuild time, and implies `SIDEKICK_A11Y=1` (the screen-text service is declared and compiled in). Nothing else changes: photos, media and overlay stay blocked.
- **Off everywhere else:** without the input every `release.yml` build (store, alpha, beta, internal) has `SIDEKICK_FORMS=0` and `SIDEKICK_A11Y=0`, exactly as before. No other workflow and no EAS profile sets it. `__tests__/forms-build-flag-test.ts` proves the default build still blocks everything and the flag unblocks only that list.
- **After the forms are accepted:** the permissions go live in store builds by removing them from `blockedPermissions` (and, for screen text, flipping `SIDEKICK_A11Y` as in the next section) in a normal commit; the forms build is then no longer needed.

## Releasing from any session (cloud or laptop)

Future sessions run in the cloud, which has no local key files and no phone. Everything that ships
goes through GitHub Actions instead, so it works the same from the cloud or the laptop:

- **Store builds and uploads:** `gh workflow run release.yml -f track=alpha` (or `node scripts/ship.mjs <branch> --release --track alpha`, which checks and merges the branch first): both stores from one commit; starting it either way shows the owner an approval prompt in the chat. Direct EAS store builds and `scripts/release.sh ship --real` are blocked, and production promotions and quick fixes ask the owner (`scripts/claude-guard.py`).
  (`.github/workflows/release.yml`): Android (ubuntu-latest) and iOS (xcode-27 runner, Xcode 27.2, iOS 27 SDK: `scripts/use-xcode.sh`; Apple refuses uploads built with an older SDK from April 2027, ITMS-90725) are built at the
  same time on GitHub's free runners with `eas build --local` — never on EAS's servers, whose free
  build quota ran out (30 Nov 2026; Expo: once it is used up, "run builds locally"; local builds
  never reach EAS's build queue). EAS still keeps the signing credentials. **Build numbers:** the
  Android versionCode and the iOS build number (CFBundleVersion) are one number N, the same on both
  stores: the plan job takes one more than the highest either store has ever seen
  (`scripts/next-build-number.mjs`: Play's versionCodes on every track and every uploaded bundle,
  App Store Connect's builds and build uploads, refused ones included; it fails rather than guess
  when a store can't be read) and builds with `SIDEKICK_BUILD_NUMBER=N` (`app.config.js`;
  `eas.json` `appVersionSource: local`, no autoIncrement, EAS's own counters are no longer used).
  Each build job reads the number back from the AAB / IPA and fails unless it is N. A one-store
  run (`platform=android|ios`) takes the same next number; builds given by id keep theirs. If one
  platform fails before uploading, re-run only that one with the first run's number so both stores
  still match: `gh workflow run release.yml -f platform=ios -f build_number=<N of the first run>`
  (the plan checks that the store(s) being built don't already have it, and fails if they do). The AAB goes to Play with
  `eas submit --path` (track `alpha` = closed test; `internal`, `beta`, `store` = production only
  after the owner's go) and the IPA to TestFlight; submissions are not metered. Android takes about
  50 min (four ABIs of the C++; Gradle 46 min), iOS about 25 min (dry run, 30 Nov). `builds="<android id> <ios id>"` still uploads finished
  EAS builds by id. `gh workflow run release-dry-run.yml` builds both the same way and keeps them as
  run artifacts, uploading nothing. Cloud builds are blocked everywhere: `scripts/claude-guard.py`
  (any `eas build` without `--local`) and `__tests__/no-cloud-builds-test.ts` (workflows, scripts).
  The test phone keeps using the Play-signed APK (`play-apk.yml`): an APK signed with the upload key
  cannot install over the Play-installed app, which Play re-signs with its app signing key. Watch with `gh run watch`, and after starting it run
  `node scripts/store-status.mjs --watch build --run <run id>`: the session-start check then reports
  TestFlight processing, the run, App Store review and the Play tracks, only when something changes or
  is wrong, until nothing is outstanding (marker `.claude/store-pending.json`, git-ignored; offline or
  without the keys it says nothing).
- **Quick fixes (OTA):** every merge to `main` publishes an EAS update to the `preview` channel (CI).
  Promote with `eas update:republish --channel production` (needs `EXPO_TOKEN`; run it through a
  workflow from the cloud).
- **Secrets (GitHub → Settings → Secrets → Actions):** `EXPO_TOKEN` (set) and
  `GOOGLE_SERVICE_ACCOUNT_JSON` (the Play upload key, the same one Pocket Animals uses; the owner adds
  it once with
  `gh secret set GOOGLE_SERVICE_ACCOUNT_JSON -R robert-whiteley/sidekick < ~/pocket_animals/frontend/google-service-account.json`).
  iOS signing and the App Store Connect upload key live on EAS (set up with `eas credentials -p ios`,
  26 Nov), so nothing for iOS is needed in GitHub.
- **Play release status:** Play only accepts draft releases until the app's first review passes;
  `eas.json` uses `releaseStatus: draft`, so after each upload roll the draft out with the Play
  rollout workflow: `gh workflow run play-rollout.yml -f version_code=<versionCode> -f track=alpha`
  (`scripts/play-rollout.mjs`: edits.insert, PUT the track with that versionCode as completed,
  edits.commit; the versionCode is in the Store status run). Once the app is approved, switch
  `closed` to `completed` so uploads reach testers without it.
- **Phone testing** needs the laptop (adb over Wi-Fi to the Pixel 5; `scripts/phone.sh`). The cloud
  can build and ship but can't test on a phone.

## Skipping the release gate (owner decision, 8 Dec 2026)

`release.yml` has a `skip_gate` input (default false). When true, the `gate` job (open `app` and `release` requirements in `docs/requirements.yml`, red or unfinished heavy checks on main) is skipped and the plan job runs. The owner decided on 8 Dec 2026: "full builds for everyone, no one uses the app now anyway, except me." Use it only on the owner's say-so: `gh workflow run release.yml -f skip_gate=true`.

## Blind round before every release

`release.yml` fails early (job `blind`) unless a blind run exists for the commit being released and the
round's findings (`blind/findings/<round>.json`) are all resolved: nothing open, nothing waiting for the
owner. Write, run, judge, fix and confirm the round first: [BLIND-TESTING.md](BLIND-TESTING.md). The
`skip_blind` input is the emergency override (the owner's call); `skip_gate` does not skip it.
