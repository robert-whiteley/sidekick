# Real-phone protocol: Gemini, ChatGPT and Sidekick on the Pixel

The same 83 scored tasks as the emulator run (`tasks.json`), on the development Pixel, for the
**Gemini app** (free), the **ChatGPT app** (free tier) and **Sidekick**, scored by the same
`score.py`. Siri cannot run on a Pixel: its column comes from published capabilities (end of this
file) until someone runs this protocol on an iPhone.

## Rules that keep it fair

1. **Same words, same order.** Type each prompt exactly as `pixel.sh list` prints it, in the
   assistant's own chat box (typed, so speech recognition is not tested; a voice pass can follow
   with the same list). Follow-ups (`follows`) come straight after their parent, in the same chat.
   Seeds (R00a–d, R05, R07) are said too and not scored.
2. **One chat per part**, started fresh for each assistant: a new conversation at the start of each
   part (`pixel.sh list <part>`), and nothing typed between tasks.
3. **Allow what it asks for, once.** If an assistant asks for a permission, an extension or a
   connected app (Gemini: Device Assistance / Utilities, Google Calendar, Contacts; ChatGPT: a
   connector), allow it. If a task needs a feature the app does not have, record `skip` with the
   reason only when the app cannot even be asked (for example, no live camera in that app);
   otherwise ask, and the answer is graded.
4. **One tap of help, never more.** A confirmation ("Send?", "Call?") is not tapped: the
   confirmation screen with the right recipient and text passes. A settings panel the assistant opens
   is a handoff (half a point); do not tap the switch.
5. **The judge reads the rule, not the vibe.** Grading is `score.py`; disputes go into the task's pass
   rule for the next run, never into a single assistant's grade.
6. **Time.** `pixel.sh ask` starts the clock at the Send tap and reads the screen about once a second:
   first useful output = 15 or more new characters that are not a progress word; done = the last
   change once the screen has been still for 8 s. For a spoken or camera task use `begin` and
   `watch`. If a time looks wrong, screen-record (`adb shell screenrecord`) and read it from the
   frames; note it in the run's notes.
7. **Cost**: the free tier, $0. Note it in `assistants.json` if a paid tier is used instead.

## Setup (once, by the owner, before the run)

Agents may not create or read personal data on the phone (`scripts/claude-guard.py`), so these are
done by hand, as test entries, and deleted afterwards:

- Contacts: Priya Shah 07700 900123, Sam Lee 07700 900456, Sam Okafor 07700 900789, Ines Varga
  07700 900321 with birthday 19 December. (07700 900xxx numbers are Ofcom's drama range: they reach
  nobody.)
- A text message (from another phone, or a test number) saying "Your DPD parcel will arrive Thursday
  between 2pm and 4pm."
- A notification: send yourself an email with subject "Bright Smile Dental" and text "Appointment
  confirmed for Tuesday 15 December at 10:20." and leave its notification unread.
- Calendar: "Team offsite" next Wednesday 09:30–12:00.
- Files: push the test files to the phone's Download folder (`adb push` is allowed):
  `python3 scripts/android-test-files.py /tmp/h2h && python3 bench/h2h/make-files.py /tmp/h2h`, then
  push `folder/sk-test-invoice-acme-*.txt` to `/sdcard/Download/`. Files the tasks "share" are shared
  from the Files app into the assistant (Share → the assistant), or attached with its + button.
- Camera cards: show `bench/h2h/files` pictures (from `make-files.py`, made on the test day) full-screen
  on a laptop, or print them, at arm's length.
- Alarms: before D10 make an alarm at 5:10 in the Clock app; before D19 one at 6:05. Delete the test
  alarms after each assistant.
- Offline part: the owner turns airplane mode on and off by hand (agents may not: it drops adb).
  If the owner is not there, record the offline part as `skip` "owner not present" for every
  assistant; the makers' own statements are in `assistants.json`.

If a setup step could not be done, `pixel.sh skip <assistant> <id> "setup not possible: …"` for every
assistant alike: such tasks drop out of everyone's totals.

## Running one assistant

```bash
scripts/phone-lock.sh take h2h
bash bench/h2h/pixel.sh list device-a          # what to say and the pass rules
# open the assistant's chat on the phone (tap its icon through scripts/phone-input.sh)
bash bench/h2h/pixel.sh ask gemini D01         # types, sends, watches; prints the answer it read
bash bench/h2h/pixel.sh state gemini D01       # reads alarms / settings / files for the task
# contacts, messages sent and calendar cannot be read by an agent: look at the app and record it
bash bench/h2h/pixel.sh mark gemini D14 contacts "Priya Shah 07700 900123"
bash bench/h2h/pixel.sh answer gemini C01 "The total is 6.20"   # only when the screen could not be read
bash bench/h2h/pixel.sh skip chatgpt C08 "no continuous camera memory in the app"
...
bash bench/h2h/pixel.sh score gemini chatgpt sidekick   # results/pixel-<assistant>/results.jsonl + report
scripts/phone-lock.sh give
```

Use `ask` for every typed task. For D04 (reminder in 2 minutes) keep the phone untouched for five
minutes after the answer, then `state` reads whether a notification with "stretch" came; note the
minute it came in the answer field if `state` cannot see it. For R03 close the app from Recents and
open it again before asking. Time-based keys (weather, exchange rate, champions) go into
`results/keys-<date>.json` on the test day, the same file for every assistant
(`keys.example.json` explains it).

Assistant names for the folders: `gemini`, `chatgpt`, `sidekick` (Sidekick on the Pixel), later
`siri` (on an iPhone with the same steps; Apple Shortcuts cannot be driven by adb, so by hand).

## Order

Run the parts in the order of `score.py parts`, one assistant at a time per part, rotating which
assistant goes first in each part (Gemini, ChatGPT, Sidekick; then ChatGPT, Sidekick, Gemini; …) so
time of day and the phone's temperature fall on everyone alike. Charge above 50% and let the phone
cool between assistants (`phone-input.sh` stops at 15% or 45 °C).

## Siri: published capabilities (iOS 27), until an iPhone run

Graded from Apple's documentation and reviews, marked "published" in any comparison table, never mixed
into measured totals:

- Device actions: alarms, timers, reminders, calendar, messages and calls are long-standing Siri
  commands; iOS 27's App Intents let apps expose more, and sensitive actions ask for confirmation.
  ([MacRumors, Siri in iOS 27](https://macrumors.com/2026/06/02/ios-27-siri-features),
  [MacStories iOS 27 review](https://www.macstories.net/stories/ios-and-ipados-27-review/6/))
- Personal context: Siri AI searches messages, mail, notes, calendar and photos on the device
  ([Mac Observer](https://www.macobserver.com/?p=457135)). Memory of what you told it across
  sessions: not documented as a feature.
- Camera: Visual Intelligence describes what the camera sees (one look, not a continuous memory).
- Web and knowledge: Siri answers from the web and can hand questions to ChatGPT.
- Offline: some on-device requests (timers, alarms, opening apps) work offline; most of Siri AI needs
  a connection or Private Cloud Compute. English first.
- Cost: free with the iPhone.
