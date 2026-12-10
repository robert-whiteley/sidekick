# Retest: two photos, follow-ups about a photo, and voice chat that listens while it speaks (voice-images-1210)

Owner's build 32 findings. **[EMU]** rows run in the emulator flow `two_photos`; **[DEVICE]** rows need the phone (microphone, speaker, echo).

## 1. Two photos and a matter of taste

1. **[EMU]** Attach two photos in one message and ask "Which of these two images is nicer for me to post online, do you think?" Pass: an opinion with reasons about the pictures, never "I cannot determine".
2. **[EMU]** Then "List the action points." Pass: no bare "Stopped".
3. **[EMU]** Then "Tell me what is in each of them because I don't believe that you're actually looking at them." Pass: each photo described, no "Okay, I didn't do that.", nothing invented.
4. **[DEVICE: camera photos]** Two real photos (a skyline, a landmark). Ask which is nicer, then "For the two images I gave you, which one do you think is nicer?" Pass: the same pictures are judged, with real reasons. The log shows `[read]`-free answers (the pictures were shown again).
5. **[DEVICE: camera photo]** One photo of coats on a door. "How many coats are there here?" then "Is there a red one, and if not, what colours are they?" Pass: answered from that photo; the log says `[chat] a reply about the picture just shown: no recall`; no old photo appears in the chat.

## 2. Voice chat

1. **[DEVICE: microphone and speaker]** Open voice chat, say a short question. Pass: the log line `[voice] line heard to first word N ms`; the answer starts within about 3 s on a Pixel 5 for a short turn (before: about 10 s).
2. **[DEVICE: microphone and speaker]** "Didn't catch that" never shows before an answer to a question that was heard.
3. **[DEVICE]** Only one status line shows ("Voice chat: listening" / "thinking" / "speaking"); no "Listening 0:12" line, no Stop chat text button, no toast at the top when it starts. The round button turns to Stop and ends the chat.
4. **[DEVICE: microphone and speaker]** Talk over the answer. Pass: the voice stops at once, the new line is answered next, the interrupted answer is in the chat history marked as cut off (ask "what were you saying?").
5. **[DEVICE: microphone and speaker]** Speak while it is thinking. Pass: the line shows as queued and is answered after the current answer; nothing is lost.
6. **[DEVICE: speaker volume high]** Sidekick does not answer its own voice (echo canceller `mic input: call (platform echo canceller on)` in logcat `SidekickMic`).
7. **[DEVICE: microphone]** Leave voice chat silent for 2 minutes. Pass: it ends with "Voice chat ended: I heard nothing."
