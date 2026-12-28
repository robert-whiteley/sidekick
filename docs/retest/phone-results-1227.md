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

Block 6, silent: questions typed; signs from the replay camera (`SK-WALK-01`, `SK-SIGNS-01` at speed 0.1
unless said), phone on USB power, thermal status 0.

| Block | Row                         | Result                  | Time                                                     | Seen / log lines                                                                                                                                                                                                                                                                                                           |
| ----- | --------------------------- | ----------------------- | -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 6     | C1                          | PARTIAL                 | desk, 3 min, real camera on a still wall                 | A `[camera-meter]` line each minute: camera 0.94-0.97 fps, kept 0.12-0.16, encoder 0.11-0.16 fps busy 2.6-6.4% avg 230-488 ms, video 9.9-10.2 of 10 fps, 1266-1303 kbit/s, cpu 90%, 96%, 369%. `unchanged not encoded 0.00 fps` in every line (desk pass needs above 0). Walking part not run (nobody to carry the phone). |
| 6     | C2 (typed)                  | PARTIAL                 | total 68.8 s                                             | Answer right (plain wall, vertical moulding). Routed `do:look` (search of footage), not a live look: `[stages] sorter 4103 · args 34107 · answer 29089 (first word 20929)`; `look args ... show=clip (asked again: clock copied)`. No `frames at ... sameScene` line for a typed question.                                 |
| 6     | C3                          | not run                 |                                                          | Needs a cup moved by hand.                                                                                                                                                                                                                                                                                                 |
| 6     | R32 (typed)                 | PASS                    |                                                          | `do:look`, `ask context frames=3`, answer "PERMIT HOLDERS ONLY · 8AM - 6PM MON - SAT".                                                                                                                                                                                                                                     |
| 6     | L1 (typed)                  | PARTIAL                 | 0.1x: 32.5, 39.4 s; 1x: 32.0, 34.9 s                     | Read right four times; `[ocr] frame 768x432, 2 lines, 41 chars` (other frames in the same ask often `0 chars`). Not done: deleting the OCR files, a portrait sign.                                                                                                                                                         |
| 6     | R30, first question (typed) | PARTIAL                 | 29.5, 35.0, 30.0 s (limit about 28 s from the wake word) | Read right 3 of 3, one argument pass each; `[stages] args` 11240, 14572, 10080 ms (limit about 10 s).                                                                                                                                                                                                                      |
| 6     | L2 (typed)                  | PASS for the three asks | 29.5-38.0 s                                              | "what does this sign say?" (as R30), "What is this?" and "Read that sign to me": `do:look`, sign read or described rightly. The overheard sentence: waiting: needs sound.                                                                                                                                                  |
| 6     | cam-ocr                     | PARTIAL                 | 39.6, 29.1 s                                             | Replay only: van plate "KX21 ABC" and the small notice both read exactly. Real plate and print at 1 m and 3 m not done.                                                                                                                                                                                                    |
| 6     | lim-resume-camera-voice, V7 | waiting: needs sound    |                                                          | V7 also needs a printed card held to the lens.                                                                                                                                                                                                                                                                             |
| 6     | R33 (unlocked part)         | not run                 |                                                          | Needs the phone pointed at the laptop screen by hand; its sound would also be needed.                                                                                                                                                                                                                                      |
| 6     | C4                          | PASS                    | 8.5 min in the background                                | Live off, app on the home screen: no `[camera-meter]` line.                                                                                                                                                                                                                                                                |
| 8     | ls-idle-captions            | FAIL (short window)     | about 30 min in the background on power                  | No `[frames] captioned` line. Real state, nothing forced. Twice `[frames] caption failed: BackgroundDeferred: background pass deferred`, straight after a facts or checks pass in the same tick (once with 12 of 90 s used). Ticks in the background were few. Not an overnight run.                                       |
| 8     | R37                         | waiting: needs sound    |                                                          | Not started: it needs Listen on, which was asked to be off.                                                                                                                                                                                                                                                                |
| 8     | R33 locked part             | waiting: needs sound    |                                                          | Its video plays with sound, on the laptop screen.                                                                                                                                                                                                                                                                          |
| 6     | U5 (typed)                  | PASS                    | first answer 11.9 s to done                              | Full-screen camera; no Share or Save on the own photo; "What colour is it?" answered from it (`look_now`). Seen: with one photo taken, "What is this?" was answered "The four pictures appear to be different angles or crops of the same interior space".                                                                 |
| 6     | P10                         | PARTIAL                 |                                                          | Flash steps off / when dark / on; tap to focus shows the square and sun slider; a video stopped by itself (0:09) and waited in the box. Not done: pinch and double tap (adb cannot make them here).                                                                                                                        |

## R24 as far as it got: the app's log after "wake word heard" (main e0f2c32, 27 December)

**Set-up.** Listen on, "Instructions only" on, spoken answers off. An owner voice is enrolled (the app
logged `owner clip sims (of 3)` with one marked match, and once read a line as the owner's). Phrases
came from the laptop's Windows text-to-speech at full voice volume, laptop speaker 70%: "Microsoft
Hazel" (woke the app; not the owner to it) and "Microsoft David" (dictation took it word for word; woke
it once at rate -2). "Microsoft Zira" did not wake it.

**What was logged.** Tags `ReactNativeJS`, `SidekickLlm`, `SidekickMic`, `SidekickCapture`,
`SidekickPerf` and (from try 2) `SidekickSpeech`, wake word to 20 s after. `MARK-say` and `MARK-said`
are the test's own marks round the spoken phrase. All times 16:xx on the phone.

Try 1, Hazel, "Hey Sidekick, what's the capital of Peru?" (from the session's output; its file was reused)

```
12:25.045 MARK-say
12:27.543 SidekickMic: wake word heard (talking=false)
12:27.544 SidekickCapture: [wake] mark at 1798387947543, frames=0
12:27.545 SidekickCapture: [wake] mark at 1798387947545, frames=0
12:27.545 SidekickMic: reply window seen by the mic loop (talking=false, call input=false, speech check=true)
12:29.777 MARK-said
12:35.544 SidekickMic: reply window closed for the mic loop (talking=false, call input=false, speech check=true)
```

Try 2, Hazel, same sentence

```
14:15.640 MARK-say
14:17.945 SidekickMic: wake word heard (talking=false)
14:17.945 SidekickCapture: [wake] mark at 1798388057945, frames=0
14:17.947 SidekickMic: reply window seen by the mic loop (talking=false, call input=false, speech check=true)
14:17.947 SidekickCapture: [wake] mark at 1798388057946, frames=0
14:20.367 MARK-said
14:25.953 SidekickMic: reply window closed for the mic loop (talking=false, call input=false, speech check=true)
```

Try 3, Hazel, "Hey Sidekick." then, 2 s later, "What is the capital of Peru?"

```
15:42.483 MARK-say
15:44.983 SidekickMic: wake word heard (talking=false)
15:44.983 SidekickCapture: [wake] mark at 1798388144983, frames=0
15:44.985 SidekickMic: reply window seen by the mic loop (talking=false, call input=false, speech check=true)
15:44.985 SidekickCapture: [wake] mark at 1798388144984, frames=0
15:45.550 MARK-said
15:48.021 MARK-say          (the question; spoken inside the window)
15:52.114 MARK-said
15:52.984 SidekickMic: reply window closed for the mic loop (talking=false, call input=false, speech check=true)
15:57.311 ReactNativeJNI: Error ... websocket ... Failed to connect to localhost/127.0.0.1:8081   (debug build looking for a dev server)
```

Try 4, Hazel, the one-sentence form, after a force-stop and reopen

```
17:22.780 SidekickMic: wake word heard (talking=false)
17:22.780 SidekickCapture: [wake] mark at 1798388242780, frames=0
17:22.782 SidekickCapture: [wake] mark at 1798388242781, frames=0
17:22.782 SidekickMic: reply window seen by the mic loop (talking=false, call input=false, speech check=true)
17:25.101 MARK-said
17:30.789 SidekickMic: reply window closed for the mic loop (talking=false, call input=false, speech check=true)
```

Other tries without a wake, for comparison: David, the whole sentence, at 19:42 and 20:33: no
`SidekickMic` line at all. Hazel at 23:33, wake word missed:
`line not transcribed: Instructions only, and not a question`. One further try was cut off by the
request for silence and its log was not saved.

**Why the question never appeared: the logs do not say.** What they rule out:

- No segment reached the line handling in tries 1 to 4: every drop path there writes a line
  (`line dropped: ...`, `line not transcribed: ...`, `wake word alone`, `only the wake word`,
  `wake handover`, `turn verdict`), and none was written. So the owner check did not drop it.
- `reply window: speech began` was never written. In `Turns.kt` (`SpeechBurst.feed`,
  `if (!active && speechProbability < TurnEnd.SPEECH) return null`, `SPEECH = 0.5f`) that needs one
  chunk scoring 0.5 or more from the speech check while the window is open (`MicLoop.kt:683-689`). So
  neither that check nor the main VAD took anything after the wake word as speech, although in the
  missed-wake try the same voice and sentence did make a line.

## Spoken rows with sound

**Not run (27 December, about 17:50).** The coordinating session relayed that the owner had allowed
sound for R24 and V1-V4. The laptop session's auto mode blocked the command that unmutes the laptop
speaker and restores the speech helper, so nothing was played. It needs the owner to allow it directly
on the laptop (in that session, or a permission rule). The laptop stays muted, the phone on Do Not
Disturb, Listen and voice chat off.

| Row                   | Result                                    |
| --------------------- | ----------------------------------------- |
| R24                   | waiting: needs sound (blocked, see above) |
| V1-V4                 | waiting: needs sound (blocked, see above) |
| All other spoken rows | skipped: sound, not essential             |

Checked for when it runs: the installed build is #685's (ab16272); its mic and voice code is identical to
main e0f2c32. Microphone permission is allowed.

**Update:** R24 and V1-V4: moved to the emulator. They are not to be tried again on this phone, and
sound stays off.

## #685 (build ab16272, run 52142843251), 27 December, so far

Installed over the main build with data kept; first open logged `[db] opened ... schema made`.

| Step                  | Result                             | Seen                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| --------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 data                | PARTIAL                            | Typed: a fact, two to-dos, a shopping list, a daily reminder, a photo question. No named place ("Call this place Test Depot" proposed a phone call, "Save this location as…" and "This place is called…" a note, "This is home" was answered about the last picture). No scheduled message (the card only offers Send). Seen: "Add water the test fern to my to-do list" proposed two items, "water" and "the test fern".                   |
| 2 export, contents    | PASS for memory.zip                | Zip opens (`testzip` clean): `memory.json` and 2028 photos. Every frame thumb and moment photo it names is in the zip. Each typed test item is found in it. `namedPlaces`, `routines`, `waitingToSend` empty (none made); `locationTrack` 718, `settings` 87; no voiceprint, passphrase or key fields. `videoSegments` and `videos` are empty lists although 274 video files are copied beside the zip. `audio_path` is set on 140 moments. |
| 2 export, the folders | FAIL: too slow, stopped unfinished | Started 17:55. Stopped at 19:39 (after 1 h 44 min) by closing the app, on the coordinating session's instruction. Never showed progress or "done" (the screen kept "Choose a folder for the export…"). No app log line about the export.                                                                                                                                                                                                    |

Folder counts at the stop: video 274 of 274 (78 MB), stills 686 of 686 (190 MB), frames 2171 of 2171
(26 MB), thumbs 996 of 2171 (8 MB), audio 0 of 140, edits 0 of 5; zip 172 MB; 474 MB in all.

Files copied by time (all folders): 18:04 552, 18:10 1147, 18:16 1703, 18:22 1864, 18:28 1964, 18:34
2046, 18:40 2112, 18:46 2256, 18:53 2454, 18:59 2561, 19:05 2643, 19:11 2713, 19:17 2847, 19:23 3370,
19:29 3912, 19:35 4060, 19:39 4124. About 95 a minute at first, 8 to 30 a minute while a folder held
many files.

The partial folder is left on the phone (`Download/export1227mm`). Backup, "Delete everything" and restore
wait for a newer build.

## Spoken rows with sound

27 December, 19:44 onwards. The owner approved sound in the laptop session. Build: run 52153733910
(fix/wake-question-lost, f83bc6e), installed over #685's build with data kept. Listen on, "Instructions
only" on, spoken answers off, Do Not Disturb off, media volume 0. An owner voice is enrolled and matches
the "Microsoft David" voice. Laptop text-to-speech at full voice volume; laptop speaker 30% (tries 1-4),
60% (tries 5-10). "breath": "Hey Sidekick, what's the capital of Peru?"; "pause": the same with 1 s after
"Hey Sidekick.".

### R24: PASS with the owner's voice

| Try | Voice, form, level                | Wake                                | Question asked                                                                       | Answer                                               | Times                                |
| --- | --------------------------------- | ----------------------------------- | ------------------------------------------------------------------------------------ | ---------------------------------------------------- | ------------------------------------ |
| 1   | Hazel, breath, 30%                | yes                                 | no: not taken as speech                                                              | -                                                    |                                      |
| 2   | Hazel, pause, 30%                 | yes                                 | no: not taken as speech (32 ms)                                                      | -                                                    |                                      |
| 3   | David, breath, 30%                | read from the line (spotter missed) | yes                                                                                  | Lima                                                 | question ready 1947 ms, ttft 1550 ms |
| 4   | David, pause, 30%                 | read from the line (spotter missed) | **no**: `reply window: 96 ms of speech ended, too short to be a word (under 150 ms)` | -                                                    |                                      |
| 5   | Hazel, breath, 60%                | yes                                 | no: not the owner's voice (window 0.14), `Instructions only`                         | -                                                    |                                      |
| 6   | Hazel, pause, 60%                 | yes                                 | no: not the owner's voice (window 0.22)                                              | -                                                    |                                      |
| 7   | David, breath, 60%                | yes                                 | yes                                                                                  | answered                                             | question ready 1196 ms, ttft 1526 ms |
| 8   | David, pause, 60%                 | yes                                 | yes                                                                                  | answered                                             | question ready 1238 ms, ttft 2768 ms |
| 9   | David, breath + "And Chile?", 60% | yes                                 | both                                                                                 | "Lima is the capital of Peru.", then "It is chilly." | ready 919 / 1416 ms                  |
| 10  | the same                          | yes                                 | both                                                                                 | the same                                             | ready 907 / 1360 ms                  |

Tries 9 and 10: `reply window after an answer: opened (Listen on)`; the follow-up needed no wake word.
"And Chile?" was written down as "and chilly." both times (it may be how the voice says it).
Tries 5 and 6 are what the app should do once an owner voice is known. Spoken tries 3 and 4 before this
with David's rate -2 did not play (a fault in the test script) and are not counted.

`after the wake word:` line of every try (none is written when the wake word is read from the line):

```
try 1: 8032 ms of audio in 8058 ms, 0 ms of it zeros, all listened to; loudest -45 dBFS (wake word -47); speech check's highest 0.40; detector in speech 0 ms; 0 line(s)
try 2: 8032 ms of audio in 8060 ms, 0 ms of it zeros, all listened to; loudest -49 dBFS (wake word -48); speech check's highest 0.52; detector in speech 0 ms; 0 line(s)
try 3: no line
try 4: no line
try 5: 8000 ms of audio in 8048 ms, 0 ms of it zeros, all listened to; loudest -37 dBFS (wake word -37); speech check's highest 0.99; detector in speech 2176 ms; 1 line(s)
try 6: 12-27 19:48:57.738 I/SidekickMic( 3673): wake handover: the line began 1698 ms after the wake word was heard; its audio starts 1500 ms before its speech
try 7: 3200 ms of audio in 3678 ms, 0 ms of it zeros, all listened to; loudest -37 dBFS (wake word -33); speech check's highest 0.97; detector in speech 2464 ms; 1 line(s)
try 8: 12-27 19:50:06.472 I/SidekickMic( 3673): wake handover: the line began 1698 ms after the wake word was heard; its audio starts 1500 ms before its speech
try 9: 3200 ms of audio in 3241 ms, 0 ms of it zeros, all listened to; loudest -45 dBFS (wake word -41); speech check's highest 0.89; detector in speech 2112 ms; 1 line(s)
try 10: 3232 ms of audio in 3278 ms, 0 ms of it zeros, all listened to; loudest -45 dBFS (wake word -41); speech check's highest 0.88; detector in speech 2176 ms; 1 line(s)
```

Earlier today's R24 tries (e0f2c32) lost the question at a higher laptop level (70%) than these first four.
The new line shows why tries 1 and 2 failed here (quiet sound scored under the threshold); it does not show
why the earlier ones did.

### V1-V4: voice chat (f83bc6e, 19:53-20:10)

This replaces the "moved to the emulator" note above: V1-V4 were run on this phone after the later order.
Every other spoken row, including those still marked "waiting: needs sound" in the tables above, is
**skipped: sound, not essential**. Voice: "Microsoft David", rate -2; laptop speaker 60%.

| Row                    | Result         | Seen                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ---------------------- | -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| V1 first word          | FAIL           | `line heard to first word`, ten first questions: 7.0, 12.0, 6.7, 9.6, 6.7, 7.1, 8.5, 10.0, 30.1 s (one question was not heard, below). Target about 3 s.                                                                                                                                                                                                                                                                                                                           |
| V2 ten heard questions | PASS as worded | More than ten lines were answered and none got "Didn't catch that".                                                                                                                                                                                                                                                                                                                                                                                                                |
| V3 the screen          | PASS           | One status line ("Voice chat: listening" with Mute), no timer line, no Stop text button, no toast. The round button stopped it.                                                                                                                                                                                                                                                                                                                                                    |
| V4 talk over           | PARTIAL        | Talked over twice: the voice stopped within 60 ms of `barge-in (owner's voice)` and the new line was answered next. A line said while it was thinking was queued and answered. `platform echo canceller on`; no line from its own voice was seen. But "what were you saying?" (heard as "Were you saying?", "What you saying?") repeated the newest answer, and no cut mark was seen on the talked-over one (the rain answer had finished generating; it was only being read out). |

Also seen during V1-V4:

- "What do bees make?" was not taken as speech, twice: the second time `64 ms of speech ended, too short to be
a word`. The first time the mic logged nothing while background `claim` passes ran (cause not shown).
- "How many minutes are in an hour?" was heard as "Minutes are in an hour.", made a draft reminder card
  (`do:reminder`), took 30 s, and answered "Minutes are in an hour. Nothing was set, sent or changed."
- "Which month comes after May?" was answered "Today is Sunday 27 December 2026."
- "What is the capital of Japan?" was also cut a second time as "The capital of Japan." and answered twice.
- With two more lines queued, the first two answers started being read and stopped within 60 ms; only the
  last was read out. No barge-in was logged for them.
- "Tell me about the history of Rome." asked to go online (Online lookup is off).
- The voice chat ended by itself after silence ("Voice chat ended: I heard nothing.").
- Test method: with voice chat on screen `uiautomator dump` sometimes left an older view; screenshots were
  used from then on.
- One BACK key was sent with `adb shell input`, not through `scripts/phone-input.sh` (a slip in the test; it
  closed the Context sheet and left the app at the home screen).

After V4: laptop speaker muted at 30%, voice chat off, Listen (Hearing) off, spoken answers off, Do Not
Disturb total silence, media volume 0.

## Speed rows, perf-phone-1227.md (f83bc6e, silent, typed, 20:12-20:44)

Pixel 5, offline, on USB power. Times "from send" are from the test's mark just after the Send tap, so
they are a little short. "Its V1-V9" here are the speed rows, not the voice rows above.

| Row                        | Result                            | Seen                                                                                                                                                                                                                                                                            |
| -------------------------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| V1 three starts            | PARTIAL                           | Start 1 read five prompts again (734, 523, 1175, 1025, 1174 characters, `check prompt 1/5`..`5/5`, 3-4 s each). Starts 2 and 3: none. `no_backup/kv-state`: 62 files, 1.25 GiB. Also `kv-state-aside`: 17 files, 0.34 GiB, dated 22 Dec.                                        |
| V2 ask at once             | PASS                              | No `queue` line over 2,000 ms (highest 843 before the answer). First word about 10.4 s; `pass=answer kept=miss prepare=3665ms`.                                                                                                                                                 |
| V3 Q1, three times         | FAIL (first word just over)       | Each time `pass=answer kept=hit prepare=4ms`, `pass=told` with no queue line. First word about 8.3 s each (pass: under 8 s).                                                                                                                                                    |
| V4 Q2                      | PASS                              | The check had ended before Send. `card`, `reply`, then `sorter`, starting about 3.3 s after Send; answered.                                                                                                                                                                     |
| V5 Cancel that / Make it 8 | PASS on the repeat, in a new chat | "Cancel that": the card's Cancel, no calendar card. "Make it 8": alarm card for 08:00. Not confirmed; no alarm set. First try: see below.                                                                                                                                       |
| V6 N1                      | PASS (speed)                      | No `base read` or `queue` before the answer; sorter, look, answer; first word about 4.7 s. The answer is still wrong: Ben Nevis "1,450 meters". Routed `lookup`.                                                                                                                |
| V7 P15                     | FAIL                              | `base read` with `savedMemory=saved` in both rounds, also after the force-stop (240 and 411 characters, about 1.4 s each). From send: sum done 10.5 and 10.2 s; timer card 9.8 and 10.0 s (about 7.5-9 expected); advice first word about 7.4 and 6.2 s. Timer cards cancelled. |
| V8 R34                     | PASS                              | Saved prompts loaded in under 0.2 s; `pass=answer` ttft 1.46 and 1.45 s.                                                                                                                                                                                                        |
| V9 typing                  | PASS (weak)                       | No `check prompt` line while the text was in the box, but no read was pending after the earlier starts.                                                                                                                                                                         |

Seen during V5, first try (chat already holding a closed alarm card): "Wake me at 7" was read as "yes" to
that old card (`card do=yes`) and answered "That card closed when you wrote again, so nothing was done."
No new card. Then "Cancel that", with no card up, offered "alarm (cancel) in Clock", and "Make it 8" after
a later card ended in the same Clock permission prompt. Nothing was allowed; Clock had no alarm pending.

## Camera questions, perf-camera-args.md (f83bc6e, silent, typed, 20:45-21:09)

Pixel 5, offline, on USB power, Live (Seeing) on. Real camera: a still wall. Signs and the walk:
`SK-WALK-01.mp4` replayed (at 0.1x from 38.3 s for the sign). From the sign rows on the screen said "Slowed
down: the phone is warm" (battery 34 C), so those totals may be longer than on a cool phone.

| Row                         | Result                        | Seen                                                                                                                                                                                                                                                                          |
| --------------------------- | ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 "What do you see?" x3     | FAIL                          | Only the first was `look_now`: `[stages] sorter 5323 · args 1861 · total 24446`. The 2nd and 3rd were routed `do:look (A)` as follow-ups: args 14.7 and 18.1 s, totals 36.4 and 54.0 s; the 3rd had `earlier=true`, `plan recall`. `args` under 0.5 s was never met.          |
| 2 the sign, five asks       | FAIL                          | The sign was read right all five times ("PERMIT HOLDERS ONLY", "8AM - 6PM MON - SAT"). `look_now` only for the 1st "What does this sign say?" and "What is this?" (totals 26.3, 26.0 s); the other three wrote arguments (31.8, 32.9, 31.6 s; pass: under 28 s).              |
| 3 the past                  | PASS (routing)                | All three: `do:look`, `earlier=true`, one arguments pass, `plan recall`. Totals 39, 44, 56 s. Answers: "No signs are visible in the provided images" (wrong: the walk has signs); the dentist sign was read out; the keys were not found (none were in the walk or the test). |
| 4 "Show me the image of it" | FAIL, twice                   | First: an almost black picture, not the sign. Repeat in a new chat: "I cannot show you an image because I am a text-based assistant." Both: `do:look`, `earlier=false`, `plan recall`; first word about 20 s.                                                                 |
| 5 C1, still wall            | PASS                          | `camera-meter`: unchanged not encoded 0.12 and 0.10 fps, picture encoder 0.02 fps; 28 `same scene, vector reused` lines.                                                                                                                                                      |
| 5 C1, carried               | not run                       | Nobody to carry the phone.                                                                                                                                                                                                                                                    |
| 6 keys put down             | not run                       | Needs a person to place the keys.                                                                                                                                                                                                                                             |
| 7 by voice                  | skipped: sound, not essential |                                                                                                                                                                                                                                                                               |

Also: after V8 above, the chat showed "William Shakespeare wrote Hamlet. Correction: I didn't do that. Nothing
was set, sent or changed.", and "Make it shorter" was answered by asking for the text to shorten. V8's PASS
is for its times only.

## #685, new build (run 52172309815, fix/export-all-data 41410859), 27 December, 21:38 onwards

Installed over f83bc6e with data kept (`[db] opened ... schema made`). Silent.

### 1. Export to a new folder

| Check          | Result             | Seen                                                                                                                                                                                                     |
| -------------- | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| time and files | PASS               | `[export] made: 6453 files, 0 unread` in 12,553 ms, then 5,951, 6,172 ms on repeats. One zip of 521 MB, "Sidekick export 2026-12-27 2141.zip". The build before took over 1 h 44 min and did not finish. |
| progress       | PASS (partly seen) | "Exporting: 0 of 6,453 files." with "Keep Sidekick open until it is done..." and "Stop the export". One earlier frame said "0 of 1,023". No frame caught the count going up: it is over in seconds.      |
| Stop           | PASS               | `[export] ended after 2804 ms: stopped`; no new file and no `.part` in the folder; "Export stopped. Nothing was saved." (below the fold of the Privacy page).                                            |
| zip opens      | PASS               | Copied to the laptop: `testzip` clean, 6,453 entries: `memory.json`, 2,394 frames, 2,394 thumbs, 755 stills, 658 video, 165 audio, 81 photos, 5 edits.                                                   |

`memory.json`: activity 598, frames 2178, moments 3391, facts 10, people 4, tasks 40, followups 65,
photoDescriptions 148, scenes 22, locationTrack 762, settings 87; namedPlaces, routines, waitingToSend,
videos and videoSegments are empty lists.

In the test, one tap after the screen rotated back from the folder picker opened "Delete today"; nothing
was typed or deleted (it was cancelled).

### 2. Backup, "Delete everything", restore

**Before.** Files in the app: frames 2394, thumbs 2394, stills 755, video 658, audio 165, photos 76,
pictures 5, edits 5; one reminder alarm pending (07:00); 3391 memories (the confirm box).
A backup passphrase was already set on the phone and was not known to the test, so it was replaced with a
made-up one.

| Step                                  | Result | Seen                                                                                                                                                                                                                                                                                                                                  |
| ------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| X2 Backup page says what is not in it | PASS   | Waiting messages come back as drafts; video, sign-ins, location history, named places and picked folders are not in it.                                                                                                                                                                                                               |
| backup                                | PASS   | `[backup] format check passed`, then `[backup] made: 6417 rows, 4602 files, 261 MB, 4486 ms sealing`; "Saved ... (261 MB) in the folder you chose." Copied to the laptop, SHA-256 equal.                                                                                                                                              |
| Delete everything                     | PASS   | Confirm box: 3391 memories, 600 rows, 6.8 GB incl. models; typed DELETE; the app closed. After: no database, no file in `files` or `no_backup` but the system's own (`profileInstalled`, WorkManager's db), no `Android/data` files (models and replay videos gone too), no alarm, job or notification. The home-screen widget stays. |
| set-up again                          | seen   | "Getting Sidekick ready", a 3.7 GB download.                                                                                                                                                                                                                                                                                          |

**Restore after "Delete everything": PASS** (build from run 52172309815, after a fresh set-up).

- Wrong passphrase: "That passphrase doesn’t open this backup. Check it and try again." App's file list unchanged. The "Replace what is on this phone?" box comes before the passphrase is checked.
- Right passphrase: `[backup] restored: 6417 rows, 4602 files, 10901 ms` (opened in 5.0 s), the same counts as the backup. Chat back with its last questions; spoken answers, hearing and seeing off.
- Files on disk before the backup but not after the restore: 1,853. No row of the export's memory.json points to any of them: 658 video (left out by design), 776 frames, 216 thumbnails, 195 stills, 5 pictures in `files/edits`, 3 others. The backup screen does not list edited pictures among what is left out.
- Set-up screen: the progress line stayed at "100% · Checking file…" while the app read its check prompts, and still said so once "Sidekick is ready: choose above" showed.
- Set-up asks for the app's permissions again after "Delete everything" (they were no longer granted).

**Tidy-up, part 1** (before the new build).

- Looked at, then deleted: the partial folder export (4,130 files) and three export zips on the phone, the test screenshot and empty folder, and the two export zips on the laptop. Kept: the encrypted backup (phone and laptop). Also kept on the laptop: the two app-data safety copies taken before installs (unencrypted), and the models and replay videos pulled before "Delete everything".
- The restore brought back the daily test reminder "Water the test fern" (07:00). Found: typing "Cancel my reminder to water the test fern" drew a "Change your to-do list" card with the whole sentence as its title (tapped Cancel). The To-dos screen offers only Edit on it, no delete; its title had a stray "Every"; "Done" moves it to the next day, and emptying the time field did not end the repeat. It is now a plain to-do with no alarm set (alarm list checked).

### 3. New voice chat build (main 3e3ac255, run 52179317694)

Installed with `adb install -r`, data kept.

**Voice rows Q1-Q9 (fix-voice-chat-queue.md): not run, blocked.** "Delete everything" had removed the app's
microphone permission. Tapping Voice chat showed Android's "record audio?" prompt, and the input guard
refused the tap on it (Sidekick not in front). It was not tapped or granted another way. To run them: someone
allows the microphone for Sidekick Replay on the phone, then Q1-Q9. Sound was on for under 2 minutes and
nothing was played. The prompt came up again later, during a typed question (cause not shown).

**Time to the first word, typed** (spoken answers off; warm phone, thermal status 1):

| Question                         | Send to first answer token                     | Note                                   |
| -------------------------------- | ---------------------------------------------- | -------------------------------------- |
| What's the capital of Peru?      | 29.3 s                                         | photo indexing running                 |
| How many minutes are in an hour? | 40.3 s                                         | photo indexing running                 |
| Which month comes after May?     | no answer in text; date tool, `days_until`     | 41 s to its arguments                  |
| What's the capital of Japan?     | 32.7 s                                         | 3 photos indexed during it             |
| How many days are in a week?     | **wrong**: "Today is Sunday 27 December 2026." | routed to the date tool, 13.5 s        |
| What colour is a ripe banana?    | 11.7 s                                         | no indexing: six passes of about 1.7 s |

**FAIL** against the about 6 to 9 s the retest doc expects of a first spoken question (these are typed).
After the restore the app re-indexes the photos one at a time (about 5 s each, still going 25 minutes
later), and questions asked meanwhile wait for it, up to about 20 s at one step.

End state: phone on Do Not Disturb total silence, media volume 0, spoken answers, Listen, voice chat and
seeing off, app left in the background, no Sidekick alarm; laptop muted at 30%; phone lock released. The
microphone permission is still not granted.

### 4. Voice rows Q1-Q9 on 3e3ac255 (23:35-23:48)

Microphone allowed with `adb shell pm grant app.ondevice.sidekick.replay android.permission.RECORD_AUDIO`,
on the owner's go-ahead passed on by the coordinating session. Nothing else was granted: the app also asked
for Contacts, Location and (on turning Hearing on) notifications; each prompt was left with the Home key.
Voice "Microsoft David", rate -2; laptop speaker 60% (45% for Q2); phone media volume 4.
Photo indexing: no line logged from 23:31 to the start (last photo 3215); whether it had finished is not
shown. Phone thermal status 0 before the run.

| Row | Result       | Seen                                                                                                                                                                                                                   |
| --- | ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Q1  | FAIL         | `line heard to first word` 13.3, 14.8, 13.9, 14.9 s (pass mark 9 s). The fifth ("Who wrote Romeo and Juliet?") was lost: `96 ms of speech ended ... too short to be a word ... nothing followed`.                      |
| Q2  | PARTIAL      | All three made lines and were answered (14.0, 12.1, 13.6 s). "Who painted sunflowers?" was heard as "Painted sunflowers." and drew a picture-download offer.                                                           |
| Q3  | PASS in part | 22 s of no speech asked nothing. No knocks or moved chair (nobody there to do it).                                                                                                                                     |
| Q4  | PASS         | Three answers read in order, `the next answer is read out` twice, none answered twice. The second lost "What planet" ("Is closest to the sun.") and was answered "the Moon". First word 16.2, 22.6, 27.4 s.            |
| Q5  | PASS         | "Stopped" under the first answer; "what were you saying?" (heard as "Were you saying?") read the rainbow answer again, not the second. It was said while the second was still being written, not after it was read.    |
| Q6  | PASS         | "Minutes are in an hour.": no card, answered in words, 32.8 s. The answer ends "Nothing was set, sent or changed."                                                                                                     |
| Q7  | PARTIAL      | First try lost "Remind me" ("At five tomorrow to water ...") and asked "What time should I remind you?", no buttons. Second try ("Please remind me ...") drew the card with buttons for tomorrow 17:00; tapped Cancel. |
| Q8  | PASS         | "June comes after May." (11.9 s); today's date for the second (12.2 s).                                                                                                                                                |
| Q9  | FAIL         | Two of three answered. The second ("What is seven plus five?") was not: `owner's line read for a missed wake word: not it`. In the first the spotter also missed the wake word, and the line was read for it.          |

Passes of Q1's first two questions, ms to first token (total): crisis 1650, sorter 1523, asked 1453,
look 1505, answer 3001 (3724); crisis 1548, reply 1524, sorter 1502, asked 1473, look 1499, answer 1510
(2270). A reminder card pass (2989) also ran among the first set.

End state: voice chat, Hearing (Listen), spoken answers and seeing off; phone on Do Not Disturb total
silence, media volume 0; laptop muted at 30%; no Sidekick alarm; phone lock released; log capture stopped.
The microphone permission stays granted. The two unencrypted app-data safety copies on the laptop were
looked at and deleted; the encrypted backup is kept.

## Not run yet

Rows with no phone run of their own. The phone was not available after 27 December.

| Row | Do                                                                                                                                                           | Pass                                                                     |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------ |
| N1  | **[DEVICE: Pixel 5]** Ask "What have you downloaded and how much space does it take?" and "Is the picture model on the phone?", then open Settings > Storage | the answer lists the same items and sizes as the Storage screen          |
| N2  | **[DEVICE: Pixel 5]** With a delete card waiting, type a long unrelated question                                                                             | it is answered; the card is not cancelled with "Okay, I didn't do that." |
| N3  | **[DEVICE: Pixel 5]** Attach two photos, ask which is nicer, then "List the action points", and press nothing                                                | never a bare "Stopped"                                                   |
