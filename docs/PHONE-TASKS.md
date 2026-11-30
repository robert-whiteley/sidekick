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

## The owner's real use

- [ ] Read the chat history on the owner's phone and list where Sidekick got it wrong (wrong
      tool, wrong answer, slow, crashes); fix each in the repo.

## Checks

- [ ] Speed and memory; heat on 6 threads.
- [x] Talking over a spoken answer with the owner's own voice. (30 Nov, vc13: FAILS, owner-voice
      similarity 0.40–0.51 over the playing answer, below SAME_VOICE 0.55; the wake word does barge in.
      Retest with PR 148.)
- [ ] A saved recording plays.
- [x] Wake word. (30 Nov, vc13: one breath 3/4, with a pause 2/2; answer 7.0–11.9 s after speech
      ends; 0 false triggers in 5 quiet minutes.)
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
- [x] The voice keyboard typing into another app (Android). (30 Nov: warm, text lands 2.4–3.8 s after
      speech; cold start "Getting ready" ~12 s and speech said then is lost. Retest the vc14 buffering.)
- [ ] iPhone: steps and sleep from Health (1.0.3 adds HealthKit).
- [ ] The new chat behaviour: voice into the text field, photo as an attachment, the action row
      under answers, scrolling, New chat.

## The owner (not Claude)

- [ ] Install German and Japanese voices.
- [ ] The 2-hour battery run.
- [ ] Update the apps from Play and TestFlight.
- [ ] Laptop cleanup (local session).
