# Phone results, 27 December

Phone: Pixel 5, Android 14 (UP1A.231105.001.B2), wireless adb. Build: artifact `sidekick-replay-apk`
of run 52121516478 (main e0f2c32), package `app.ondevice.sidekick.replay`.

## Before block 1

- Step 1 (reconnect the laptop to the cloud): skipped as instructed; this session was started through it.
- Step 2 (phone): the last port refused; scan of 30000-49999 found the open one; `adb connect` worked
  without a new pairing code.
- State: battery 100%, 21.4 °C, on AC power; stays awake while charging; unlocked; 89 GB free;
  4.4 GB of 7.6 GB RAM available. Settings app was in front.
- Installed: replay build from 22 Dec (1.1.1), also set as assistant. The store package is not installed.
  Videos and audio test files are in Download.
- Phone lock: taken (`local`).
- APK run 52121516478: still in progress at the first push.

## Rows

| Block | Row       | Result  | Time                                                                                       | Seen / log lines                                                                                                                                                                                                                                                                                                           |
| ----- | --------- | ------- | ------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0     | set-up    | done    |                                                                                            | Run 52121516478 green; `adb install -r`, data and models kept; first open read `check prompt 1/1` to `27/27` in 2 min 36 s. Lock held, media volume 0, Online off.                                                                                                                                                         |
| 1     | R34       | PARTIAL | prompt memory 84-191 ms; follow-up ttft 1.44 s; sum 19.5 s from Send                       | `saved prompt memory: 15110 chars loaded in 191 ms` (limit 5 s). The sum took the calculator route, so it has no answer ttft to set beside 1.47 s; 7.3 s of the 19.5 s was `pass=reply ... queue 7348 ms` behind start-up reads (`base read chars=1995 ms=8342`). A first try did not count: the question was never typed. |
| 1     | R38       | PASS    | chat on screen +0.33 s, history +0.88 s, model ready +1.87 s after root layout             | Started from the widget's Ask; chat opened at the latest message. The widget's Ask also starts the mic ("I didn't catch that" in a quiet room).                                                                                                                                                                            |
| 1     | N1        | FAIL    | first word 6.9 s (limit 3 s)                                                               | `pass=sorter ttft=1546`, `pass=look ttft=1458`, `pass=answer ttft=1615`. New chat, 60 s idle. The answer gave Ben Nevis as 1,450 m (it is 1,345 m).                                                                                                                                                                        |
| 1     | Q3        | PASS    | first word 6.4 s (about 6-7 s)                                                             | reply 1.5, sorter 1.5, look 1.5, answer 1.5 s                                                                                                                                                                                                                                                                              |
| 1     | Q6        | PASS    | first word 6.9 s (under 9 s)                                                               | Same run as N1. `[lookup] on the phone: 0 matching note(s), 0 fact(s)`; answer `prefill=106tok` (under 350).                                                                                                                                                                                                               |
| 1     | Q1        | FAIL    | first word 8.1 s, then 9.6 s on a rerun (limit 8 s)                                        | Rerun: `pass=answer kept=miss prepare=3661ms` (limit 1 s); first run `prepare=2ms`. With the card up, `base read chars=1995 turns=0 ms=7775 savedMemory=saved` held `pass=told` (`queue 7809 ms`).                                                                                                                         |
| 1     | Q2        | FAIL    | question's sorter started about 3.8 s after Send (limit 1.5 s); first word 6.8 s; answered | `pass=told`, `pass=card`, `pass=reply` ran first                                                                                                                                                                                                                                                                           |
| 1     | P15       | PARTIAL | sum 9.3 s (target about 5 s); timer card 9.0 s; advice first word 7.2 s                    | No `saved=read` line. No `pass=asked` line in this run, so its prepare time could not be read. Timer card waited at "Allow"; not tapped, no timer set. App memory afterwards: TOTAL PSS 3,186,183 KB (not read before the check prompts, so P14's before/after pair is missing).                                           |
| 1     | R22 (wax) | PASS    | first word 7.2 s, 5.8 s, 5.9 s                                                             | No `[latency]` line and no `pass=need` line in any of the three; passes were reply, sorter, answer.                                                                                                                                                                                                                        |

Times are from a log marker at Send. In R34, N1, Q3, Q6 and the first Q1 run it was written just before
the guarded tap, so those times may be up to about 0.5 s long; later rows write it just after the tap.
Seen in passing: `base read ... turns=0 ... savedMemory=saved` lines of 4 to 8 s come again after each
force-stop (chars 1120, 1174, 1995, 1043), and a question typed early waits behind them.
| 1 | N2 | PASS | first word 5.8 s (limit 7 s) | `[chat] compacting (size): 0 turns, ~2612 tokens` before it; no `chat is full` line; a photo and a PDF earlier in the chat, two long answers just before. While the PDF stayed attached ("Stop asking about this" shown), 16 general questions were all answered from the document ("It does not say." where it had nothing); those turns did not count. |
| 2 | auto-search 11, 12, 14 | not run | | Google answered all three searches with its "unusual traffic" page from this home network, so no result could be opened. The check box was not ticked (it is a bot check). |
| 2 | auto-search 13 | PARTIAL | | The window showed the check and the strip "This page asks for a check. Go back and open another result."; nothing was read from it. Reading a result opened afterwards: not reached. The strip's advice has nothing to go back to when the check is the search page itself. |
| 2 | feat-in-app-browser 2, 3, 6 | not run | | Same reason: no result page reachable. |
| 2 | feat-in-app-browser 5 | PARTIAL | | As auto-search 13. |
| 2 | (seen) auto-search 1 | PASS | window 2.7 s after the answer | `[web] search window opened by itself` on all three searches (the Tate Modern, a train fare, the British Museum). The first answer took 10.9 s, ttft 7.7 s. |
| 2 | MEM1 | PASS | TOTAL PSS KB before / window / after: 3,251,558 / 3,208,766 / 3,201,926; 3,200,427 / 3,204,614 / 3,188,819; 3,186,355 / 3,257,891 / 3,241,784 | Same process id throughout; third "after" 40 MB above the first. The app's own process only (the web view's renderer is a separate process and is not in the figure). The window held Google's check page, not a results page. |
| 2 | V3FILE | not there | | No `sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8` folder among the models (v2, canary and the wake-word model only). Nothing hashed, deleted or downloaded. |
| 3 | all rows (assist key, F9, keyboard) | waiting: needs sound | | |
| 4 | R24, R25, R26, R27, screen-context 3, T24, par-live-words, par-conv-notes | waiting: needs sound | | Stopped on request (no sound) during R24. No verdict; seen before stopping: the wake word was heard with one laptop voice (Hazel) and dictation took the David voice word for word; after `wake word heard` the question never appeared and no `[ask]` line followed (several tries, one after a force-stop). One try where the wake word was missed logged `line not transcribed: Instructions only, and not a question`, which is expected. To be looked at again with sound. |
| 5 | V1-V4, U3, U19, auto-search 7, V9, V5, V6, R29, answer-layout 6, R2 | waiting: needs sound | | |
| 7 | R21 | waiting: needs sound | | |

Since about 16:25: laptop speaker muted (level left at 30%), phone on Do Not Disturb total silence and
media volume 0, Listen and spoken answers off. From about 16:22 the phone is also on USB power
(Wi-Fi adb still used); it was on a wall charger before.
