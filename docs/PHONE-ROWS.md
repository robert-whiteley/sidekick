# The phone rows: what the emulator can prove, and what needs the Pixel

Every outstanding phone row, sorted on 22 Dec 2026 from `docs/NEXT-LOCAL-SESSION.md`,
`docs/PLAN-AUDIT-1221.md`, `docs/LOCAL-RUN-1222.md` (on `claude/local-results-1222`) and the retest files
in `docs/retest/`, those of the open pull requests included.

**An emulator pass proves behaviour, never speed.** The emulator runs the same app and the same models on
a server's processor: which tool a request reaches, the card, the reply and what changed on the phone are
the same; seconds, heat and battery are not. No row about time is passed by it.

|                                                                                                           | Rows |
| --------------------------------------------------------------------------------------------------------- | ---: |
| Outstanding                                                                                               |  596 |
| **E**: an Android emulator can answer it                                                                  |  420 |
| of which asked by the `rows` flow                                                                         |  345 |
| of which asked by a flow that was there before                                                            |   28 |
| of which no flow asks yet                                                                                 |   47 |
| **P**: not on an emulator                                                                                 |  176 |
| of which the Pixel                                                                                        |  128 |
| of which something other than the Pixel (iPhone, a second phone, a car, an account, a person's judgement) |   48 |

A row that is asked is not a row that has passed. Results are written in the retest files after a run on
main, not here.

## Running the emulator rows

`scripts/emu-rows/rows.py` holds the questions, what is set up before each and what must come;
`scripts/emu-rows/run.sh` asks them on the emulator. One job per group:

```
gh api -X POST repos/robert-whiteley/sidekick/actions/workflows/android-emu.yml/dispatches \
  -f ref=main -f 'inputs[flows]=rows:home rows:brands rows:care rows:snooze rows:alarms'
```

`rows` alone runs all 28 groups, which is most of the shared runners for an hour or two: the five release blocker
groups first, the rest after. Changing the rows never rebuilds the app.

Each case is scored on the texts on screen after its own question, on the app's log lines written while it
ran, and on the state read back (the next alarm, the waiting notifications, contacts, calendar events,
sent texts). A `SETUP` result is the test's own failure, not the app's. A failed row is asked twice more in the same job:
`ONEOFF` passed both times, `FAIL` did not. The rows that lock the app or delete its data are asked once. People, numbers and events are made
up. `rows.py covers` prints which case answers which row.

## Not covered by any run

- `perf-first-ask` F8 and F9: they need one build installed over another. F10: it needs a saved smart home box.
  F11, and #703's P1 and P2: a question asked right after a new install, before the app is ready.
- W19: it needs an offline maps app.
- T10: it needs something heard the day before.
- `fix-english-only-medium` 4 to 7: two people and their consent.
- `feat-caller-name` 11: a WhatsApp call. 6: this version ships without the permission to answer calls.
  4: a second call during a call.
- `fix-caller-name` 1 (stop announcing), the first half of 3 (the same in German) and 4 (ringer on silent): the
  emulator script can't read the ringer yet.
- `feat-read-aloud-parts` 1 and 2: they need another app's long page on screen; the phone's voice block opens one.

## Checked on the phone

- Export everything, backup and restore (`fix-export-all-data` X1 to X3, `qol-export-delete`). The `export` group
  is left out of the full run: its own steps are not right yet, so it proves nothing.

## The phone session, shortest order

About 15 hours of Pixel time in all, and 38 minutes of it before a release. These are estimates,
not measurements. Stop after any block; each stands alone.

| Order | Block                                                                                                         | Minutes |
| ----: | ------------------------------------------------------------------------------------------------------------- | ------: |
|     1 | Set-up: install the build, models in place, test contacts and events                                          |      15 |
|     2 | Release blockers                                                                                              |      13 |
|     3 | One check with a real Gmail notification (snooze and bring back): the emulator's stand-in is the Messages app |      10 |
|     4 | Speed: one warm pass, then the first ask after an update                                                      |     193 |
|     5 | Voice, in a quiet room with the laptop speaker                                                                |     268 |
|     6 | Camera, laptop screen and printed signs                                                                       |     147 |
|     7 | Other apps, Google results and the comparison with other assistants (about 180 of these)                      |     252 |
|     8 | Two people talking                                                                                            |      20 |
|     9 | Long runs, left on their own                                                                                  |       8 |

### Release blockers

| Source                           | Rows | Minutes | Why the phone                          |
| -------------------------------- | ---- | ------- | -------------------------------------- |
| fix-medicine-source-match (#657) | M14  | 4       | seconds to the first word              |
| fix-care-tone (#658)             | R9   | 3       | read aloud in voice chat               |
| fix-care-tone (#658)             | R13  | 4       | seconds with the saved prompts cleared |
| fix-snooze-routing (#661)        | N11  | 2       | seconds                                |

### Speed

| Source                    | Rows           | Minutes | Why the phone                                |
| ------------------------- | -------------- | ------- | -------------------------------------------- |
| fix-forget-facts (#665)   | 10             | 2       | seconds                                      |
| perf-first-ask (#656)     | F1-11 F14-18   | 75      | seconds after an update, start and long read |
| fix-settings-fill-neutral | 4              | 2       | seconds                                      |
| fix-comparison-bugs       | 7              | 2       | seconds                                      |
| fix-english-only-audit    | 7              | 3       | seconds                                      |
| fix-blind-round9          | R22            | 2       | seconds; the answers passed                  |
| perf-phone-1227           | V1-9           | 30      | seconds, after force-stops                   |
| perf-phone-1221b          | Q1 Q2 Q3 Q5 Q6 | 15      | seconds                                      |
| perf-passes-round9        | P15            | 2       | seconds                                      |
| fix-phone-1221b           | F7             | 3       | three parts within 30 s                      |
| fix-english-only-medium   | 15             | 4       | seconds                                      |
| fix-blind-app-six         | B12            | 3       | seconds                                      |
| 1 FAIL rechecks           | R34 R38        | 10      | seconds                                      |
| 1 FAIL rechecks           | R36            | 20      | speed of each part of the chip               |
| 6 Online                  | W13 W16        | 20      | seconds                                      |
| 11 Long runs              | N1 N2 N4       | 30      | seconds                                      |

### Voice

| Source                   | Rows                                                     | Minutes | Why the phone                    |
| ------------------------ | -------------------------------------------------------- | ------- | -------------------------------- |
| fix-phone-1221b          | F9 F9b F9d                                               | 12      | the assist key with a voice      |
| fix-feature-routing      | R1 R2                                                    | 8       | speaking over a voice that reads |
| feat-answer-layout       | 5 6                                                      | 6       | TalkBack and read aloud          |
| feat-answer-pictures     | 3                                                        | 2       | TalkBack                         |
| feat-read-aloud-parts    | 1-10                                                     | 20      | spoken moves while it reads      |
| auto-search              | 7                                                        | 3       | by voice, then locked            |
| feat-in-app-browser-1215 | 9                                                        | 3       | TalkBack                         |
| fix-screen-context-1215  | 3                                                        | 4       | the wake word                    |
| fix-assist-mic-1215      | 2 3 4 6 7                                                | 10      | microphone                       |
| 1 FAIL rechecks          | R22-27 R29                                               | 75      | microphone and speaker           |
| 3 Typed replies          | T10 T24                                                  | 10      | Listen must have kept speech     |
| 4 Actions and reads      | A11                                                      | 4       | spoken read-back                 |
| 5 Chat screen            | U3 U19                                                   | 10      | the voice and the mic            |
| 9 Voice                  | V1-7 V9                                                  | 75      | microphone and speaker           |
| PLAN-v2                  | r4-live-notes par-live-words par-conv-notes qol-readback | 16      | microphone                       |
| ROADMAP                  | rm-voice-keyboard                                        | 6       | microphone                       |
| LIMITS                   | lim-resume-camera-voice                                  | 4       | locked, by voice                 |

### Camera

| Source               | Rows                     | Minutes | Why the phone                   |
| -------------------- | ------------------------ | ------- | ------------------------------- |
| 1 FAIL rechecks      | R30-33                   | 75      | real camera, voice and seconds  |
| 2 Camera rates       | C1-4                     | 25      | frame rates and load            |
| 5 Chat screen        | U5                       | 4       | real camera                     |
| 7 Photos and sharing | P10                      | 8       | zoom, focus, flash              |
| 8 Live camera        | L1 L2                    | 25      | real lens, wake word            |
| PLAN-v2              | cam-ocr ls-idle-captions | 10      | real plates; charging overnight |

### Other apps

| Source                   | Rows               | Minutes | Why the phone                                           |
| ------------------------ | ------------------ | ------- | ------------------------------------------------------- |
| feat-places-hours        | 11                 | 6       | a network monitor app                                   |
| auto-search              | 11-14              | 10      | real Google results (a runner gets Google’s check page) |
| feat-in-app-browser-1215 | 2 3 5 6            | 10      | real Google results                                     |
| web-search-h2h-1215      | the 45-answer plan | 90      | other vendors’ apps                                     |
| 1 FAIL rechecks          | R16                | 40      | two people-like sessions, by hand                       |
| 1 FAIL rechecks          | R21                | 6       | a music app                                             |
| 6 Online                 | W19 W22 W23        | 90      | other vendors’ apps, wake word                          |

### People, and long runs

| Source                  | Rows | Minutes | Why the phone                |
| ----------------------- | ---- | ------- | ---------------------------- |
| fix-english-only-medium | 4-7  | 20      | two people talking (consent) |

| Source          | Rows | Minutes | Why the phone    |
| --------------- | ---- | ------- | ---------------- |
| 1 FAIL rechecks | R37  | 8       | 60 min of Listen |

### Not the Pixel

| Source                    | Rows                                                                                                                                                                                                       | Minutes | Why the phone                                                              |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | -------------------------------------------------------------------------- |
| fix-care-tone (#658)      | R11                                                                                                                                                                                                        | -       | iPhone                                                                     |
| fix-place-forecast (#663) | R19                                                                                                                                                                                                        | -       | iPhone                                                                     |
| perf-first-ask (#656)     | F13                                                                                                                                                                                                        | -       | iPhone                                                                     |
| monthly-recurrence        | 7 8                                                                                                                                                                                                        | -       | iPhone                                                                     |
| fix-blind-round9          | R15                                                                                                                                                                                                        | -       | iPhone                                                                     |
| perf-passes-round9        | P8 P20                                                                                                                                                                                                     | -       | iPhone                                                                     |
| fix-english-only-rest     | 6                                                                                                                                                                                                          | -       | some days of real use                                                      |
| fix-blind-round10         | R5                                                                                                                                                                                                         | -       | iPhone                                                                     |
| feat-caller-name          | 4 6 8 11                                                                                                                                                                                                   | -       | a second and third phone, WhatsApp                                         |
| feat-write-contacts       | 6                                                                                                                                                                                                          | -       | iPhone                                                                     |
| feat-google-signin        | 1-5                                                                                                                                                                                                        | -       | a Google account and the store build                                       |
| feat-google-signin        | 6-10                                                                                                                                                                                                       | -       | iPhone                                                                     |
| 12 Skipped rows           | app-ios-widgets app-vid-ios-live app-vid-ios-keyframe-memory app-data-transfer app-android-auto h2h-gap-home-automation h2h-gap-accessibility app-imap-mail app-knows-itself app-phone-control other-parts | -       | iPhone, second phone, car, smart home box, mailbox, Play install, hand use |
| PLAN-v2                   | p-simple                                                                                                                                                                                                   | -       | a judgement: blind rounds                                                  |
| PLAN-v2                   | models-recommended                                                                                                                                                                                         | -       | a phone with more memory                                                   |
| PLAN-v2                   | io-split-audio io-headset-button io-walk-mode qol-driving qol-read-messages fut-iphone-shortcuts                                                                                                           | -       | headset, car, SIM, iPhone                                                  |
| ROADMAP                   | rm-iphone-after-tf rm-health-more rm-automations rm-apple-reminders                                                                                                                                        | -       | iPhone, watch, Bluetooth                                                   |

## Every row, by source

"Asked by" names the flows; `rows:<group>` is this file's own.

### A. Release blockers (open pull requests)

| Source                            | Emulator | Asked by                   | No flow yet | Phone or other |
| --------------------------------- | -------- | -------------------------- | ----------- | -------------- |
| fix-no-search-after-unsafe (#654) | 14       | `rows:home`; `rows:care`   | -           | -              |
| fix-medicine-source-match (#657)  | 13       | `rows:brands`; `rows:care` | -           | M14            |
| fix-care-tone (#658)              | 10       | `rows:care`; `rows:brands` | -           | R9; R13; R11   |
| fix-snooze-routing (#661)         | 10       | `rows:snooze`              | -           | N11            |
| fix-spoken-times (#664)           | 13       | `rows:alarms`              | -           | -              |

### B. Other open branches

| Source                               | Emulator | Asked by                                    | No flow yet | Phone or other    |
| ------------------------------------ | -------- | ------------------------------------------- | ----------- | ----------------- |
| fix-forget-facts (#665)              | 10       | `rows:forget`; `rows:more`                  | 11          | 10                |
| fix-place-forecast (#663)            | 19       | `rows:forecast`; `rows:more`; `rows:advice` | -           | R19               |
| perf-first-ask (#656)                | 1        | `rows:safety`                               | -           | F1-11 F14-18; F13 |
| fix-send-later (#734)                | 5        | `rows:sendlater`                            | -           | -                 |
| fix-phone-misroute (fix/state-lines) | 1        | `video_walk`                                | -           | -                 |

### C. Fails and rows left from the 22 Dec run (group C onwards and before)

| Source                    | Emulator | Asked by                                                              | No flow yet | Phone or other     |
| ------------------------- | -------- | --------------------------------------------------------------------- | ----------- | ------------------ |
| fix-phone-1222            | 10       | `rows:drafts`; `rows:snooze`; `rows:dates`; `rows:events`             | -           | -                  |
| fix-settings-fill-neutral | 3        | `rows:dates`                                                          | -           | 4                  |
| fix-comparison-bugs       | 3        | `rows:alarms`; `rows:events`                                          | -           | 7                  |
| monthly-recurrence        | 4        | `rows:dates`                                                          | 3           | 7 8                |
| fix-english-only-audit    | 5        | `rows:more`; `rows:dates`; `rows:rest`                                | -           | 7                  |
| fix-blind-round8          | 1        | `rows:advice`                                                         | -           | -                  |
| fix-blind-round9          | 0        | -                                                                     | -           | R22; R15           |
| feat-scam-check           | 1        | `rows:drafts`                                                         | -           | -                  |
| perf-phone-1227           | 0        | -                                                                     | -           | V1-9               |
| perf-phone-1221b          | 0        | -                                                                     | -           | Q1 Q2 Q3 Q5 Q6     |
| perf-passes-round9        | 0        | -                                                                     | -           | P15; P8 P20        |
| fix-phone-1221b           | 0        | -                                                                     | -           | F7; F9 F9b F9d     |
| fix-weekday-date          | 9        | `rows:dates`                                                          | -           | -                  |
| fix-english-only-medium   | 10       | `rows:repeats`; `rows:dates`; `rows:rest`; `rows:safety`              | 12, 13      | 4-7; 15            |
| fix-english-only-rest     | 11       | `rows:repeats`; `rows:dates`                                          | 11          | 6                  |
| fix-feature-routing       | 14       | `rows:drafts`; `rows:calendar`; `rows:snooze`                         | -           | R1 R2              |
| fix-blind-round10         | 17       | `rows:advice`; `rows:more`; `rows:care`                               | -           | R5                 |
| fix-blind-app-six         | 11       | `rows:advice`; `rows:calendar`                                        | -           | B12                |
| feat-answer-layout        | 5        | `rows:advice`                                                         | 7           | 5 6                |
| feat-answer-pictures      | 7        | `rows:search`; `rows:rest`                                            | 2, 7        | 3                  |
| feat-caller-name          | 7        | `rows:calendar`; `rows:rest`                                          | 1           | 4 6 8 11           |
| feat-current-events       | 14       | `rows:events`; `rows:more`                                            | -           | -                  |
| feat-free-slots           | 8        | `rows:calendar`; `rows:rest`                                          | -           | -                  |
| feat-places-hours         | 10       | `rows:search`; `rows:rest`; `rows:more`; `rows:advice`                | -           | 11                 |
| feat-read-aloud-parts     | 1        | -                                                                     | 11          | 1-10               |
| feat-voice-draft-edits    | 11       | `rows:drafts`; `rows:safety`                                          | -           | -                  |
| auto-search               | 14       | `rows:search`; `rows:more`; `rows:safety`; `rows:events`; `rows:rest` | 10          | 7; 11-14           |
| feat-write-contacts       | 6        | `rows:people`; `rows:safety`                                          | -           | 6                  |
| feat-google-signin        | 0        | -                                                                     | -           | 1-5; 6-10          |
| feat-in-app-browser-1215  | 3        | -                                                                     | 7, 8, 10    | 2 3 5 6; 9         |
| fix-screen-context-1215   | 3        | -                                                                     | 4, 5, 6     | 3                  |
| fix-new-texts-1215        | 3        | `rows:people`; `rows:snooze`                                          | -           | -                  |
| fix-assist-mic-1215       | 0        | -                                                                     | -           | 2 3 4 6 7          |
| web-search-h2h-1215       | 0        | -                                                                     | -           | the 45-answer plan |

### D. docs/NEXT-LOCAL-SESSION.md

| Source               | Emulator | Asked by                                                                                                                                          | No flow yet                                   | Phone or other                                                                                                                                                                                             |
| -------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 FAIL rechecks      | 21       | `rows:people`; `rows:drafts`; `rows:more`; `h2h:recall h2h:files`; `rows:advice`; `cold_start`; `screen_text`; `rows:search`; `backup`            | R28, R35                                      | R16; R21; R22-27 R29; R30-33; R34 R38; R36; R37                                                                                                                                                            |
| 2 Camera rates       | 0        | -                                                                                                                                                 | -                                             | C1-4                                                                                                                                                                                                       |
| 3 Typed replies      | 25       | `rows:typed`; `rows:snooze`; `rows:drafts`; `rows:people`; `rows:advice`; `rows:more`; `rows:repeats`; `h2h:recall h2h:files`; `rows:rest`        | -                                             | T10 T24                                                                                                                                                                                                    |
| 4 Actions and reads  | 14       | `h2h:device-a`; `rows:people`; `h2h:recall h2h:files`; `rows:calendar`; `rows:advice`; `rows:safety`; `qol`; `rows:more`                          | A10, A14                                      | A11                                                                                                                                                                                                        |
| 5 Chat screen        | 18       | `rows:rest`; `rows:drafts`; `off_record_ui`; `rows:safety`                                                                                        | U2, U6, U9, U11, U12, U14, U15, U18, U20, U21 | U3 U19; U5                                                                                                                                                                                                 |
| 6 Online             | 20       | `rows:more`; `rows:rest`; `rows:search`; `rows:drafts`; `tasks tasks_limits`; `rows:safety`; `rows:events`; `h2h:surface h2h:know`; `rows:people` | -                                             | W13 W16; W19 W22 W23                                                                                                                                                                                       |
| 7 Photos and sharing | 10       | `two_photos`; `video_files`; `media_edit`; `capture_inbox`; `rows:rest`; `camera_volume`                                                          | P6, P9                                        | P10                                                                                                                                                                                                        |
| 8 Live camera        | 5        | -                                                                                                                                                 | L3, L4, L5, L6, L7                            | L1 L2                                                                                                                                                                                                      |
| 9 Voice              | 1        | `language_packs`                                                                                                                                  | -                                             | V1-7 V9                                                                                                                                                                                                    |
| 10 Packs and maps    | 5        | `knowledge_packs`; `sandbox`; `rows:rest`                                                                                                         | O4                                            | -                                                                                                                                                                                                          |
| 11 Long runs         | 1        | `rows:typed`                                                                                                                                      | -                                             | N1 N2 N4                                                                                                                                                                                                   |
| 12 Skipped rows      | 2        | `rows:rest`                                                                                                                                       | app-layouts                                   | app-ios-widgets app-vid-ios-live app-vid-ios-keyframe-memory app-data-transfer app-android-auto h2h-gap-home-automation h2h-gap-accessibility app-imap-mail app-knows-itself app-phone-control other-parts |

### E. docs/PLAN-AUDIT-1221.md, rows named nowhere above

| Source  | Emulator | Asked by                                                 | No flow yet                                                                                    | Phone or other                                                                                                                                                                                                     |
| ------- | -------- | -------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| PLAN-v2 | 15       | `h2h:surface`; `rows:rest`; `rows:safety`; `video_count` | p-zero-taps, media-player, media-photos, media-recall-sort, chat-media, st-reserve, fr-storage | p-simple; models-recommended; r4-live-notes par-live-words par-conv-notes qol-readback; cam-ocr ls-idle-captions; io-split-audio io-headset-button io-walk-mode qol-driving qol-read-messages fut-iphone-shortcuts |
| ROADMAP | 1        | `chat_files`                                             | -                                                                                              | rm-voice-keyboard; rm-iphone-after-tf rm-health-more rm-automations rm-apple-reminders                                                                                                                             |
| LIMITS  | 0        | -                                                        | -                                                                                              | lim-resume-camera-voice                                                                                                                                                                                            |
