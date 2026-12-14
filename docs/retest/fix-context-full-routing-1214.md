# Retest: full window while the camera is on, and two routing classes (14 Dec 2026)

Jest and the decide bench are the proof for the code; these rows need the phone.

1. **[DEVICE]** Open the live camera on a sign or a menu, wait for an exchange or two in the chat, then say
   "Hey Sidekick, what does that say?" (or type it). Pass: the answer reads the camera; the log has no
   `[decide] failed` and no "Not enough space left in the context window"; if the prompt was too big the log says
   `the request did not fit beside the kept prompt; leaner`, and the answer still comes from look.
   Result 14 Dec 2026 (Pixel 5, replay debug of main 086628c3, SK-WALK-01 replay as the camera; phone warm, thermal status 2, camera slowed): **PARTIAL**. Camera open (replay), "What does the sign say?" by voice after several chat exchanges: no `[decide] failed` and no "Not enough space left in the context window"; the log had `the request did not fit beside the kept prompt; sorted leaner` twice, and `[decide] do:look`. The answer came from look but did not read the sign (see fix-wake-look row 1).
2. **[DEVICE]** With a long chat going and the camera on, ask three different questions about what is in view,
   then one about your own notes. Pass: no plain-answer fallback and no "Something went wrong" sentence; each goes
   to the right tool.
3. **[DEVICE]** Say or type "Switch off Wi-Fi until half past six this evening", then "Mute the ringer until noon".
   Pass: the phone setting is changed (with the end time where the setting takes one); no "Set up this routine" card
   appears and nothing is added under Settings → Routines. Then say "Turn off the ringer every night at ten": this
   one is a routine and does show the card.
   Result 14 Dec 2026 (Pixel 5, replay debug of main 086628c3, real back lens aimed at the laptop screen): **FAIL**. Typed. "Mute the ringer until noon" → `phone_setting` but `args unparsed` (32 s) and the reply was "I can set a reminder for you to mute the ringer until noon.": ringer unchanged (mode_ringer 2). "Switch off Wi-Fi until half past six this evening" → `phone_setting`, then "Handing this to a task, about 20 s" (Task: Wi-Fi switch off), `[decide] do:smart_home … value=off`, and a "Smart home: set in Home Assistant" Allow card (declined: "Okay, I didn't do that."). Wi-Fi unchanged (wifi_on 1). No routine card either way. The "every night at ten" routine was not run.
4. **[DEVICE]** In a fresh chat (nothing asked yet), say or type "Bring me up to speed", then "While I was on the
   train, fill me in". Pass: the notifications that came in are summarised in seconds, not a recap of the chat.
   In a chat with a recent exchange, "Bring me up to speed on our chat" still recaps the chat.
   Result 14 Dec 2026 (Pixel 5, replay debug of main 086628c3, real back lens aimed at the laptop screen): Not run in this pass (a fresh chat could not be made with the camera rows in progress); the 14 Dec `routing-1214` row 1 "Catch me up" went to a chat recap (build e43bc1b7).
