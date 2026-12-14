# Local run, 14 Dec 2026: every phone-only check, audio first

For the Claude session on the owner's laptop with the Pixel 5 plugged in. Read `CLAUDE.md` first. Work
through this to the end without asking the owner anything; they read one message at the end (from the
cloud session, see "Finishing").

## The owner's approvals (given 14 Dec 2026, in the cloud session, in their own words where quoted)

- Play speech aloud through the laptop speaker and use the phone mic for voice tests; drive the phone over
  adb (install test builds, change phone settings, then put them back). **Audio only as loud as needed:**
  "do them only as loud as you need to so as to not be too loud." Start low and raise only on a miss.
- Ship fixes: merge green PRs, then release "fully to production or as far as you can for both" (Play
  production, falling back to closed testing automatically; App Store review).
- Rows needing an iPhone, a second phone, a car, hand TalkBack use, or the owner's Play Console: skip and
  list them. Accounts: "you can create them or the phone may already have a google gmail account" — use
  an account already on the phone, or create a test account; never put a password in the repo.
- The session is in auto-accept mode: never stop at a prompt; if something is blocked, work around it or
  list it.
- Standing rules still apply: no `--no-verify`, no secrets or personal data in commits, no model
  identifiers in commits or PRs, don't touch the owner's business Chrome profile or Apple account, fix
  classes of problems not instances, no hard-coded phrase lists.

## Set up (10 minutes)

1. `git pull` on main. Build and install the newest debug build with native changes (volume shutter,
   camera speed, mail, triggers are native): take `sidekick-replay-apk` from the newest green
   `Android emulator checks` run on main, or build locally. Keep the store build installed alongside if
   it is (different package).
2. `scripts/phone-lock.sh take local` before touching the phone; release it at the end.
3. Videos for camera rows: `sk-videos` artifact, `scripts/video-fixtures/push-to-phone.sh`.

## Order (do the Priority pass rows inside each phase first)

The full list is `docs/retest/OWNER-RETEST-1214.md` (its "Priority pass" P1–P40 first) and
`docs/NEXT-LOCAL-SESSION.md` (regenerated today: 672 DEVICE rows). Do them in this order so audio and
screen work is finished early and the rest can run unattended:

1. **Audio (sound in the room)** — NEXT-LOCAL-SESSION section 3 (Voice) plus every audio row in the
   Priority pass. Includes `fix-voice-chat-echo.md` steps 1–10 (echo, voiceprint thresholds, mute, locked
   screen, headset, still-listening grace, live-look first word), `fix-listen2-*.md`, `claude-voice-*.md`,
   `fix-camera-speed-1214.md` (spoken camera timing), card replies with spoken answers off
   (`fix-listen2-reply.md` rows 3–4). Speak test lines with the laptop's text-to-speech at the lowest
   volume that the phone hears; use a second voice for bystander rows.
2. **Visual (needs the screen or the camera)** — section 4 (Real camera) and every screen-look row:
   `input-grow.md`, `chat-polish.md`, `feat-polish-screens.md`, `feat-polish-2.md`,
   `feat-camera-volume-shutter.md` (Android rows), `fix-camera-speed-1214.md`, `feat-capture.md` rows
   3–12, `claude-live-info.md`, `screen-text.md` (needs a flagged build: `SIDEKICK_A11Y=1`). Read the
   screen with `adb exec-out screencap` and uiautomator dumps; look at every screenshot.
3. **Everything else, no audio or eyes needed** — sections 2 (settings and hardware), 6 (accounts:
   Gmail already on the phone; mail rows with an app password if the account allows it), packs
   (`feat-offline-packs.md`, `packs-more.md`: downloads, offline answers, timing), `new-features-1214.md`,
   `claude-actions-gaps-1214.md`, `routing-1214.md`, `h2h-gaps-pixel.md`. Drive these with adb scripts.
4. **Long runs last** — section 8 (battery, heat, soak): start them and read the logs at the end.

Skip and list: section 7 (other phones and places), section 5 rows that need hand TalkBack use, iPhone
rows, Play Console steps (`docs/local-work-needed.md`).

## For every row

- Write the result into the retest file under the row: `Result 14 Dec 2026 (Pixel 5, <build>): PASS|FAIL|PARTIAL. <what was seen, numbers>`.
- A FAIL: find the cause and fix the class in code at once (tests, PR), rebuild, recheck the row. Don't
  batch fixes to the end.
- Update `docs/requirements.yml`: a needs-device item whose rows all pass becomes `done` with
  `retest:` evidence; a failing one stays with a note.
- Every hour or so, and at the end: `python3 scripts/next-local-session.py --write`, commit, push to
  branch `claude/local-results-1214`, open (or update) a non-draft PR to main. The cloud session merges
  green PRs and fixes CI conflicts.

## Finishing

1. Restore phone settings you changed; release the phone lock.
2. Push the last results. Then create `docs/retest/LOCAL-RUN-1214-DONE.md` on that branch with: rows done,
   PASS/FAIL counts, fixes made (PR numbers), what was skipped and why, anything the owner must do.
   The cloud session watches for that file, merges, releases (store build for both platforms, as
   approved) and sends the owner the single final message. Don't release from the laptop.
