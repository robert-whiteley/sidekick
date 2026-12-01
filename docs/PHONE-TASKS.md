# Phone session tasks

Work that needs the owner's phone: a local session on the laptop with adb. Test the live store
build installed from Play or TestFlight, not a dev build, so the phone runs what every user runs.
Tick items off here as they are done.

## How a cloud session reaches the phone

One main session in the cloud; the laptop is needed only while phone work runs (set up 29 Nov
2026, Windows laptop with the repo in WSL).

1. On the laptop, in the WSL repo (`~/sidekick`), start a Claude Code session with Remote Control
   on (`claude` there, or `claude remote-control`). Wireless debugging on the phone; `scripts/phone.sh`
   connects adb.
2. In the cloud session, ask it to find the laptop session (it lists your sessions; the laptop one
   shows as started from the CLI). The first message to it shows the owner a one-time card to allow
   the cloud session to reach their computer; answer it on a trusted device.
3. The cloud session then sends phone tasks to the laptop session as messages and reads its
   replies and transcript. The laptop session runs adb and the phone scripts; nothing from the
   owner's chats is committed.
4. Close the laptop when the phone work is done: the cloud session carries on, and phone tasks
   wait until a laptop session is running again.

What did not work: sharing a folder from the desktop app (Settings → Claude Code → Remote
Control) to the cloud session. A WSL folder is refused as a network location, and a folder on
the Windows drive never appeared to the cloud session (app 6.28899.6, Stable).

## Installing a build on the test phone

Install a Play APK (scripts/play-apk.mjs) with Play named as its installer:

```sh
adb install -r -i com.android.vending <apk>
```

A plain `adb install -r <apk>` leaves the app with no installer, and Play then locks it with
"Get this app from Play" until it is reinstalled from the store.

## Retest round (30 Nov, fixes from PRs 137–153)

Install the newest Play APK first (`play-apk.yml` for the versionCode, then the command above).
Silent tests first; the audible block only after the owner says go. Results from the first round:
`docs/phone-results-2026-11-30.md`.

Silent:

- [ ] First question after the app opens and in a new chat: decide time (was 30–55 s; aim ~3 s).
- [ ] Files: attach each fixture in Download/SidekickTest (names shown, not "msf:…"); the messy and
      20k-row sheets open; "which team sold the most", "how many rows", "total quantity",
      a cross-sheet lookup, "and the least?", "add a column"; empty, corrupt and broken files
      named in the error; docx, PDFs (60-page, scanned), images, audio.
- [ ] Notes: make, find, add to, delete (card names what and how many); Memory › Notes;
      Settings › Connections › Notes lists only installed notes apps.
- [ ] Shopping list: three items in one request, exact read-back, removing an item not there.
- [ ] Forget my test locker code (confirm card), then recall in a new chat.
- [ ] Reminder delete by name; "Every weekday at 8am, tell me the weather" (Set up card);
      "What routines do I have?" (expected to still miss).
- [ ] New chat starts clean; one Allow card per permission; Approve card goes after Online.
- [ ] Ask about this on "Keep video for" and on Storage: hint and chip, Enter sends, bubble text,
      answer knows you're in Settings.
- [ ] Off the record: "my locker code is 4321", then ask for it in the same chat.
- [ ] Add contact (Contacts opens or the Save card); calendar "3pm for 30 minutes" (15:00–15:30,
      reply matches the Sending setting); deleted event's Open button gone.
- [ ] Stop tapped several times fast (no file picker); offline web search wording.
- [ ] Font 1.5× icons; theme switch keeps scroll; TalkBack label on the languages switch.
- [ ] "About 100 words"; 3 cups of flour; 29 Feb 2025 (expected to still miss).
- [ ] Idle CPU per minute with the keyboard hidden (was 6.1 s/min); gfxinfo frames.
- [ ] Camera: "What does the sign say?" with the preview open (needs someone to hold an item).

Audible block (one block, owner's go-ahead, people nearby allowed; don't report their words):

- [ ] Forget my voice, teach one laptop voice, then barge-in over a spoken answer; a different
      voice must not interrupt (logcat "barge-in voice check" lines).
- [ ] Wake word in one breath, with pauses, false triggers; the two timing log lines.
- [ ] Voice keyboard cold in a blank Messages draft (bare `sms:`), talking straight away.
- [ ] Background noise up to breaking; fast and slow speech; self-corrections, numbers, times.
- [ ] Japanese human clips through the interpreter.
- [ ] Person labels "Person (what they said)", then the name once said.

## Next retest (fixes after vc17, not yet checked on the phone)

Results so far: `docs/phone-results-2026-12-01.md`. Silent unless marked.

- Sheets: "total quantity" uses Qty; "what columns are there?"; answer time (was 20–36 s).
- report-60pages.pdf: 60 pages, and how long it takes (was "4 pages" after 157 s).
- Receipt photo + "what's the total on this receipt?" answers from the photo.
- New chat starts with no attachment.
- Forget, then ask about it: says it isn't saved.
- Cold start, ask at once: first `[decide]` time (was 30.9 s) and total; idle main thread s/min (was 4.8).
- Audible: false wake by another voice is not answered; a short bystander line is not labelled "You"; very slow speech (rate −7) wakes and never sticks on "Thinking…".
- Audible: interpreter speaks the first translated sentence before the rest is written (`[interpret] first sentence spoken after` in the log), Japanese included.
- Owner: "Forget my voice", then teach it again (the tests taught it a laptop voice).

## The owner's real use

- [ ] Read the chat history on the owner's phone and list where Sidekick got it wrong (wrong
      tool, wrong answer, slow, crashes); fix each in the repo.

## Checks

- [ ] Speed and memory; heat on 6 threads.
- [ ] Talking over a spoken answer with the owner's own voice.
- [ ] A saved recording plays.
- [ ] Wake word.
- [ ] Japanese spoken by a person (interpreter).
- [ ] Camera on a printed sign.
- [ ] Battery gating.
- [ ] The network unblock (PR 63).
- [ ] The WEB/NO timing.
- [ ] Memory of the new speech models.
- [ ] The follow-up reply pass: its time on the phone (its prompt is now kept, MAX_BASES = 3).
- [ ] Several requests in one sentence: the extra time (estimated 8 to 13 s, not measured).
- [ ] A chat restarted after the app closed: how long its earlier turns take to load back.
- [ ] The mic with a real voice: tap, talk, tap Send; hold, talk, let go; Stop dictating.
- [ ] The voice keyboard typing into another app (Android).
- [ ] iPhone: steps and sleep from Health (1.0.3 adds HealthKit).
- [ ] The new chat behaviour: voice into the text field, photo as an attachment, the action row
      under answers, scrolling, New chat.

## The owner (not Claude)

- [ ] Install German and Japanese voices.
- [ ] The 2-hour battery run.
- [ ] Update the apps from Play and TestFlight.
- [ ] Laptop cleanup (local session).
