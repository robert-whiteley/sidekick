# Phone results, 1 Dec 2026 (Play build vc16, silent retest and audible block)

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

- Japanese human clips through the interpreter (blocked, see Audible).
- Camera sign test (needs a person to hold the sign).
- The remaining file tests, blocked by the read failure.

## Audible

Played through the laptop speakers next to the phone with Windows voices: Zira stands in for the owner, and David is another person. Noise is looped white noise at four levels (0.05, 0.15, 0.4, 1). Before the block, Forget my voice was used, and the owner's voice was taught again from Zira's wake-word asks. **The owner needs to use Forget my voice again so it learns their real voice.**

### Fails

- Overheard speech is answered after a false wake (Instructions only on, owner known).
  - 8 near-miss phrases in David's voice gave 1 wake, on "Hey sidekicks are useful in films". That alone is acceptable.
  - After it, David's next lines were answered as questions: a weather line went to `do:weather`, "Okay Google, set a timer" went to `do:timer` ("minutes missing", replied "Said a timer"; no timer was made), and a third line was answered too.
  - The follow-up lines weren't the owner's voice, but they were still taken as asks.
- Noise breaks the wake word at level 0.4. Answers at 0.05: 2/2, 0.15: 2/2, 0.4: 0/3, 1: 0/2.
  - At 0.4 the log shows `[voice] clip sims (of 3): 1*=0.54` without "owner clip", so the wake word wasn't spotted and nothing was asked. At 1 there is no voice line at all.
  - One run at 0.05 decided in 26.3 s (`[decide] answer (B) in 26255 ms`); the others took 3.1–3.2 s.
  - `SidekickSpeech: speech-to-text loaded again in 5462 ms` shows up during runs, so the model is reloaded between asks.
- Overlap: the owner's wake word and question with another voice talking over it: 0/3 answered.
  - `[voice] clip sims (of 3): 3=0.80 1*=0.22`: the clip is matched to the other voice and no wake word is heard.
  - The other voice was saved as a person, labelled "Person (talked about football results)". Labels work.
- Very slow speech (rate −7) splits into two asks. The wake word was heard as "A side kick." and answered with what Sidekick is (`do:help`), then "is the capital of Australia" was answered on its own.
- Dates: "What day of the week is the 25th of December 2026?" got "Thursday". It is a Friday.
- Interpreter by voice or text:
  - "Open the interpreter, Japanese and English" asked "Which language does the other person speak?"
  - The answer "Japanese" then went to `do:translate` ("Please provide the text…") instead of opening the interpreter.
  - "Open the interpreter for Japanese" works.
- Japanese clips not run: the Japanese speech model (656 MB) refuses to download with "Not enough space for this download: free up 20 MB". The phone has 11 GB free, but that's under Sidekick's storage reserve (`guardDownload` in `src/engine/storage-guard.ts`). Getting it in needs a lower reserve or more free space, which is the owner's call.
- Barge-in follow-up: the first barge-in's follow-up question wasn't answered (the second one was, decide 3.15 s). The barged question is labelled "Someone" in the chat, not "You".
- Research answers are slow to speak: "voice after" 28–38 s, text 42–52 s.

### OK

- Barge-in with the owner's voice over a spoken answer: similarity 0.51 and 0.39, barge-in both times (threshold 0.30). Another voice: 0.03 and 0.03, no barge-in.
- Wake word then "what time is it": 7/7 answered (pause 0, 0.7 s and 1.5 s). The answer starts 5.6–6.5 s after speech ends: decide 3.1–3.7 s, voice after about 5.7 s. The "wake word heard" log line is missing in some runs that were answered.
- Fast speech: rate 3 2/2, rate 5 1/2. Slow speech: rate −4 2/2. All answered "Canberra", decide 3.1–3.4 s.
- Natural speech with fillers and self-corrections, 3/4 right (the 4th is the date fail above):
  - "what's, um, twelve times, no wait, fifteen times four": "sixty".
  - Minutes between 7:45 and 9:20: 95.
  - "convert, uh, three and a half miles to kilometres": 5.63 km.
  - Ask to answer is 7.7–9.6 s, decide 3.3–5.3 s.
- Voice keyboard cold start in a blank message draft: speech said right after the first Talk tap was typed. A repeat timed run was inconclusive.

### After the block

- Memory: the test voice's person entry was deleted. "You" and one older named person (not known to be from tests) were kept.
- Listen is off, font 1.0, dark mode, and the default keyboard is back with the Sidekick keyboard disabled again (it wasn't enabled before).

## vc17 retest

Play install of vc17 (run 46733403893). Measurements only; no personal content. Bystanders were talking during the voice part, so some results are noisy.

### Fails

- Cold start, ask at once: decide 30.9 s, answer 41 s after sending, 52.7 s from launch. Unchanged.
- Idle CPU in front: process 5.3 s/min (was 8.1), but the main thread is still 4.8 s/min with 0 frames drawn.
- Sheets:
  - "Total quantity" summed the Amount column, not Qty.
  - "What columns does it have?" got "couldn't work that out".
  - Sheet answers take 20–36 s.
- report-60pages.pdf: "4 pages" (it has 60), after 157 s.
- An attached receipt image plus "total on this receipt" went to `do:find_on_phone`.
- New chat keeps the old attachment, and unrelated questions are answered from it.
- Forget, then recall: the fact is gone from Memory, but the reply is still "I do not have access to your personal information…" rather than saying it was forgotten.
- False wake by another voice ("Hey sidekicks are useful in films…", David): taken as a question and answered (decide 1.7 s).
- Follow-ups from non-owner voices: the test voice's two follow-ups were ignored ("not the owner's voice (similarity 0.09 / 0.03)"). But a two-word bystander line was labelled "You" and answered as a follow-up.
- Very slow speech (rate −7), "Hey Sidekick … what is seven times eight": no wake in 2 of 3 runs. On the 3rd the question was ready 4.5 s after the speech ended, then stayed on "Thinking…" for more than 2 minutes with no `[decide]`. Stop cleared it.
- Japanese: 1 of 8 clips (a short 21-character sentence) came out as "うん" twice.

### Minor

- The attachment card is oversized.
- The notes find reply has no text.
- The Storage chip took 21.5 s, and its sheet showed the previous setting's question and answer.
- Interpreter: the first Japanese turn took 19.6 s to transcribe. The later ones took 1.5–2.6 s, with translation in 5–9 s.
- The barged-in line is shown as "not saved" in the conversation panel.

### OK

- An ask 40 s after start: 3.0 s.
- Files read correctly: xlsx, csv (total 2024.82), docx, invoice PDF, scanned PDF, m4a. Broken and empty files are named in the error. "Add a column" works.
- Numbered lists render.
- Notes find and add-to work, with no duplicate made.
- "Ask about this": the keyboard opens, and a typed question keeps the setting.
- The Approve card goes away after a manual switch-on. "Open in Calendar" is hidden after a delete.
- Steps dialog left unanswered: an honest reply at 54 s.
- Stop spam: the file picker didn't open.
- Dates: 25 Dec 2026 is a Friday. 29 Feb 2025 "is not a leap year".
- Typed "Open the interpreter, Japanese and English" opens English ⇄ Japanese directly (decide 3.0 s). No question is asked.
- The Japanese model downloaded without lowering the storage reserve.
- Japanese FLEURS clips: overall CER 0.19 over 8 clips. Per clip: 0.00, 0.04, 0.11, 0.12, 0.12, 0.17, 0.37, 0.95 (the 0.95 is the "うん" clip above). The median is 0.12.
- STT is not reloaded between voice asks: no "loaded again" over 6 asks. It was reloaded once, after the interpreter (5.7 s).
- Barge-in by the owner's voice: similarity 0.37, barge-in. The barged question ("What is 2 plus 2?") was answered (decide 3.1 s) and labelled "You".

### After the retest

- "Okay Google, set a timer" in the follow-up test woke the phone's own Gemini, which set a 5-minute timer. It was cancelled by voice straight away, and no Clock timer is left.
- Memory: the bystander and test people were deleted, keeping "You" and the one older person. 19 suggested to-dos from overheard speech were dismissed.
- Listen is off, Online is on, font 1.0, dark mode, and the storage reserve was never changed.
- The owner needs to use "Forget my voice" again, because the taught voice is the test voice.
