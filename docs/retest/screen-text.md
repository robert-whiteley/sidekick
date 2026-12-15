# Retest: reading the screen text (claude/screen-text-1213)

The Accessibility service that reads the text on the screen (ADR 15), tested here only as logic (jest), the guard rails and, on the emulator, the `screen_text` flow. Everything below needs a flagged build (`SIDEKICK_A11Y=1`, `docs/RELEASE.md`) on a real phone. Nothing was tried on one.

## Turning it on

1. **[DEVICE: a Pixel, flagged build]** Settings → Read the screen text → Turn on. Pass: its own full screen with the disclosure; **Back** closes it and the switch stays off; pressing Home with it open also leaves it off; **Not now** leaves it off; only **Agree and continue** moves on to "Turn it on in Android". Then Open Android settings, switch Sidekick on, confirm Android's warning; back in Sidekick the page says it is on and a persistent "Sidekick can read the screen" notification with Pause appears.
   Result 15 Dec 2026 (Pixel 5, replay debug of main adc888b3 + SIDEKICK_A11Y=1): **PASS** (service switched on with `settings put secure enabled_accessibility_services app.ondevice.sidekick.replay/dev.sidekick.engine.screen.SidekickScreenService` + `accessibility_enabled 1`; the first A11Y replay APK had no Gradle flag and crashed with ClassNotFoundException on the service, fixed by setting SIDEKICK_A11Y=1 on the Gradle step too, branch claude/replay-a11y-1214). Settings → Read the screen text → Turn on shows its own full-screen disclosure; Back closes it and the page still says Off; Agree and continue → "Turn it on in Android" (Open Android settings / Done); Done → the page says "On. Sidekick reads the text on your screen only when you ask." with Pause 15 minutes / Pause 1 hour / Turn off, and the "Sidekick can read the screen" notification is present. Not run: Home while the disclosure is open, Not now.
2. **[DEVICE: a Pixel with Advanced Protection on]** Pass: the page says Android blocks it and the assist path still answers "what's on my screen?".
   Result 15 Dec 2026 (Pixel 5, replay debug of main adc888b3 + SIDEKICK_A11Y=1): Not run (needs Advanced Protection).

## Asking

3. **[DEVICE: a Pixel, service on]** Over a message app, a web page and an email: ask "what's on my screen?", "summarise this" and "translate this". Pass: answered from that app's text, on the phone; with the service off the same question falls back to the assist screenshot.
   Result 15 Dec 2026 (Pixel 5, replay debug of main adc888b3 + SIDEKICK_A11Y=1): **FAIL**. Over Chrome showing the Wikipedia page "Oak": (a) said "Hey Sidekick, what is on my screen?" → `[decide] do:look_now (look_now)`, answer "The live camera is off, so I can't see anything right now." (b) assist key (`KEYCODE_ASSIST`) → Sidekick opens with "Asking about your screen" and the screenshot, mic listening. Spoken "What is on my screen?" was heard as "So" (first words lost) and answered "So, you are asking for a summary or continuation…"; log `[decide] do:edit_photo (edit_photo)`, `edit_photo args none`, `[ocr] frame 1080x2340, 36 lines, 860 chars, 5904 ms`, `[view] kept 1 pictures (answer)`. Typed "Summarise this" / "What is on my screen?" / "What should I add to my calendar?" after the assist key: the assist mic started its own request from a stray word ("Okay.", "So") → `do:note … note args note do=new`, a "Save to your notes" card (cancelled), and the typed text stayed in the box unsent. Never `screen_text`. Translate not tried.
4. **[DEVICE: a Pixel]** Pull down the quick settings and add "Read my screen"; tap it over an app. Pass: Sidekick opens with the answer. Widget: the Screen button reads the app under the home screen (the launcher when on the home screen: use the tile over an app).
   Result 15 Dec 2026 (Pixel 5, replay debug of main adc888b3 + SIDEKICK_A11Y=1): Not run: needs the quick-settings tile (status bar) or the home-screen widget.
5. **[DEVICE: a Pixel]** Over a text with a date, an address, a tracking number and a phone number: ask "what should I add to my calendar?" and "pull out the details". Pass: an event card for the date (nothing is created until Approve), tappable links for the tracking number, phone and address; tapping opens the app, nothing opens by itself.
   Result 15 Dec 2026 (Pixel 5, replay debug of main adc888b3 + SIDEKICK_A11Y=1): **FAIL / not reached**: no screen with a date, address, tracking number and phone number could be asked about, because every attempt ended in `look_now`, `edit_photo` or `note` (see row 3); a `data:` page could not be opened in Chrome from adb. No event card, no links.
6. **[DEVICE: a Pixel with the Sidekick keyboard on]** Over a message: "draft a reply saying yes at 7". Pass: the draft is on the clipboard, a Share link is offered, and in the Sidekick keyboard an "Insert reply" chip appears; nothing is typed until it is tapped.
   Result 15 Dec 2026 (Pixel 5, replay debug of main adc888b3 + SIDEKICK_A11Y=1): Not run: needs the Sidekick keyboard and a message app.
7. **[DEVICE: a Pixel]** "Read my screen out loud". Pass: reads in chunks with Pause, Back and Next, and Stop; muting stops it.
   Result 15 Dec 2026 (Pixel 5, replay debug of main adc888b3 + SIDEKICK_A11Y=1): Not run: depends on rows 3 and 5 reaching `screen_text`.

## Never read

8. **[DEVICE: a Pixel]** Open a password field, a banking app and a password manager and ask "what's on my screen?". Pass: answered as nothing readable; password fields are never in the text; adding an app in Settings → Excluded apps makes it the same.
   Result 15 Dec 2026 (Pixel 5, replay debug of main adc888b3 + SIDEKICK_A11Y=1): Not run.
9. **[DEVICE: a Pixel]** Pause 15 minutes from the notification. Pass: asking says it is paused; Resume works.
   Result 15 Dec 2026 (Pixel 5, replay debug of main adc888b3 + SIDEKICK_A11Y=1): Not run.

## Screen memory

10. **[DEVICE: a Pixel, service on]** Turn on "Remember what I see on screen": its own second disclosure (Back is not consent). Read a message in another app, wait a minute, then ask "what was that message about?" and "what did Sam say about the book?". Pass: both find it, the first ranking the latest screen first (one timeline, no separate buffer); it shows in Memory with the Screen label.
    Result 15 Dec 2026 (Pixel 5, replay debug of main adc888b3 + SIDEKICK_A11Y=1): Not run: depends on row 3.
11. **[DEVICE: a Pixel]** Settings → Include in backups off (default): Export everything and a Drive backup contain no screen rows; Delete all screen memories empties it; after 7 days (set the keep time to 1 day) they are pruned; Delete everything also clears the pending file.
    Result 15 Dec 2026 (Pixel 5, replay debug of main adc888b3 + SIDEKICK_A11Y=1): Not run.
12. **[DEVICE: a Pixel]** Battery: leave screen memory on for a day. Pass: Settings → Battery shows no unusual Sidekick use; nothing is read with the screen off or locked.
    Result 15 Dec 2026 (Pixel 5, replay debug of main adc888b3 + SIDEKICK_A11Y=1): Not run: a day-long battery check.

## Emulator (CI)

The `screen_text` flow (`-f flows=screen_text`) turns the service on as the owner would, opens Android's About page and reads it with the tile: shots `screen_text_*`.
