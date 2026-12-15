# Retest: the phone's screen is not the camera (fix/screen-route)

Nothing here was tried on a phone. Pixel 5, flagged build (`SIDEKICK_A11Y=1`) with the Read the screen text service on, Listen on.

Phone result on adc888b: asked by voice what is on the phone's screen, the sorter picked `look_now` (the camera). With the assist key and a screenshot attached, the screenshot was read by OCR but the pick was `edit_photo` or `note`.

What changed (15 Dec): when the screen can be read and no camera is open (the live camera or preview; a view kept from an earlier look does not count), the request is sorted "with my phone's own screen readable" and a `look_now` pick becomes `screen_text`. With the live camera open the request names both and the pick stands. The `look_now` line says "not the phone's screen". With an assist screenshot the request says a question about it is `screen_text`, and a pick of `edit_photo` or `note` stands only if the model's check says the message asks for it. The state decides; no word list is used.

1. **[DEVICE: Pixel 5, service on, camera closed]** Say "Hey Sidekick, what is on my phone's screen?" over a message app, then over a web page ("summarise this page"). Pass: `[decide] do:screen_text`, answered from the screen text, no camera opened.
2. **[DEVICE: Pixel 5, service on, after a camera look]** Do a camera look ("what does this sign say?"), close the camera, then ask by voice what the screen shows. Pass: `do:screen_text`, not `look_now`.
3. **[DEVICE: Pixel 5, service on, Live camera on]** Ask "what does the sign say?" (camera) and "what does the message on my screen say?" (screen). Pass: `look_now` for the first, `screen_text` for the second. Write down any that went the other way.
4. **[DEVICE: Pixel 5, assist key]** Open Sidekick with the assist key over an app and ask "what does this say?" and "who is this from?". Pass: `do:screen_text`, answered from the screen's text; no edit, no note.
5. **[DEVICE: Pixel 5, assist key]** Over an app, say "crop this to the top half" and "keep this for later". Pass: the edit and the note still run.
