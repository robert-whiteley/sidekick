# Phone session tasks

Work that needs the owner's phone: a local session on the laptop with adb. Test the live store
build installed from Play or TestFlight, not a dev build, so the phone runs what every user runs.
Tick items off here as they are done.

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
- [ ] The follow-up reply pass: its time on the phone (its short prompt is read fresh each time).
- [ ] The new chat behaviour: voice into the text field, photo as an attachment, the action row
      under answers, scrolling, New chat.

## The owner (not Claude)

- [ ] Install German and Japanese voices.
- [ ] The 2-hour battery run.
- [ ] Update the apps from Play and TestFlight.
- [ ] Laptop cleanup (local session).
