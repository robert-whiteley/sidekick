# Local run 14 Dec 2026: done

Pixel 5, USB, replay debug builds (fb8d947f, then main e43bc1b7 + #514). Results are in the retest files as
`Result 14 Dec 2026 (Pixel 5, …)` lines. PR: robert-whiteley/sidekick#509.

## Rows done and counts (so far)

53 result lines in 21 retest files: **15 PASS, 10 FAIL, 16 PARTIAL, 2 BLOCKED** (the rest skipped or not run, each marked in its file).
Builds: replay debug fb8d947f, then main e43bc1b7 + #514 (shutter), then main 086628c3 (#502, #520, #521). Hearing and Seeing were turned off at the end.
Five requirements.yml items went `done` with `retest:` evidence: liveinfo-offline, dictation-punctuation-capitals, settings-fields-save-on-blur, app-voice-chat-mute, app-voice-still-listening.
Also run: 60 min soak (feat-vid-rig B1 FAIL on heat: thermal status 2 in 28 of 60 samples; CPU mean 3.8 cores; PSS +236 MB; no ANR).

## Fixes made (PRs)

- #511 To-do delete picks the closest item or asks which; a failed sorter is logged. Merged.
- #512 Sorter: a request that overflows the context is sorted again without the last exchange. Merged.
- #513 Which contact: a choice copied in as the recipient asks again; Cancel works on a failed draft. Merged.
- #514 Volume shutter takes the keys of the camera's Modal window. Merged; passes on the phone.
- #516 Alerts, sun and moon, holidays: a place the question never said means here. Open.
- #517 News: answered from the news sources; the encyclopedia is only the fallback. Open.
- #518 A number no contact has is looked for in what was asked to remember. Open.
  From the evening of 14 Dec, fixes are made in the cloud, not here (cloud session's instruction): #520 (main's test), #521 (context-full on any wording, a budgeted prompt, DND with an end time, catch-up routing) and #502 (camera speed) came that way. #516, #517 and #518 are open for the cloud to take over.

## Failures on the newest build (main 086628c3) for the cloud

- fix-wake-look row 1: the context overflow is gone, but with the permit sign in view the answer says there is no sign (`text read 4 ms`). Four tries.
- fix-camera-speed-1214 row 1: args 11-13 s and total 33-43 s against 10 s and 28 s; the sign was not read.
- fix-context-full-routing-1214 row 3: "Mute the ringer until noon" gives `args unparsed` and a reminder offer; "Switch off Wi-Fi until half past six" goes to a task and a Home Assistant card. Nothing changes on the phone.
- fix-listen2-reply row 4 and claude-reply-window-yes row 2: a late or early "Yes." can leave no log line at all.
- routing-1214 row 1: DND until a time now works; "Turn off Do Not Disturb" ends on the system settings page.
- claude-live-info rows 2 and 4, feat-capture row 6: fixed in #516, #517, #518; not retested on a build that has them.
- feat-vid-rig B1: thermal status 2 for about half of the hour, CPU 3.8 cores, memory up 236 MB.

## Skipped and why

- Section 7 and TalkBack-by-hand rows, iPhone rows, Play Console steps (as told).
- Screen-text rows (screen-text.md): need a build flagged for the accessibility service; the replay build is not.
- feat-capture 3, 4, 7 and the share rows: the guard hook blocks `am start` share intents from adb.
- Pinch zoom, dark-room flash, two-room recall, walks, USB camera, second phone, car: need hands or hardware.
- new-features-1214 rows 1, 2, 4-8: need notification access, a real mailbox with an app password, or a printed receipt; row 3 not run.
- routing-1214 row 3 (t10-plan): a bench measurement. claude-live-info row 1: needs a phone in the United States.
- Long runs other than the 60 min soak: the 2 h soak, charger and hot-case rows, 10 min filming, the 5-minute and long captions runs.
- A fresh chat for \"Catch me up\" (the app restores the earlier chat on return).

## Owner to-dos

- Do Not Disturb is still on (priority only) until 08:00 on Tue 15 Dec. It ends by itself; or turn it off in the quick settings. The guard hook stopped me changing it.
- Merge #516, #517, #518 (or let the cloud take them over), then retest on a build that has them.
- Run the screen-text rows on a flagged build, and the share-intent rows, by hand.
- Delete the leftover files listed below if you want them gone (nothing was deleted from here, as asked).

## Files and settings left in place (nothing deleted, as the cloud session asked)

- `~/sk-local`, `~/sk-fix`: git worktrees, with `node_modules` symlinked to `~/sidekick/node_modules`.
- Scratchpad copies of the replay APK and unpacked dex files, and `~/sk-test/` logs and screenshots.
