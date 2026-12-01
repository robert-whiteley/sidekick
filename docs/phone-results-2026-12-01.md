# Phone results, 1 Dec 2026 (Play build vc16, silent retest)

Measured on the owner's Android phone over adb, using a Play install of versionCode 16.
Only the silent items were run. Nothing played a sound.
These are measurements only. No chats, contacts or other personal content are recorded here.

## Fails (sent to the fixing session)

- Files: every picked file fails to read. Tried xlsx, csv and docx. The card says "I couldn't read '…': it may be damaged". This blocks the rest of the file tests.
  - Logcat shows three errors, all ENOENT for the cache copy:
    - `[files] read in pieces failed … java.io.FileNotFoundException: <cache>/attached/… open failed: ENOENT`
    - `[files] whole read failed … ENOENT`
    - `[share] read failed (xlsx) … ENOENT`
  - Suspect `pickAttachment` in `src/engine/shared-doc.ts`: since #145 the copy is named `${at}.${ext}`, and the path that gets read doesn't exist.
- Numbered lists render with empty item text. The text column gets about zero width:
  - The first item wrapped one letter per line. Later items were invisible.
  - It overlaps the messages below it, and it persists after an app restart.
  - `src/ui/Markdown.tsx` is unchanged since 1.0.2, so the cause is probably the build (the first one from the local GitHub-runner pipeline, #154) or a layout dependency.
- Cold start: force-stop, then ask at once. Decide took 31.0 s (`[decide] answer (A) in 31030 ms`). A warm ask and a new chat both took 1.5 s.
- Notes:
  - "Find my note about …" created a new note instead of finding the existing one.
  - "Add … to my note" created a new note instead of adding to it.
- Ask about this: a typed question loses the setting context. The answer was "Please provide the image…". The chip question keeps the context.
- Stop spam: repeated fast taps on Stop still open the file picker. With the keyboard up, Stop sits where the paperclip appears.
- Idle CPU in front, keyboard hidden: 8.1 s/min (it was 6.1).
  - gfxinfo shows 0 frames in that minute, so it isn't redraw.
  - Per thread: main thread 4.8 s/min, USBMonitor 0.2, JS 0.14.
  - Earlier logs show repeated `mel_filterbank.cc Missing 10 bands` warnings from the native audio front end. Audio processing may be running while idle.

## Minor

- The Approve card stays after the same setting is switched on by hand. No code dismisses the `approve:<id>` card.
- After deleting an event, the old add card's "Open in Calendar" stays.
- An unanswered "Count your steps?" dialog makes the ask time out after about 2 min with "took too long".
- Ask about this: the keyboard doesn't open by itself. The Storage chip answer is generic and guesses ("likely").
- Forget works, but the recall reply reads "I do not have access to your personal information".

## OK

- Picked files show their real name and type ("Spreadsheet · sales-normal.xlsx").
- Notes:
  - Make works and shows an Open chip.
  - Delete names the notes with a count ("Delete 2"), then "Deleted 2 notes".
  - Memory has a Notes tab.
  - "Where notes go" lists only Sidekick and Keep Notes.
- Shopping list: three items are added, the read-back is exact, and a missing item is reported as missing.
- Forget: a confirm card, recall fails in a new chat, and the fact is gone from Memory.
- A reminder can be deleted by name, after a confirm card.
- A routine shows a Set up card.
- New chat starts clean.
- Steps: the in-app dialog appears once per ask. Not now and Back both give an honest reply.
- Asking twice gives only one Approve card.
- Ask about this: the hint and chip show, Enter sends, and the bubble shows only the question.
- Off the record: the banner shows, the code is recalled in the same chat, and nothing is saved.
- Contacts: the editor opens. Closing it gives "closed without saving".
- Calendar:
  - "3pm for 30 minutes" is saved as 15:00–15:30, and the reply matches.
  - Delete has a confirm card, and the Open button goes.
- The offline research reply mentions the Online switch.
- At 1.5× font the icons are fine.
- A theme switch keeps the chat at the latest message.
- All switches are labelled.
- "About 100 words" gave 99. 3 cups of flour ≈ 380 g.

## Still missing (known)

- "29 Feb 2025" still gets "was a Thursday".
- "What routines do I have?" goes to the to-do list.

## Not done

- The audible block, which waits for the owner's approval.
- Camera sign test (needs a person to hold the sign).
- The remaining file tests, blocked by the read failure.
