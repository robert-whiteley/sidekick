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
