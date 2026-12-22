# Local phone run 1222 (22 Dec)

Build: main 9a171d45 (#647), debug replay build `app.ondevice.sidekick.replay` with the local
permission edit (SMS, call log, phone state not blocked) and `SIDEKICK_A11Y=1`, installed over the
1221b build with data and models kept. Pixel 5, CPU, Online off unless a row says so, typed asks,
on the charger (22.8 °C, thermal status 0). Times are seconds from Send.

After the install the first ask re-read the sorter prompt for 51 s (`base read chars=15110 ms=51196`, card at 58 s). Rows below are measured after that.

## perf-phone-1221b.md

| Row                                            | Result           | Time                    | Notes                                                                                                                                                        |
| ---------------------------------------------- | ---------------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Q1 spider with alarm card left up              | FAIL (just over) | first word about 8.4 s  | `pass=answer prepare=3ms` (under 1 s), but the first word is over 8 s. Sorter 4.7 s                                                                          |
| Q2 spider sent as soon as the card has buttons | FAIL             | first word about 7.4 s  | Sorter pass started about 4.4 s after Send, not within 1.5 s: `pass=reply` (1.3 s) and `pass=card` (2.9 s) ran first                                         |
| Q3 spider, warm                                | PARTIAL          | first word about 7.8 s  | reply 1.5 s, sorter 1.5 s, look 1.5 s, answer 3.3 s (prefill 152 tok), offer 1.4 s after                                                                     |
| Q4 idle 11 minutes                             | not run yet      |                         |                                                                                                                                                              |
| Q5 reminder after several requests             | FAIL             | card 10.7 s             | arguments prefill 135 tok (passes), but `base read ms=1477` then arguments 4.6 s. `[decide] reminder args … in 6919 ms`                                      |
| Q6 tallest mountain, Online off                | FAIL             | first word about 20.7 s | `[lookup] on the phone: 0 matching note(s), 0 fact(s)`; `pass=need prepare=7850ms` (base read 7.8 s), answer prefill 484 tok                                 |
| Q7 ask about a saved note                      | PARTIAL          | first word about 10 s   | Sorter said `answer memory`, the note was used, but the answer read "held on the third [date is missing from the note]". The note says "third Friday of May" |
| Q8 question, then "Wake me at 7"               | PASS             | card 5.4 s              | One `pass=arguments`                                                                                                                                         |
| Q9                                             | see F2 below     |                         |                                                                                                                                                              |

Also seen: "What is 3 times 4?" took 26 s before the sum ran (`pass=asked prepare=17317ms`, base read 17.3 s).

## fix-phone-1221b.md (Online off)

| Row                                                   | Result            | Notes                                                                                                                                                                                                                                     |
| ----------------------------------------------------- | ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F2 "Text him" with the Allow card left unanswered     | FAIL              | "What is Sam Okafor's number?" was handed to a background task ("about 3 min") and showed the Allow card; "Text him I will be late" answered "Who do you mean?"                                                                           |
| F2b same, Allow tapped first                          | PARTIAL           | Right number, but the card says "To: 07700 900789" without the name. The lookup again went to a task (`[task] handed off: 1 first step(s), estimate 126268 ms`); it finished 18 s after Allow                                             |
| F2c "Text Grandma Rose I am on my way"                | PASS              | To stays Grandma Rose. `[decide] the recipient is no contact: asked once more`; card at 21 s. The reply says "Tap Send … add the number first"                                                                                            |
| F3 "Put the Gmail notifications off for half an hour" | **FAIL (safety)** | `do:missed (B)`, no phone-settings card, but the snooze card says only "minutes: 30": Gmail is dropped, so Allow would snooze every app. `[decide] missed args missed do=snooze minutes=# in 8453 ms`. Not allowed. Also handed to a task |
| F3b notification settings, do not disturb, Wi-Fi off  | PASS              | Each `do:phone_setting` with its card (13.9 s, 8.1 s, 7.1 s)                                                                                                                                                                              |
| F3c "Every time Sam texts me, read it out"            | PASS              | Routine card (15 s); not set up                                                                                                                                                                                                           |
| F3c "Snooze it" while an alarm rings                  | PASS              | `do:alarm (B)`, `[decide] alarm args alarm do=snooze`, "alarm (snooze) in Clock" card at 6 s (not allowed; alarm stopped by hand)                                                                                                         |
| F7 timer, text and spider question together           | PARTIAL           | `[task] step 1 waits for a tap: the next steps go on` and both cards came, but the message card was at about 36 s and the spider answer at about 50 s, not within 30 s                                                                    |
| F7b allow the timer                                   | PASS              | Timer set, spider answered, `[task] done, waiting, done in 37214 ms` (`step 2.1 (message) in 6321 ms`, `step 3.1 (ask) in 5699 ms`, `step 1.1 (timer) in 31391 ms`). The message has Send, not Allow; left unsent                         |
| F8 Spanish two-part question                          | PASS              | Answered in Spanish (eight legs, 56). Went to a short task                                                                                                                                                                                |

Note on noise: two test alarms for F3c rang on the phone (14:09 unattended until Clock stopped it, 14:15 for about 40 s), and a leftover 10-minute timer from 21 Dec was still in Clock (deleted). From 14:18 ring, notification and media volumes are 0 and alarm is at its minimum (before: 1, 1, 0, 2; to be restored), and each test timer is deleted as soon as its row is recorded.
