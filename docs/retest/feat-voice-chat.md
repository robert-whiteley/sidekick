# Phone retest: voice chat and the camera in it (branch `claude/menu-cleanup`)

Voice chat is the waveform button beside the mic (bottom right). It listens until you pause, asks
through the same path as the mic, speaks the answer and listens again; the mic stays open while
the reply is thought and spoken, so talking over it cuts it off (two words or more). The camera
toggle in its bar is the live camera (Context, Seeing). Nothing here is on the network. In the
app's log, lines tagged `[voice-chat]`, `[ask]` and `[listen]` show what happened.

1. **[EMU]** Tap the voice chat button: the bar shows "Voice chat: listening" with Stop and a camera
   switch; Stop ends it and the mic closes.
2. **[DEVICE: latency and turn-taking on the Pixel 5]** Say a short question, pause. Pass: the pause
   ends your turn within about 4 s, the answer is spoken, and "Voice chat: listening" returns after
   it. Note the time from the end of your words to the first spoken word.
3. **[DEVICE: barge-in, echo]** While a long answer is spoken, say "wait, stop" over it. Pass: the
   voice stops within about a second and your words are asked next. Then, with the answer spoken
   from the phone's speaker and you silent, Pass: it is NOT cut off by its own voice (echo). If it
   is, note whether headphones fix it; the cut-in then needs echo cancellation (or headphones only).
4. **[DEVICE: the camera in a conversation]** Switch the camera on in the voice chat bar, point the
   phone at an object and ask "what am I looking at?". Pass: the answer names the object from the
   newest frames. Switch it off: the next such question says it cannot see.
5. **[DEVICE: two silent turns]** Start voice chat and say nothing. Pass: after two empty turns the
   chat ends with "Voice chat ended: I heard nothing." and the mic is off.
