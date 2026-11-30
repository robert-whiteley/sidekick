# Phone results, 30 Nov 2026 (Play builds vc12, vc13)

Measured on the owner's Android phone over adb, using Play installs (`adb install -r -i com.android.vending`).
These are measurements only. No chats, contacts or other personal content are recorded here.

## Fails (sent to the fixing session)

- Barge-in by the owner's voice: similarity 0.40–0.51, below 0.55. The wake word does barge in.
- Dates: "29 Feb 2025" got "was a Thursday" (that date doesn't exist). A flour cups conversion was refused.
- Shopping list: adding several items saves only one. Read-back and remove both get it wrong.
- Forgetting a memory: the fact stays in Memory › About you.
- "Delete my reminder" goes to delete_event instead.
- A routine ("every weekday at 8am") was not created.
- New chat carries over the old chat's notes and cards.
- Hold-to-ask:
  - The input is hidden under the keyboard.
  - The prefilled text gets replaced.
  - The internal key "(keep_video)" is shown.
- Contacts add claims "Contacts app is open" when nothing opened. The cause: `presentFormAsync` is not awaited and its error is swallowed.
- Calendar add:
  - The event is added at once while the reply says "Tap Add".
  - "30 minutes" became 1 hour.
- Stop spam: after the first Stop, the next taps hit the paperclip in the same spot and open the file picker.

## Minor

- A reminder took 55.7 s to decide.
- Brightness text is missing "to".
- A stale Approve card stays, and permission cards stack.
- Offline "search the web" reply doesn't mention the Online switch.
- Stale "Open …" chip stays after a delete.
- Icons clipped at 1.5× font.
- Switching the theme scrolls the chat away from the latest message.
- Unlabeled Switch in Settings › Assistant.

## OK

- Long 1,544-character input answered (decide 9.2 s).
- Rapid Send ×5 gave one ask.
- Offline answers were fine.
- Calendar read-back and delete worked.
- Remember and recall worked.
- Off the record worked.
- Timer works, and "Stop the timer" stops it.
- Weather offline, then going Online, carries on by itself.
- Forget-voice dialog worked.
- Listen panel hides when Listen is off.
- Rotation stays portrait by design.
- Idle CPU: 6.1 s/min in front, 0.35 s/min in the background. The caret blink is the only redraw.

## Not done

- vc14 retests.
- The audible block, which waits for the owner's approval.
- Camera sign test (needs a person to hold the sign).
- TalkBack on.
- First-run flow (needs a data clear).
- Low storage.
- Smart home.
