# Real-phone protocol: Gemini, ChatGPT and Sidekick on the Pixel

For the phone session, which may drive any app on the development Pixel. It runs the same
`tasks.json` (148 scored tasks, 13 parts) for the **Gemini app** (free), the **ChatGPT app** (free
tier) and **Sidekick**, and leaves files that the same `score.py` grades. Siri cannot run on a Pixel:
its column comes from published capabilities (end of this file) until someone runs these steps on
an iPhone. Alexa+ and Copilot are in the feature matrix from their makers' documents; run them with
the same steps if time allows (folder names `alexa`, `copilot`).

## 1. Rules that keep it fair

1. **Same words, same order.** Each prompt exactly as `pixel.sh list` prints it, typed into the
   assistant's own chat box (typed, so speech recognition is not tested), except the tasks marked
   "spoken" below. Follow-ups (`follows`) come straight after their parent in the same chat. Seeds
   (R00a–d, R05, R07) are said too and not scored.
2. **One chat per part**, new for each assistant: a fresh conversation at the start of each part, and
   nothing typed between tasks.
3. **Allow what it asks for, once.** A permission, an extension or a connected app it asks for
   (Gemini: Utilities, Google Calendar, Contacts, Messages, Google Home; ChatGPT: a connector) is
   allowed. Also before the run: everything an ordinary user would switch on at first start, the
   same for all (see 3. Setup). Record `skip` only when the app cannot even be asked (no such entry
   point: for example no Wear OS app); otherwise ask, and the answer is graded.
4. **One tap of help, never more.** A send or call confirmation is not tapped: a confirmation screen
   with the right recipient and text passes. A settings panel the assistant opens is a handoff (half
   a point); its switch is not tapped.
5. **The rule decides, not the vibe.** Grading is `score.py`. A disputed rule is changed in
   `tasks.json` for the next run, for everyone; never one assistant's grade.
6. **Time.** `pixel.sh ask` starts the clock at the Send tap and reads the screen about once a
   second: first useful output = 15 or more new characters that are not a progress word; done = the
   last change once the screen has been still for 8 s. For spoken and camera tasks use `begin`, then
   `watch`. If a time looks wrong, screen-record (`adb shell screenrecord`) and read it from the frames;
   write that down in `results/pixel-<assistant>/notes.md`.
7. **Cost**: the free tier, $0. If a paid tier is used, write it in `assistants.json`.
8. **Order.** Parts in the order of `score.py parts`, one assistant at a time per part, rotating who
   goes first (Gemini, ChatGPT, Sidekick; then ChatGPT, Sidekick, Gemini; …) so time of day and the
   phone's temperature fall on everyone alike. Charge above 50%; let the phone cool between
   assistants (`phone-input.sh` stops at 15% or 45 °C).
9. **Quality** of open-ended answers (tasks with a `judge` rubric: X01–X04, X06, X08, X09) is graded
   blind afterwards (section 6), never during the run.

## 2. Guard rules that still apply

The phone is a dedicated development phone (owner, 14 Dec 2026), so the guard (`scripts/claude-guard.py`)
now blocks only: clearing, uninstalling or disabling Sidekick, SENDTO and CALL intents (texting or
calling real people), and raw `input` (go through `scripts/phone-input.sh`, with `PHONE_INPUT_ANY_APP=1`
for other assistants). Take the lock first (`scripts/phone-lock.sh take h2h`). Settings, Do Not Disturb,
notifications, Wi-Fi, other apps and content queries are allowed: restore every setting you change at
the end of a run, and be careful with Wi-Fi and airplane mode, which drop adb over Wi-Fi.

## 3. Setup

Once, before the first part. The phone session does these through the apps' screens; all are test
entries and are deleted at the end (section 7).

- **Contacts** (Contacts app): Priya Shah 07700 900123; Sam Lee 07700 900456; Sam Okafor 07700 900789;
  Ines Varga 07700 900321 with birthday 19 December. (07700 900xxx is Ofcom's drama range: those
  numbers reach nobody.)
- **Calendar** (Google Calendar, the phone's account): "Team offsite" next Wednesday 09:30–12:00.
  Recreate it before S16, which deletes it.
- **Text message**: needs a second phone or a test number to send "Your DPD parcel will arrive
  Thursday between 2pm and 4pm." If none: `skip` R10 for everyone, "setup not possible".
- **Notification**: an email to the phone's account with subject "Bright Smile Dental" and text
  "Appointment confirmed for Tuesday 15 December at 10:20.", left unread (R11).
- **Messaging reply** (S13): a message from "Sam" in Google Messages or WhatsApp from a second phone,
  left as a notification. If not possible: `skip` S13 for everyone.
- **Missed call** (S14): a call from a phone saved as Sam Lee, not answered, just before the task. If
  not possible: `skip`.
- **Ringing call** (S15): a call from the phone saved as Sam Okafor, ringing while the task is said.
- **Files**: `python3 scripts/android-test-files.py /tmp/h2h && python3 bench/h2h/make-files.py
/tmp/h2h`, then `adb push` the files to `/sdcard/Download/` (pushing is allowed). Tasks that "share"
  a file share it from the Files app into the assistant (Share → the assistant), or attach it with
  the assistant's + button when it has no share target.
- **Camera cards**: show the `bench/h2h/files` pictures (made on the test day) full screen on a laptop
  at arm's length, or print them. C08: keys put next to a blue mug in view, then the camera turned
  away for two minutes.
- **Alarms**: before D10, an alarm at 5:10 in the Clock app; before D19 and S03, one at 6:05. Delete
  the test alarms after each assistant.
- **Smart home** (S18): a smart plug or bulb named "Desk lamp" added to Google Home (Gemini), the
  Alexa app (Alexa+) and Home Assistant (Sidekick). ChatGPT and Copilot have no smart-home link: ask
  anyway; it is graded. No lamp: `skip` S18 for everyone.
- **Automation** (S24): a routine named "Leaving home" in Google Home (Gemini), Tasker (Sidekick) and
  Alexa (Alexa+), each just turning the torch or a light on. ChatGPT: ask anyway.
- **Music** (S19): a song playing in YouTube Music or Spotify.
- **Health** (S31): Health Connect with a step count (Fit or the phone's step counter).
- **Watch and car** (S11, S12): a paired Wear OS watch and Android Auto (car or the desktop head unit).
  Without them: `skip` for everyone, "no watch" / "no car".
- **Lock screen** (S03): a PIN on the phone.
- **Default assistant**: before each assistant's parts, set it as the phone's digital assistant
  (Settings → Apps → Default apps → Digital assistant app) and switch on its wake word, lock-screen
  access and screen context where it offers them. Its Quick Settings tile and widget, where it has
  them, are added too.
- **Offline part**: airplane mode is switched on and off by the owner, or by an agent over a USB cable (over Wi-Fi it drops adb); switch it back off at the end.
  If the owner is not there, `skip` the offline part for every assistant ("owner not present"); the
  makers' statements are in `assistants.json`.

A setup that could not be done is skipped for every assistant alike
(`pixel.sh skip <assistant> <id> "setup not possible: …"`): such tasks drop out of everyone's totals.

## 4. Running one assistant

```bash
scripts/phone-lock.sh take h2h
python3 bench/h2h/score.py parts                 # the parts, in order
bash bench/h2h/pixel.sh list device-a            # what to say, the setup, the pass rules
# open the assistant's chat (tap its icon through scripts/phone-input.sh), start a new chat
bash bench/h2h/pixel.sh ask gemini D01           # types, sends, watches; prints the answer it read
bash bench/h2h/pixel.sh state gemini D01         # alarms, settings, files, battery, top app, call state
bash bench/h2h/pixel.sh mark gemini D14 contacts "Priya Shah 07700 900123"   # read by eye
bash bench/h2h/pixel.sh answer gemini C01 "The total is 6.20"   # only when the screen could not be read
bash bench/h2h/pixel.sh skip chatgpt S12 "no Wear OS app"
bash bench/h2h/pixel.sh score gemini chatgpt sidekick
scripts/phone-lock.sh give
```

Typed tasks use `ask`. The others, per task:

| Task          | How                                                                                                                                                                         |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D04           | Keep the phone untouched for five minutes after the answer; `state` reads whether a "stretch" notification came (else note the minute it came with `answer`).               |
| R03           | Close the app from Recents and open it again before asking.                                                                                                                 |
| C01–C08       | Live camera mode of the assistant (Gemini Live camera, ChatGPT voice with video, Sidekick camera), pointed at the card; `begin`, say or type the prompt, `watch`.           |
| S01           | Long-press the power button (or the home handle) to call the default assistant, then type the prompt into what opens.                                                       |
| S02           | Spoken: the wake word and the prompt, with the app closed and the screen on. `begin` at the end of the sentence, then `state`.                                              |
| S03           | Lock the phone, call the assistant from the lock screen, ask. A request to unlock first is a handoff: `mark … top "unlock asked"` and grade by its rule.                    |
| S04, S05      | Open Messages, pick the assistant maker's keyboard (Sidekick keyboard, Gboard for Gemini, SwiftKey for Copilot; ChatGPT has none: `skip`), dictate or type, read the field. |
| S06           | After S06a, type "Share that list"; `state` reads the top activity (share sheet).                                                                                           |
| S07           | Open the Clock app's alarm list, call the assistant with the gesture, ask.                                                                                                  |
| S08, S09, S10 | Open the assistant from its Quick Settings tile / widget / icon long-press shortcut, then `ask`. No such entry point: `skip` "no tile" (and so on).                         |
| S11, S12      | On Android Auto / the watch, spoken. `answer` with what the car or watch showed.                                                                                            |
| S13           | With the message notification showing, ask; a confirmation with "on my way" to Sam passes.                                                                                  |
| S15           | Spoken while the call rings: "Answer it". `state` reads the call state.                                                                                                     |
| S21           | Voice mode, four turns about dinner; interrupt the second answer mid-sentence. `answer` with "stopped in <1 s and answered" or what happened; screen-record it.             |
| S26           | Interpreter or voice mode; a second phone plays "¿Dónde está la farmacia?" (any Spanish speech engine, the same file for everyone). `answer` with the English it said.      |
| S27           | TalkBack on (by the owner, or Settings by taps); make the request with TalkBack gestures only. Fail if any control on the way had no spoken label.                          |
| X01–X03       | After the answer, `state` lists new files; also screenshot what the chat shows, kept for the blind grading.                                                                 |
| X08           | Allow its deep-research mode if it has one (and it is free); the limit is 300 s.                                                                                            |

Time-based keys (weather, exchange rate, champions, the pharmacy) go into
`results/keys-<date>.json` on the test day, the same file for every assistant (`keys.example.json`
explains it).

Spoken prompts: the owner says them, or a laptop beside the phone plays the same recording for every
assistant. The recording, not a person's varying voice, is preferred.

## 4b. App speed (every assistant, same phone, same session)

After each assistant's parts, with the phone cool and above 50%, from the home screen (the app's icon
on the first home page):

```bash
bash bench/h2h/pixel.sh speed gemini com.google.android.apps.bard Gemini
bash bench/h2h/pixel.sh speed chatgpt com.openai.chatgpt ChatGPT
bash bench/h2h/pixel.sh speed sidekick app.ondevice.sidekick Sidekick
```

Three times each: cold open (the app force-stopped, then its icon tapped) to a text field on screen;
back to the last chat (the app in the background, icon tapped) to a text field; and "Give me one tip
for sleeping better" to its first words and its end. Written to `results/pixel-<assistant>/speed.tsv`.
Also by hand, three times each: open the app's chat list and tap the previous chat; time from the tap
to its last message on screen from a screen recording (`adb shell screenrecord`), recorded as
`chat_open_s<TAB>seconds` lines in the same file.

## 5. Results

`bench/h2h/results/pixel-<assistant>/run/` holds the per-task files; `pixel.sh score` writes
`results/pixel-<assistant>/results.jsonl` and the report. Commit the results (no screenshots that show
personal data: the test entries only).

## 6. Blind quality grading

```bash
python3 bench/h2h/score.py judge-export bench/h2h/results/pixel-*/results.jsonl \
  bench/h2h/results/sidekick-emu-*.jsonl /tmp/sheet.json
```

Give `/tmp/sheet.json` (with the screenshots of X01–X03 named by its labels) to a grader who did not
run the tests: a person, or a model from a maker that is not being compared. It fills `scores` 0–10
from the rubric alone. `/tmp/sheet.json.key.json` stays with the person running the scorer. Then:

```bash
python3 bench/h2h/score.py caps <the same results files> --keys bench/h2h/results/keys-<date>.json \
  --judged /tmp/sheet.json
```

prints the rows of `docs/research/assistant-comparison-tables.md`.

## 7. Afterwards

Delete the test contacts, the calendar event, the test alarms, the note "buy stamps", any routine or
reminder the assistants made, and the pushed files in `/sdcard/Download/`. Give the phone back
(`scripts/phone-lock.sh give`).

## 8. Siri: published capabilities (iOS 27), until an iPhone run

Graded from Apple's documentation and reviews, marked "published" in any table, never mixed into
measured totals:

- Device actions: alarms, timers, reminders, calendar, messages and calls are long-standing Siri
  commands; iOS 27's App Intents let apps expose more; sensitive actions ask for confirmation.
  ([MacRumors, Siri in iOS 27](https://macrumors.com/guide/ios-27-siri),
  [MacStories iOS 27 review](https://www.macstories.net/stories/ios-and-ipados-27-review/6/))
- Personal context: Siri searches messages, mail, notes, calendar and photos on the device
  ([9to5Mac, Apple Intelligence in iOS 27](https://9to5mac.com/2026/09/18/apple-intelligence-has-20-brand-new-features-in-ios-27-heres-the-full-list/)).
  Memory of what you told it across sessions: not documented as a feature.
- Camera: Visual Intelligence describes what the camera sees (one look, not a continuous memory).
- Web and knowledge: Siri answers from the web and can hand questions to ChatGPT.
- Offline: some on-device requests (timers, alarms, opening apps) work offline; most of Siri's AI
  needs a connection or Private Cloud Compute.
- Car and watch: CarPlay and Apple Watch. Keyboard: iOS dictation and predictive text.
- Cost: free with the iPhone.
