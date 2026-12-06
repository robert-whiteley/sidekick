# Video baseline on the Pixel 5: 1.0.5 (vc23), 5–6 Dec 2026

Phone: Pixel 5, Android 14 (UP1A.231105.001.B2). App: Play build 1.0.5 (vc23, play-apk run 47452041189).
Rig: docs/retest/feat-vid-rig.md. The phone camera pointed at the laptop screen playing the SK fixture videos.
The fixtures were made with `make-all.sh`; `verify.py` passed all 6.

## Live-camera baseline (SK-WALK-01 / SK-KEYS-01 on the laptop screen)

| What                                                                             | Result                                                                                     |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Recall questions (R-style: "when did I pass the …", "where did I leave my keys") | Routed to `look` 7/7 → 0 correct                                                           |
| "Search my memory …"                                                             | Used `memory_search`, wrong answer; then the UI hung on "Reading the text in the picture…" |
| Live look, trees                                                                 | 0/3                                                                                        |
| Live look, signs                                                                 | 1/2, partly right                                                                          |
| Decide time                                                                      | 6.8–20.5 s                                                                                 |
| Wall time per question                                                           | 50–66 s                                                                                    |
| CPU with the video playing                                                       | 323 s/min (all threads)                                                                    |

## 30-min CPU/thermal run: "still scene", CPU only

The Chrome tab playing the video closed early in this run. The camera saw the laptop wallpaper, not the video.
The run counts only as a CPU measurement on a still scene, not as a video test.
Live camera memory was off (Play build).

| T+ min | CPU s/min (all threads) | Battery                 | Thermal status |
| ------ | ----------------------- | ----------------------- | -------------- |
| 0      | 289                     | 100%, 34.6 °C, charging | 1              |
| 5      | 102                     | 35.1 °C                 | 1              |
| 10     | 103                     | 34.7 °C                 | 2              |
| 15     | 43                      | 34.4 °C                 | 1              |
| 20     | 183                     | 34.0 °C                 | 1              |
| 25     | 289                     | 33.7 °C                 | 1              |

Mean is about 168 s/min. The top threads were three `sidekick-embed-` threads (about 58 s/min each at the peaks) and `ncFunctionQueue` (62 s/min).

"What am I looking at?" every 10 min:

| Time  | Decide | Answer (ask) | TTFT   | Wall |
| ----- | ------ | ------------ | ------ | ---- |
| 14:03 | 12.6 s | 16.7 s       | 12.1 s | 43 s |
| 14:13 | 9.9 s  | 14.1 s       | 9.9 s  | 36 s |
| 14:23 | 4.6 s  | 13.6 s       | 9.5 s  | 31 s |

All three answers described a garden with a stone path and a bare tree. That is the wallpaper, so the answers were consistent but don't test the video.

New rule from this run: before and during every video test, take a laptop screenshot and a phone camera screenshot. Check that both show the intended video, every 5 min in long runs, and discard any run where they don't match. Play locally full screen, not in a browser tab.

## Open failures (from PR 232, still open on vc23)

- "Cancel" on a delete card gives do=yes. `CARD_SYSTEM` in `src/engine/decide-logic.ts` has no worked example where Cancel means B.
- A lone "Stop." scores 0.01–0.14.
- "Yes" after the reply window isn't heard.
- `[bg]` overshoot: max 104 s of a 90 s budget.

## Phone setup state (test Pixel)

- Google: one test Gmail account, made for this phone. The coordinator holds the address and password; neither is written here.
- Signed in: Google apps, Keep, Spotify Free (signed up through Google, marketing emails off).
- Test data: 5 fake contacts (07700 900101–105, @example.com), 6 calendar events on 5–15 Dec at 19:00, 12 photos in DCIM, 7 files in Download.
- Settings changed: `stay_on_while_plugged_in=15`. Bedtime-mode DND is still on; it has to be turned off by hand.
- No screen lock PIN.

## Replay build status

- Replay debug APK (run 47656986335) downloaded. Not installed: it is debug-signed with the same app id as the Play build, so the Play app would have to be uninstalled first.
- A replay build with its own app id, which installs alongside the Play app, is being built. Nothing has run on it yet.
- Not done yet: replay checks with SK-WALK-01/SK-KEYS-01, a 30-min CPU/thermal run with live memory on, and re-running the baseline questions on the replay build.
