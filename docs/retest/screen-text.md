# Retest: reading the screen text (claude/screen-text-1213)

The Accessibility service that reads the text on the screen (ADR 15), tested here only as logic (jest), the guard rails and, on the emulator, the `screen_text` flow. Everything below needs a flagged build (`SIDEKICK_A11Y=1`, `docs/RELEASE.md`) on a real phone. Nothing was tried on one.

## Turning it on

1. **[DEVICE: a Pixel, flagged build]** Settings → Read the screen text → Turn on. Pass: its own full screen with the disclosure; **Back** closes it and the switch stays off; pressing Home with it open also leaves it off; **Not now** leaves it off; only **Agree and continue** moves on to "Turn it on in Android". Then Open Android settings, switch Sidekick on, confirm Android's warning; back in Sidekick the page says it is on and a persistent "Sidekick can read the screen" notification with Pause appears.
2. **[DEVICE: a Pixel with Advanced Protection on]** Pass: the page says Android blocks it and the assist path still answers "what's on my screen?".

## Asking

3. **[DEVICE: a Pixel, service on]** Over a message app, a web page and an email: ask "what's on my screen?", "summarise this" and "translate this". Pass: answered from that app's text, on the phone; with the service off the same question falls back to the assist screenshot.
4. **[DEVICE: a Pixel]** Pull down the quick settings and add "Read my screen"; tap it over an app. Pass: Sidekick opens with the answer. Widget: the Screen button reads the app under the home screen (the launcher when on the home screen: use the tile over an app).
5. **[DEVICE: a Pixel]** Over a text with a date, an address, a tracking number and a phone number: ask "what should I add to my calendar?" and "pull out the details". Pass: an event card for the date (nothing is created until Approve), tappable links for the tracking number, phone and address; tapping opens the app, nothing opens by itself.
6. **[DEVICE: a Pixel with the Sidekick keyboard on]** Over a message: "draft a reply saying yes at 7". Pass: the draft is on the clipboard, a Share link is offered, and in the Sidekick keyboard an "Insert reply" chip appears; nothing is typed until it is tapped.
7. **[DEVICE: a Pixel]** "Read my screen out loud". Pass: reads in chunks with Pause, Back and Next, and Stop; muting stops it.

## Never read

8. **[DEVICE: a Pixel]** Open a password field, a banking app and a password manager and ask "what's on my screen?". Pass: answered as nothing readable; password fields are never in the text; adding an app in Settings → Excluded apps makes it the same.
9. **[DEVICE: a Pixel]** Pause 15 minutes from the notification. Pass: asking says it is paused; Resume works.

## Screen memory

10. **[DEVICE: a Pixel, service on]** Turn on "Remember what I see on screen": its own second disclosure (Back is not consent). Read a message in another app, wait a minute, then ask "what was that message about?" and "what did Sam say about the book?". Pass: both find it, the first ranking the latest screen first (one timeline, no separate buffer); it shows in Memory with the Screen label.
11. **[DEVICE: a Pixel]** Settings → Include in backups off (default): Export everything and a Drive backup contain no screen rows; Delete all screen memories empties it; after 7 days (set the keep time to 1 day) they are pruned; Delete everything also clears the pending file.
12. **[DEVICE: a Pixel]** Battery: leave screen memory on for a day. Pass: Settings → Battery shows no unusual Sidekick use; nothing is read with the screen off or locked.

## Emulator (CI)

The `screen_text` flow (`-f flows=screen_text`) turns the service on as the owner would, opens Android's About page and reads it with the tile: shots `screen_text_*`.
