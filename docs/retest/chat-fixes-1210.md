# Retest: chat fixes from the owner's build 32 phone test (12 Dec)

Everything here has a unit or component test (named in docs/requirements.yml); the rows marked
**[DEVICE]** need a person with the phone, because they are about how it looks and feels or about
the microphone. Rows marked **[EMU]** run on the emulator (`Emu-Flows: chat screens tasks qol files`).

## 1. Earlier conversation stays put

1. **[DEVICE: Pixel, a chat older than 4 hours]** Open Sidekick after a pause (empty screen with "Earlier conversation"). Tap "Earlier conversation". Pass: nothing on screen moves; the earlier messages are above; scroll up yourself to read them. Fail: the chat jumps to some old message.
2. **[DEVICE: Pixel]** Pull down at the top of a long chat. Pass: older messages are added above and what you were reading stays where it is.

## 2. Send now

1. **[EMU]** While an answer is being written, send a second and a third message. Press "Send now" on the third. Pass: the answer stops with what it wrote, the third is answered next, then the second; no text is lost or replaced.
2. **[EMU]** Type half a message, then press Edit on a queued one. Pass: the box holds the queued words and then your half message.

## 3. Composer

1. **[DEVICE: Pixel]** Pass: the text field is on its own full-width row. Under it: camera and paperclip on the left; mic, voice chat (and Send when there are words) on the right.

## 4. Speaker toggle

1. **[DEVICE: Pixel, spoken answers on]** Ask something so the answer is read aloud. While it speaks, tap that message's speaker (or the header speaker). Pass: the voice stops and nothing else happens: no "Listening…", no mic dot. Wait 10 s; still nothing.
2. **[DEVICE: Pixel]** Same with voice chat on. Pass: stopped, and it does not listen again until you tap the mic.
3. **[DEVICE: Pixel]** Talk over an answer. Pass: it still stops and listens to you (that is the barge-in, unchanged).

## 5 and 6. The user's own photos

1. **[DEVICE: Pixel]** Take a photo with the camera button and ask "what is this?". Pass: the photo bubble has no Share, Save to Pictures or Other folder. Ask a follow-up ("what colour is it?"). Pass: the answer does not show the photo again.
2. **[EMU]** Ask for a photo from memory ("show me my last photo"). Pass: it is shown, with its actions.

## 7 and 14. The task element

1. **[DEVICE: Pixel]** Ask "Work out 18% of 64 and text the answer to Sam". Pass: the handoff line has one small element beside it: first "Task" with a spinner, then "Task: <short name>" with the steps done, then the same element with a tick. No "See the task" button and no second tick line. Tapping it opens the Tasks page.
2. **[EMU]** Pass: the name is never the first words of what you typed.

## 8. Header

1. **[DEVICE: Pixel]** Pass: Off the record, then the Online pill to its right; the pill is wide with larger text and as tall as the buttons.

## 9. Off the record

1. **[DEVICE: Pixel]** Tap Off the record. Pass: an empty, violet-tinted screen with a banner "Off the record: not saved, and gone when you leave" and the field says "Ask off the record". Ask something that needs an earlier answer ("what did I just ask?"): it knows the main chat. There is no Leave button anywhere.
2. **[DEVICE: Pixel]** Tap the Off the record button again. Pass: the main chat is back; nothing from the off-the-record chat is in the chat, in Memory or in the timeline.

## 10. Confirmations

1. **[DEVICE: Pixel, a research task running]** Tap the Online pill. Pass: "Online tasks are still running. Go offline and stop them?" with Cancel and Go offline. Cancel leaves it as it was.
2. **[EMU]** With nothing running, tap Online. Pass: it switches with no question.
3. **[DEVICE: Pixel]** Leave Off the record while an answer is being written, leave voice chat mid-answer, and turn Context off while a recording is saved. Pass: each asks first.
4. **[EMU]** Memory > delete a memory, a fact, a place, an activity row. Pass: each asks "Delete …?".

## 11 and 15. Tasks page

1. **[EMU]** Open Tasks with a few finished and one running. Pass: no Remove button, no "Ask Sidekick" field at the bottom; oldest at the top, the running group last, and the page opens scrolled to the bottom.

## 13. Storage

1. **[DEVICE: Pixel, Seeing on for a while]** Settings > Storage. Pass: three separate lines, each with a count and a size: Video recordings, Camera timeline frames, Photos taken or sent.

## 16 to 19. Messages, photos and menus

1. **[DEVICE: Pixel]** Long-press an answer, then an own message. Pass: no menu opens; the words select with system handles and the system Copy menu. The row under an answer has copy, read aloud and share; own bubbles have no row.
2. **[DEVICE: Pixel]** Send three photos in one message. Pass: one grouped strip of square thumbnails (no black bars), no "3 photos" chip; tap one: full screen, swipe between them.
3. **[DEVICE: Pixel]** Attach a file or a screenshot. Pass: no Summarise or other suggestion chips; nothing says Save to Pictures or Other folder anywhere.

## 20. Off the record divider

1. **[DEVICE: Pixel]** Turn Off the record on. Pass: a divider reading "Off the record · time" with the crossed-eye icon, the same icon as the header button.

## 22 and 23. Header spacing and recalled photos

1. **[DEVICE: Pixel]** Scroll a long chat under the top bar. Pass: the bar has its own solid background and a thin divider; its buttons never touch text.
2. **[DEVICE: Pixel]** Ask for a photo from memory. Pass: one time label with a single more (three dots) button; Share, Not this one and Delete this moment are inside it; no wrapping row of text buttons.
