# Retest: what "this", "him" and "her" mean (fix/screen-context-1215)

Nothing here was tried on a phone. Pixel 5, flagged build (`SIDEKICK_A11Y=1`) with Read the screen text on where a row says so. Use your own wording; the rows give the kind of request, not the words to say.

Phone results this fixes (docs/LOCAL-RUN-1215.md, 15 Dec): a request to wipe what Sidekick remembers read the keep period out; a message to "him" in a fresh chat asked "Which Sam…?"; asked aloud what the screen showed, the camera's tool answered; over the assist key, "who is this from?" went to the contacts, "crop this" switched the camera on, "keep this for later" got a plain answer; "read my screen out loud" was refused; "summarise this" made an event card titled with words from the middle of a sentence.

What changed: the app's state decides, never the words.

- A screenshot from the assist key (or one shared in) is what "this" means: the camera's tools are not offered with it, a look at what the camera sees now picked for it is read from the screen, the camera switch picked for it is an edit of it, and a pick of any other tool but the screen's and a picture's is checked once with "this is the screen" said (the same one check a request without a photo gets); not asked for, it is read from the screen.
- With the screen readable and no camera open, the camera's now tool is the screen, also in a reply to the last exchange. The request line says reading it out is the screen's.
- A recipient that neither the request nor the chat the arguments were written from (the exchange before it, the recent list) names is asked about ("Who do you mean?"), also when a contact has that name.
- The settings tool's line says keep periods from deletes; the screen tool's says extract is only for pulling things out, a summary is answer; an event made from a date in running text is titled "Event from my screen", not with words from the sentence.

1. **[DEVICE: Pixel 5]** Start a new chat. Ask Sidekick to erase everything it remembers about you, in your own words (not "delete everything"). Pass: the "Delete everything? … type DELETE" sheet (cancel it), not a keep period. Then ask how long it keeps memories. Pass: the keep period is read out.
2. **[DEVICE: Pixel 5]** In a new chat, ask to text "her" something, with no person said before. Pass: "Who do you mean?", no contact named. Then ask about a contact by name (two contacts sharing a first name if you have them), and in the next message ask to text "him". Pass: that contact (or the "Which …?" choice between the two), not "Who do you mean?".
3. **[DEVICE: Pixel 5, service on, Hearing on, camera closed]** Over a web page, say "Hey Sidekick" and ask what is on the phone's screen; then ask a plain question first and the screen question right after it. Pass: both `[decide] do:screen_text`, nothing about the camera.
4. **[DEVICE: Pixel 5, service on]** Over a web page, ask (typed or spoken) to read the screen out loud. Pass: `do:screen_text`, the reader starts with Pause / Next / Stop.
5. **[DEVICE: Pixel 5, assist key]** Over a message from someone, ask who sent it, then ask to crop it to a part, then to keep it for later. Pass: `screen_text` (answered from the screen), `edit_photo` (never `camera`, Seeing stays off), `note` (a save card). Try one of them in another language.
6. **[DEVICE: Pixel 5, assist key]** Over a long article with a date in its text, ask for a summary. Pass: `screen_text args do=answer` and a summary, no event card. Then ask to pull out the dates. Pass: an event card titled "Event from my screen" (or a short label from a line of its own), never words from the middle of a sentence; cancel it.
