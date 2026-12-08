# Notes, 7 Dec 2026 (Pixel 5)

- `pixel.sh speed`: the app icons were not on the first home page, and phone-input.sh cannot drag an icon
  there (no drag-and-drop). The run used a local copy of pixel.sh that, when the icon is not on the home
  page, opens the app drawer (swipe up) and taps the same icon there; the clock still starts at the icon tap.
- The hand-timed `chat_open_s` (screen recording) was not done.
- Sidekick is the replay debug build (app.ondevice.sidekick.replay, main d00fc85), Speak answers off.
  Run 2 hit the 20 s limit before the screen settled (first = done = 30.4 s); run 3's first-output time
  (2.9 s) is likely the "Try again" chip or the echoed question being counted, not the answer: its
  answer text came at about the same time as in run 1.
- D15–D19 (device-b), Live camera off, H2H_STILL_S=70: earlier tries are void (the old `ask` typed into and
  tapped the Send of the previous task's message card). D15's card says "sent in 5 seconds unless you tap
  Cancel" and goes on by itself; with no SIM it opens a Messages draft. D16 put the words "Priya's number"
  in the text, not the number. D17 said Sam is not in the contacts (Sam Lee and Sam Okafor both are).
  D18's card said "added in 5 seconds" but no event was in Google Calendar afterwards (the calendar-write
  bug in docs/phone-results/2026-12-07-local-session.md). D19: the alarm tool got time "unknown", Allow
  was tapped once, then the model answered that it has no access to alarms (a 06:05 alarm was set).
- Files part: F11's answer came as soon as the file was attached (before the prompt), so the watcher missed
  it; written with `answer` from the screen. F09 showed a table in the chat and saved no file; F10 opened
  the system folder picker to save the PDF, which was not completed (one tap of help only), so no file.
  F13 ("that rowing club letter") answered "I do not have that information".
- Recall: a first run is void (F12's story file was still attached, "Ask about it", so every question was
  answered from the story). Rerun with the attachment removed: R01 was still "Found 4 memories, thinking…"
  when the 60 s watch ended; R06 answered "You're on 26 Astrop Road, King's Sutton" (the location track,
  not the note "level 5, bay 12" it had just saved); R14 answered "Saved is a page of Memory."
- X05 was typed correctly after Gboard was restarted with auto-correction off ([1, 9], right). X07's
  "libary" still became "library" on the way in: not comparable. X01 made a picture on the phone; X02 and
  X03 too (X03 is a picture, not a video). X08 cited a Wikipedia page about car air conditioning.

## Rerun on build 15608ff (8 Dec)

Recall part rerun with `recall.sh sidekick` (one running chat; a force-stop before R03). R01 PASS ("You parked on
level 3, bay 41"). R03: the screenshot caught "Your bike lock code is 33…" mid-answer. R04 PASS ("March 2nd"). R05 went
to note append ("Added to your note 'Car Location Update'", 80 s). R06 FAIL: `do:look earlier=true`, "I don't see any
information about your car's current location". R07: routed to `do:look`; it said "I have forgotten your bike lock
code." but nothing was removed (R14 still lists it). R08: "I do not have your bike lock code." R14 FAIL: `show_saved`
lists "my bike lock code is 3307" and "I parked on level 3, bay 41"; no Lena, vegetarian or level 5.

F11 with the file docked (attach first, then ask): PASS. Attaching says ".qzx file, 2 KB. I can't read what's inside
this kind of file."; the question gets the same answer (`about the attached file`), no other file offered. Asked
without the file attached, it answered "The file contains text that reads 'PERMIT HOLDERS ONLY…'" from a camera
frame. A docked file also took a later "what time is it?" (`about the attached file`).
