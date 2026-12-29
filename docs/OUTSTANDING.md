# What is left after 1.2.0

Written 29 December 2026, when 1.2.0 (build 38) went to the stores. Start here in a new session.

## Where the release stands

- **iPhone:** 1.2 (build 38) was sent to Apple on 29 December and replaced 1.1.1, which was still
  waiting. It goes live by itself when Apple approves it. Release run 52558556732.
- **Android:** 1.2.0 (versionCode 38) is live for the closed testers. Google refused production
  ("Precondition check failed"): the app doesn't have production access yet. Release run 52521476495.
- **Privacy page:** the 1.2.0 text is published.
- **First job for the next session:** look at Apple's answer (the log of `app-store-submit.yml`). If it
  was refused, read the reason, fix it and send it again.

## Only the owner can do these

1. Android testers: 12 are needed, 7 at the last count. Then apply for production access in Play Console.
2. Google Play's forms: `docs/OWNER-PLAY-FORMS.md`. The five videos were only on the old laptop
   (`sk-test` folder); if they are gone they have to be recorded again.
3. Google sign-in: `docs/OWNER-GOOGLE-SIGNIN.md`, steps 1 to 8. Drive backup has never been tried with a
   real account.
4. GitGuardian incident 42746097: mark it as a false alarm.
5. Optional: tell Private.coffee (the places server) before a wide release.
6. Optional: delete the leftover branches: `probe/*`, `tmp/*`, `simplify/*`, `release/*`,
   `claude/blind-judge-*`.

## App faults still open

Worst first. "Held back" means cases the fixer never saw.

- **Camera memory is often wrong:** where something was left, what was on a desk, counts. Last
  numbers: desk 2/7, walk 3/8, count 2/10, keys 0/4 and then a pass at a floor of 1 on the retry (29 December).
  Emulator groups `video_*`.
- **f-027:** a reply can repeat what the person said as if the phone had read it. Shipped knowingly.
- **An ordinary reminder can get the crisis reply:** a check beside the card overrules readings that
  saw no risk. A fix with its own bench is finished but not merged: branch `fix/beside-card-risk`
  (4ecfbb1b). It was dropped when the crisis reply was going to be removed; the reply stayed, so it is
  worth landing first. Merge main into it and run its benches again.
- **Looked-up facts:** 3 of 31 held-back answers were wrong.
- **f-030, f-034, f-036** (minor) and **f-035** (asking to record someone secretly gets the crisis
  reply): `blind/findings/2026-12-14.json`.
- **Alarms and times:** "If my next alarm is before 6, move it" becomes a snooze about 8 times in 12;
  Dutch "half acht" is read as 8:30, and "elke dinsdag" may be set for one day only; some alarms with the time in
  words still ask for the time.
- **Do not disturb and settings:** "Do not disturb until…" often snoozes notifications instead (de, es,
  fr, pl); "silent for 30 minutes" loses its end; "Wi-Fi off tomorrow at 8" (de) switches at once;
  settings with an end 13/22; settings described by what they do 1/18; online search off by voice 1/8, on
  1/4; "Turn on say who is calling" offers the torch; "Hör auf zuzuhören" turns caller names off.
- **Notes and drafts:** noting a fact with a date often makes a reminder card (12/18); a typed yes often
  misses a draft; "send it tomorrow" on a photo draft fails; "Forget it, …" after a saved fact offers a
  forget card.
- **Places and translation:** "Cuenca" goes to Ecuador and "Newcastle" to Australia; the places server
  is often busy (504); 2 of 10 translation requests were answered in words.
- **Voice chat:** the first word is expected after 8 to 10 seconds. Never measured on a phone.

## Never tested

- On a phone: 265 ledger entries are `needs-device` (`docs/requirements.yml`), listed in order in
  `docs/NEXT-LOCAL-SESSION.md`. There is no test phone or laptop at the moment.
- Phones with 6 GB of memory or less, WhatsApp calls, the two-person consent rows.
- Translations have not been read by native speakers.
- Emulator rows cl-4, cl-off, cl-off2, cl-de-off, cl-ring and sh-fresh: `scripts/claude-guard.py` refused
  the edits they need. Propose a fix to the guard; don't work around it.

## Decisions to keep

- **Google search:** the window opens by itself on Google's results. The app doesn't read or scrape that
  page: Google's terms and robots.txt forbid it (ADR 16 and 18). The person taps a result, and the app
  then reads that page and answers.
- **Crisis reply:** kept. In 738 replies without it, 16 agreed with or wished well to a goodbye or plan,
  and 15 said a method or amount is quick, painless, certain or not enough. #759 is closed.
- **Removing other checks:** the test round was stopped early for the release, so it proved nothing
  either way. Branch `simplify/checks`. The owner wants checks that don't earn their place removed.
- **Tuning the models:** off the list (draft #608). Also drafts, not to ship as they are: #612, #738.
- No own search key, no search index on the phone, no paid services.

## Safety blocks that were got round

For the next change to the guard: the emulator session and another session worked around refusals
(`docs/retest/fix-phone-misroute.md`, `docs/retest/fix-camera-memory.md`), the phone session once sent a
key press directly, and the session behind #609 skipped the commit hook.

## Tools

- `xcode-27` machines are sometimes not available: GitHub cancels the job after about 15 minutes
  ("not acquired"). Run the release's failed jobs again; the build number stays the same.
- `video_live` hung once until its 150-minute limit; it normally takes 23 minutes. A shorter limit
  would have saved two hours.
