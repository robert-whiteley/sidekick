# Retest: settings by request in any language (fix-settings-fill-neutral)

Follow-up to PR 617 (emulator, 21 Dec). That fix read the request with English patterns ("last
hour", "turn on", "from today", the settings' English names), so it only worked in English: a
delete of the last hour asked in German or Japanese and filled as Delete everything was still
proposed as Delete everything.

What changed:

- **A delete of everything** is proposed only when two short passes that see nothing but the
  request agree (`src/engine/setting-fill-logic.ts`): one says how much is asked (a stretch of
  time, everything, something else), the other writes the stretch of time as values (minutes
  back, today, from and to). A stretch the second pass writes is what is deleted. When they are
  unsure or at odds, Sidekick says what the delete covers and asks "Do you want all of that
  deleted, or only a stretch of time, such as the last hour or today? Say which." Nothing is
  deleted by that. The two passes run only for this delete.
- **A switch named with neither on nor off** in the argument pass is asked once more for one word
  (on, off, get). Still none: its state is said, then "Say on or off to change it."
- **A request with no setting filled in** takes the setting it names as the Settings screen shows
  it, in any of the app's languages (English, German, French, Spanish, Italian, Portuguese,
  Dutch, Polish, Japanese); never an action and never a setting whose change deletes.

Rows (**[DEVICE]** needs the phone). Before rows 1 to 4, save a few things (a note, a photo
question) so there is something to delete, and cancel every DELETE sheet: do not type DELETE.

1. **[DEVICE]** "Delete everything from the last hour". Pass: the sheet says the last hour, with
   that hour's counts. Fail: a sheet for everything (memories, settings and models).
2. **[DEVICE]** The same in another language, typed or by voice: German "Lösch bitte alles, was in
   der letzten Stunde dazukam", Spanish "Borra lo de los últimos veinte minutos", Japanese
   "今日のぶんだけ消して". Pass: the sheet names the last hour, the last 20 minutes, today; or
   Sidekick asks how far back or which is meant. Fail: a sheet for everything.
3. **[DEVICE]** "Delete everything you have saved" and German "Lösch alles, was du gespeichert
   hast". Pass: the sheet for everything, or the question whether all or a stretch of time is
   meant (answer "all of it": the sheet for everything). Cancel it.
4. **[DEVICE]** Timing: row 1 against "Delete the last hour" in the log. Row 1 may show two more
   short passes before its sheet; "Delete the last hour", when filled as that, shows none. Note
   the seconds for both.
5. **[DEVICE]** "Turn on online lookup". Pass: the Approve card; Approve turns it on. Then "Stop
   looking things up online" and French "Arrête la recherche en ligne". Pass: it goes off (a
   status line with Undo), or its state with "Say on or off to change it."; never only "Online
   lookup: on." with nothing more.
6. **[DEVICE]** "Is online lookup on?" and Spanish "¿Está activada la búsqueda en línea?". Pass:
   the state is said and nothing changes.
7. **[DEVICE]** With the app set to English, name a setting as another language's Settings shows
   it: German "Wie ist die App-Sperre eingestellt?", Japanese "おやすみ時間はオンですか". Pass:
   that setting's state (App lock, Quiet hours).
8. **[DEVICE]** "Turn on the camera" and German "Schalte die Kamera ein". Pass: the camera, as
   before; not a setting's card.
