# Pixel 5 local session, 7 Dec 2026: results with no retest row

Phone: Pixel 5, Android 14. App: replay debug build (app.ondevice.sidekick.replay), first from run 47796922901
(main c2e36d9), from 16:36 from run 47862518794 (main d00fc85). Per-row results are in docs/retest/*.md.

## Default assistant

| Check                                          | Result                                                                                                                                                                                                                                                   |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sidekick holds the assistant role              | PASS: set with `cmd role add-role-holder android.app.role.ASSISTANT`; the role holder, secure assistant and voice_interaction_service all name Sidekick Replay's AssistService. It stayed the holder after Gemini and ChatGPT were installed and opened. |
| In-app status of the role                      | PASS: Settings › Assistant says "Sidekick is your phone's assistant."; Phone assistant settings opens Android's Digital assistant page with Sidekick as default.                                                                                         |
| Corner swipe over Settings and the home screen | PASS, slow: the assist session opens with the screenshot ("Asking about your screen"); `screen_text` answered correctly about the home screen. About 3 min from the swipe to the full answer.                                                            |
| `KEYCODE_ASSIST`                               | Opens Sidekick's main screen without the screen context (only the gesture passes the screenshot).                                                                                                                                                        |
| Asked 2 min or more after the swipe            | FAIL (minor): the screenshot has expired (`SCREEN_TTL_MS`, AskScreen.tsx), so the question goes to `look` (an old camera frame), while the screenshot bar is still shown.                                                                                |

## First run

OBSERVED once, not reproduced: the first-run screen stayed on "100% · Checking file…" for about 20 min although
every model file was on disk; force-stop and reopen went straight to the chat. The earlier log was lost.

## Calendar

| Check                                                    | Result                                                                                                                                                                         |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| "What's on my calendar this week?" (typed, Allow tapped) | FAIL: "Nothing in your calendar this week." The Calendar app shows test events on 8, 9, 10 and 12 Dec; calendar sync is on and READ/WRITE_CALENDAR are granted. Not yet fixed. |
| Adding an event                                          | FAIL: "No calendar on this phone accepts new events" (`pickCalendar` in calendar.ts found none writable), though the Google account's calendar is synced.                      |

Retest 8 Dec on the replay build of main a77562c plus #367 (#347 and #352 in): "What's on my calendar this week?" lists
the 4 events (the owner calendar logs `visible=1 modifiable=1 access=owner … write=1`): PASS. "Put lunch with Sam on
Friday at 1 pm in my calendar" shows the card "it's added in 5 seconds unless you tap Cancel", but nothing is added
by itself (no log line in over a minute); tapping Add writes it ("Added to your … calendar: Lunch with Sam, Fri, 11 Dec,
13:00 to 14:00"). So writing works, and the event card's countdown never fires (the message card's does).

## Live camera fast vectors

On build c2e36d9, after the camera's own restart at 2 fps (14:57), frames stopped getting fast (TinyCLIP) vectors:
`journaled 1 frames (0 embedded, 0 fast)` for 35 min. Turning Live off and on again fixed it. The error is not
known: `FastEmbedder`'s `runCatching` drops it without a log line.

## Spoken "Yes." to a card with spoken answers off

5 of 5 lost (fix-listen2-reply step 2): Smart Turn says the turn is complete, then the line never comes out of
the VAD on the call input, so nothing is logged. With spoken answers on, Smart Turn's flush cuts it and it works.
Reported to the coordinator, who is fixing it (cut the line on Smart Turn's verdict).

## CI gap

The Kotlin unit tests (modules/sidekick-native/android/src/test) are not run in CI: ci.yml runs only
`./gradlew assembleRelease`. They could not be run on this laptop either (no Gradle or kotlinc), so Kotlin
fixes from this session (PR #327) are checked only by compiling.

## Final pass, 8 Dec (replay build main c4bea31)

- Clear-data first run (and feat-int-core 2, 3, 6) not run: `scripts/claude-guard.py` blocks clearing the app's data
  ("Never clear, uninstall or disable apps on the test phone"). An owner step: clear Sidekick Replay's storage in
  Android Settings, then run the first-run rows.
- Lost "Yes." (fix-listen2-reply 2) and captions: queued, they need sound (the owner asked for silence).
- KV cache, queue, update-open rows: in docs/retest/claude-kv-cache.md and perf-instant-queue.md.
- New: startup logs `[db] re-key undone: Error ERR_INVALID_PERMISSION … Missing … permission` (c4bea31).
