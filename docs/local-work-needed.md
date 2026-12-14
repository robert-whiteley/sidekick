# Local work needed (things only the owner can do)

Steps Claude cannot do from a session: they need the owner's Play Console login or a real phone.
Each says what is done already and what is left.

## Screen text (Accessibility service)

Built and tested, **kept out of store builds** by the build flag `SIDEKICK_A11Y` (off unless `1`;
`release.yml` pins it to `'0'`). Design and the line drawn: `docs/decisions/0015-screen-text-service.md`.
Do these in order; do not flip the flag before step 5 is accepted.

1. **Install a flagged build on the phone and try it.** `eas build --profile development` (sets
   `SIDEKICK_A11Y=1`), or a local `SIDEKICK_A11Y=1 npx expo prebuild` and Gradle. Open Settings →
   Read the screen text, tap Turn on, read the disclosure, Agree, switch Sidekick on in Android's
   Accessibility settings. Work through `docs/retest/screen-text.md` (all rows are marked DEVICE).
2. **Record the demo video** on that phone (Play wants it with the declaration; captions on). The
   script (from the research, step 4):
   1. Open Sidekick; Settings → Read the screen text.
   2. Tap **Turn on**: show the whole disclosure screen, scrolling slowly to the end. Say or caption
      that it is its own screen, with its own Agree.
   3. Press **Back** once: the disclosure closes and the switch is still off (back is not consent).
   4. Tap **Turn on** again, then **Agree and continue**; Android's Accessibility settings open;
      switch Sidekick on and confirm Android's warning.
   5. Open another app (a message or a web page). Ask "what's on my screen?" (or tap the Read my
      screen tile): show the summary. Show a confirm card for a date and a tracking number, and the
      Read aloud bar with Pause.
   6. Show the persistent notification ("Sidekick can read the screen") with Pause, and the
      excluded-apps list.
   7. Show **Not now** on the disclosure (nothing turns on), then trigger the disclosure again.
   8. Show the separate **Remember what I see on screen** switch and its own disclosure.
      Upload as an unlisted video and keep the link.
3. **Play Console → Policy and programs → App content → Accessibility API declaration** (the Accessibility Service declaration form; menu
   names move; use Play's search). Choose "not an accessibility tool". Why it is needed: App
   functionality. Paste the use text from `docs/store/permissions.md` ("Read the screen text").
   "Do you collect and/or share personal or sensitive data using the accessibility capabilities?":
   on-device only reading is not "collected" in Data safety's sense (nothing is sent off the device);
   being conservative is allowed. If you turn on "Include in backups" as a default (it is off), say yes.
   Add the video link.
4. **Store listing and Data safety.** The drafts are in the repo and not published: add the line in
   `docs/store/permissions.md` ("Store listing text for screen text") to the full description; check
   `docs/store/data-safety.md` (the answers are unchanged: nothing leaves the device); publish the
   updated privacy policy (`docs/privacy-policy.md`, "Last updated" 13 December 2026) to the site.
5. **Wait for the declaration to be accepted.** If rejected, read the reviewer's note, fix that item
   (usually disclosure placement or listing text), and resubmit. Do not ship earlier.
6. **Flip the flag.** In `.github/workflows/release.yml` set `SIDEKICK_A11Y: '1'` in the Android job
   env (and update `__tests__/screen-build-flag-test.ts`, which pins it to `'0'`, in the same
   commit), then release as usual (`docs/RELEASE.md`, "Accessibility service flag").
7. Any later change to what the service does means redoing steps 2 and 3 first.
