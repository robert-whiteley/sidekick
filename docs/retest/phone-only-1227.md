# Phone-only rows for today, on current main

Only what an emulator cannot show, and only rows no open pull request changes. In this order; stop after
any block. Minutes are estimates from 22 Dec, not measurements.

| Block                                 |   Rows |                             Minutes |
| ------------------------------------- | -----: | ----------------------------------: |
| 0 Set-up                              |      - |                                  15 |
| 1 Speed, silent                       |     10 |                                  45 |
| 2 Memory and the real Google page     |     10 |                                  25 |
| 3 Microphone, assist key              |      9 |                                  25 |
| 4 Listen and wake word                |      9 |                                  60 |
| 5 Voice chat, interpreter, read aloud |     13 |                                  85 |
| 6 Camera                              |     14 |                                 135 |
| 7 Music app                           |      1 |                                   6 |
| 8 Left running                        |      2 | 5 of work, 90 of waiting, one night |
| **Total**                             | **68** |        **about 6 h 40 min of work** |

If time is short: blocks 0, 1, 2, then 4 (R24 to R26), 5 (V1 to V4) and 6 (C1 to C3, L1, L2, R30). About 3 and a half hours.

**Where the steps are** (all on main):

- NLS = `docs/NEXT-LOCAL-SESSION.md`; the row's bold id.
- `<name>` row N = `docs/retest/<name>.md`.
- AUDIT = `docs/PLAN-AUDIT-1221.md`; the named line. It has no steps, only the feature: the step is given here.

## 0. Set-up

NLS "Setup", with these differences:

- Build: artifact `sidekick-replay-apk` of run **52121516478** (main e0f2c32; started 27 Dec, check it is green).
  Its package is `app.ondevice.sidekick.replay`, beside the store app and with its own data. There is no such
  build in the emulator runs, whatever NLS says; theirs do not install on a Pixel.
- Videos: artifact `sk-videos` of run 51681666964.
- Take the phone lock first, release it last. Test contacts only; never press Send or Call on a card.
- It is a debug build. Compare its times only with earlier replay builds, not with the store app.
- If setup has to download the models, note only whether it finishes. Its time-left text is #698.

## 1. Speed, silent

Write the seconds and the log lines, also when a row passes. Let the phone cool between rows.

| Order | Row                                   | Where                |
| ----: | ------------------------------------- | -------------------- |
|     1 | R34, R38                              | NLS 1f               |
|     2 | N1                                    | NLS 11               |
|     3 | Q3, Q6, Q1, Q2                        | `perf-phone-1221b`   |
|     4 | P15 (needs P14, just above it, first) | `perf-passes-round9` |
|     5 | R22 (the wax question; not NLS R22)   | `fix-blind-round9`   |
|     6 | N2                                    | NLS 11               |

N3 (no arguments pass for "Repeat that") is in the log, not a time: the emulator can show it.

## 2. Memory and the real Google page

Google answers a runner with its check page, so these need the phone. Online on.

| Order | Row                                                                                                                                                                                                                                                              | Where                      |
| ----: | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- |
|     1 | 11, 12, 14; 13 only if Google shows such a page                                                                                                                                                                                                                  | `auto-search`              |
|     2 | 2, 3, 6; 5 only if Google shows such a page                                                                                                                                                                                                                      | `feat-in-app-browser-1215` |
|     3 | MEM1: before a search, with its window open, and after the answer, write the app's total memory (`dumpsys meminfo` for the replay package). Do it for three searches in a row. Pass: the app is never killed, and the third "after" is not far above the first   | here (new)                 |
|     4 | V3FILE: if the "other languages" speech model from before 24 Dec is on the phone, write the SHA-256 of its encoder, decoder and joiner, to compare with `src/engine/models.ts`. Look only; delete and re-download nothing. Not there or not readable: write that | here (new)                 |

## 3. Microphone, assist key

| Order | Row                                                                                                                                                                   | Where                 |
| ----: | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- |
|     1 | 2, 3, 4, 6                                                                                                                                                            | `fix-assist-mic-1215` |
|     2 | F9b, F9d, then F9 (4 min of quiet first)                                                                                                                              | `fix-phone-1221b`     |
|     3 | 7                                                                                                                                                                     | `fix-assist-mic-1215` |
|     4 | rm-voice-keyboard: in another app, pick Sidekick's keyboard and speak two sentences. Pass: words show while speaking, the final text has punctuation, nothing is sent | AUDIT                 |

## 4. Listen and wake word

Laptop speaker, quiet room, Listen on.

| Order | Row                                                                                                                                                   | Where                     |
| ----: | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- |
|     1 | R24, R25, R26, R27                                                                                                                                    | NLS 1d                    |
|     2 | 3                                                                                                                                                     | `fix-screen-context-1215` |
|     3 | T24                                                                                                                                                   | NLS 3                     |
|     4 | par-live-words: speak two sentences. Pass: words show while talking                                                                                   | AUDIT                     |
|     5 | par-conv-notes and r4-live-notes: a 3-minute conversation of two laptop voices, then Listen off. Pass: one note, only what was said, one notification | AUDIT                     |

## 5. Voice chat, interpreter, read aloud

| Order | Row                    | Where                 |
| ----: | ---------------------- | --------------------- |
|     1 | V1, V2, V3, V4         | NLS 9                 |
|     2 | U3, U19                | NLS 5                 |
|     3 | 7                      | `auto-search`         |
|     4 | V9 (T9 spoken), V5, V6 | NLS 9                 |
|     5 | R29                    | NLS 1d                |
|     6 | 6                      | `feat-answer-layout`  |
|     7 | R2                     | `fix-feature-routing` |

## 6. Camera

| Order | Row                                                                                                                                             | Where  |
| ----: | ----------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
|     1 | C1, C2, C3, C4                                                                                                                                  | NLS 2  |
|     2 | L1, L2                                                                                                                                          | NLS 8  |
|     3 | R32; R30, first question only ("what does this sign say?", three times)                                                                         | NLS 1e |
|     4 | lim-resume-camera-voice: Live on, lock, pause the camera, say "Hey Sidekick, resume the camera" five times. Pass: 5 of 5, and frames come again | AUDIT  |
|     5 | U5                                                                                                                                              | NLS 5  |
|     6 | P10                                                                                                                                             | NLS 7  |
|     7 | V7                                                                                                                                              | NLS 9  |
|     8 | cam-ocr: a real number plate and a small printed text, at 1 m and 3 m. Pass: read right, or it says it cannot read it                           | AUDIT  |
|     9 | R33, without its 30-minute locked part                                                                                                          | NLS 1e |

## 7. Music app

R21, NLS 1c. Needs a music app playing and notification access.

## 8. Left running

1. R37 (NLS 1f): Listen on for 60 minutes. Together with it, R33's locked part: 30 minutes with the video playing.
2. ls-idle-captions (AUDIT): on the charger overnight with kept pictures. Pass: captions are made, and the battery is full in the morning.

## Not today: waits for an open pull request

| Waits for                             | Rows                                                                                                     |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| #657 medicine                         | `fix-medicine-source-match` M14                                                                          |
| #672 risk                             | `fix-care-tone` R9, R13; `perf-first-ask` F15 to F18, F19 to F24                                         |
| #703 asked while preparing            | `perf-first-ask` F1 to F7, F14                                                                           |
| #670 what is going on                 | `feat-read-aloud-parts` 3 to 8 and 10; `fix-feature-routing` R1; NLS A11; AUDIT qol-readback             |
| #689 camera memory                    | NLS R31; R30's second question                                                                           |
| #688 lookup wait                      | NLS W13, W16; `fix-comparison-bugs` 7                                                                    |
| #693, #697 messages and recipients    | NLS R22, R23; `fix-phone-1221b` F7                                                                       |
| #694 days                             | `perf-phone-1221b` Q5; `fix-blind-app-six` B12; `fix-english-only-audit` 7; `fix-english-only-medium` 15 |
| #698 download time                    | the download rows in its own retest page                                                                 |
| #685, #687 export and Drive           | the backup and Drive rows, and the look at the app's five folders                                        |
| fix/snooze-ends (no pull request yet) | the check with a real Gmail notification; `fix-snooze-routing` N11                                       |
| fix/forget-all (no pull request yet)  | `fix-forget-facts` 10; `fix-settings-fill-neutral` 4                                                     |
| a build with another sorter prompt    | NLS N4                                                                                                   |

#612 (faster one-letter checks) would change most times in block 1. If it goes in, repeat Q3, Q6 and N1 only.

## Off the phone list under the approved rule

- An emulator can show them, and flows for them come after #669: NLS N3, R16; `feat-read-aloud-parts` 9; the screen reader rows (`feat-answer-layout` 5, `feat-answer-pictures` 3,
  `feat-in-app-browser-1215` 9); `feat-places-hours` 11.
- NLS T10 needs something heard the day before. An emulator has nothing to hear with, but the kept text can be put in: not built yet.
- Dropped: the comparison with other assistants (NLS W22, W23, `web-search-h2h-1215`).
- Calls: made-up calls on the emulator, in the `calls` group. Not covered there: `feat-caller-name` 4, 6 and 11, and parts of `fix-caller-name`.
- Not covered by any run: `perf-first-ask` F8 to F11, W19, `feat-read-aloud-parts` 1 and 2. The reasons are in `docs/PHONE-ROWS.md`.
- NLS R36 only confirms which processor each model runs on (20 minutes). I would skip it.
- Known limit, not tested: consent with two people, `fix-english-only-medium` 4 to 7.
