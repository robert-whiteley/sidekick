/**
 * The longer text of every setting and settings page, next to the registry (settings-registry.ts
 * reads it into each entry's `detail`): how it works, what it costs in battery or storage, what
 * goes online and to whom, when to suggest it and where to tap. A settings row shows only the
 * registry's one-line description; this is what "More" in the press-and-hold sheet shows and
 * what the model is given for a question about that one setting (app-settings.ts settingsGuide),
 * never in the standing prompt. A setting without one fails __tests__/settings-registry-test.ts.
 *
 * No imports: plain text by setting id.
 */

export const SETTING_DETAIL: Record<string, string> = {
  // Assistant
  wake_word:
    'The words that start a question while Listen is on, "Hey Sidekick" unless changed. They ' +
    'are spotted on the phone; nothing is sent anywhere. Only letters the speech model knows ' +
    'can be used. Android only: an iPhone app cannot listen in the background, so there you ' +
    'hold the mic button.',
  speak_answers:
    'On: answers are read aloud with the chosen voice, on the phone. Off: answers are only ' +
    'shown. A question asked by voice is still answered aloud. Speaking uses a little more ' +
    'battery.',
  mic_stops_on_pause:
    'On: after you tap the mic, listening stops by itself when you pause for a few seconds, ' +
    'and what you said waits in the box for you to send. Off: it listens until you tap the mic ' +
    'again, which suits long dictation. Holding the mic always listens only while held.',
  task_notify:
    'On: a notification tells you when a task you handed over finishes, or when it needs your ' +
    'tap (a message to send, a permission), while Sidekick is not open. Nothing shows while the ' +
    'app is open: the chat has it. The notification names the task and nothing else, and it is ' +
    'made on this phone. You can also ask for one for a single task ("tell me when the valve ' +
    'email is done"), which works with this off.',
  understand_other_languages:
    'Sidekick speaks English. With this on it also hears 24 other European languages around ' +
    'you (French, German, Spanish, Polish, Ukrainian and more) and shows an English ' +
    'translation under each line, so "what did the waiter say?" works. It needs a 0.5 GB ' +
    'download on Wi-Fi, once. English is then understood a little less well in quiet (2.9% to ' +
    '3.8% of words wrong) and much less well in noise (7.2% to 17.9%). Suggest it for travel ' +
    'or a home where other languages are spoken; otherwise leave it off. Android only.',
  app_language:
    'The language Sidekick’s own text is shown in and the language it answers in: English, ' +
    'German, French, Spanish, Italian, Portuguese, Dutch, Polish or Japanese. Recommended ' +
    'follows the phone’s language. Not every screen is translated yet; the rest stays English. ' +
    'What Sidekick hears is set apart, under Understand other languages.',
  voice:
    'Natural voice is a voice model that runs on the phone and sounds more human; the phone’s ' +
    'voice is the one built into the phone and starts faster on a slow phone. Recommended ' +
    'picks the one this phone handles well. One voice is used all the time; it never switches ' +
    'mid-answer. Nothing is sent online either way. Android only: an iPhone uses its own voice.',
  speech_speed:
    'How fast answers are spoken, from 50% to 200%; 100% is normal. Also by voice: "speak ' +
    'slower", "speak faster", "normal speed". It changes nothing else.',
  read_back:
    'Before something is sent or added, Sidekick says what it is about to do ("Text to Sam: ' +
    'running late. Send it?") and listens for yes, no, "change it to …" or "add …"; the ' +
    'countdown starts after. When I speak: only for requests made by voice. Always: for typed ' +
    'ones too. Off: nothing is read back, so a misheard message can go out; changing to Off ' +
    'asks for approval. Suggest keeping it on for driving.',
  driving_walking_mode:
    'While on, answers are spoken, messages are read back before sending and the buttons are ' +
    'bigger. Automatic: it turns on when the car’s Bluetooth connects or you ask with the ' +
    'headset button. On an iPhone an app cannot tell that you are driving, so choose Always on ' +
    'for the car. Costs nothing extra.',
  vibrate:
    'A light tick when something is sent or cancelled and when Sidekick starts listening, so ' +
    'you know without looking. Off for no vibration. Uses almost no battery.',
  better_models:
    'When a better AI model for this phone comes out: Automatic downloads it on Wi-Fi while ' +
    'charging, switches once it has been checked and deletes the old one; Ask me first asks ' +
    'before downloading; Off keeps the current model. A model is 1 to 4 GB and comes from ' +
    'the model hosts (Hugging Face and GitHub); nothing about you is sent. Suggest Automatic unless storage ' +
    'or data is tight.',
  language_pack_prefetch:
    'A language pack is what a language needs on the phone to be spoken with and heard offline: ' +
    'its speech model (150 to 650 MB; several languages share one) and, on Android, the phone’s ' +
    'own voice. Translating text needs none, Gemma does it. When the phone’s mobile network or ' +
    'time zone shows you are in another country (no location is asked for or used), Sidekick ' +
    'suggests that country’s language once. Automatic gets it by itself, only on unmetered ' +
    'Wi-Fi, while charging or above 50% battery, with battery saver off, and only if the phone ' +
    'keeps its free-space reserve and 1 GB more; at most two packs this way. Ask me first waits ' +
    'for a tap on the card; Off never suggests or fetches by itself. A pack you ask for, in the ' +
    'chat or in Settings, still downloads, on mobile data only if you say so. On an iPhone ' +
    'there is nothing to download: iOS has its own on-device speech.',
  ask_before_apps:
    'On (the default): every time Sidekick reads another app’s data (calendar, contacts, ' +
    'messages, photos, location) or uses another app (clock, maps, music, notes), a card names ' +
    'the app and what it will do, and you tap Allow, or Allow for this request to stop the ' +
    'repeats until the request is done. For a read, Always allow for this stops the card for ' +
    'that data source until you remove it under Always allowed (turning this setting off or on ' +
    'again clears them all). Off: those go ahead without a card. Whatever the ' +
    'setting, anything that sends or shares to a person (a message, an email, a call, the ' +
    'share sheet) or deletes something shows a card with the person and the exact content and ' +
    'photos, and waits for your tap; a routine can never send or delete. Every answer to a ' +
    'card is in Memory → What Sidekick did.',
  answer_pictures:
    'With Online lookup on, an answer that Sidekick drew from a Wikipedia article shows that ' +
    'article’s own lead picture under it, with the author and the licence; a tap on the credit ' +
    'opens the picture’s page. Only freely licensed pictures are shown. The picture is ' +
    'downloaded from Wikimedia (upload.wikimedia.org) with no question words, kept in the ' +
    'app’s cache and removed with it. Off: no picture is downloaded, which saves mobile data.',
  suggest_follow_ups:
    'From what is said, Sidekick proposes to-dos, calendar events and reminders. Each one ' +
    'waits in Memory → To-dos until you approve, edit or dismiss it; nothing is added before ' +
    'that. Worked out on the phone. Off: no suggestions; what you ask for directly still works.',
  conversation_notes:
    'While you talk with someone with Listen on, Sidekick keeps live notes: who is there, ' +
    'topics, decisions and action items, updated as it goes; action items are offered as ' +
    'follow-ups. Not while Off the record. Written on the phone when it is idle, so it uses ' +
    'some battery. Off: no notes; a recap of any time can still be asked for ("recap the last ' +
    '2 hours"). Android only.',

  // Camera & audio
  camera_lens:
    'Which camera of the phone films while the camera is on: back (the usual one) or front. ' +
    'Also by voice: "use the front camera". A plugged-in USB camera is chosen under Camera.',
  frames_per_second:
    'How many camera frames are remembered each second while the camera is on. More frames ' +
    'catch more of what happens but use more battery and storage and warm the phone. It is ' +
    'lowered by itself when the phone is hot, with a note. Recommended is worked out for this ' +
    'phone. Suggest a lower value for longer battery life.',
  frames_per_question:
    'How many of the most recent frames Sidekick looks at when you ask about what the camera ' +
    'sees, to notice movement and change. More frames make the answer slower. Recommended is ' +
    'worked out for this phone.',
  image_detail:
    'How closely a photo or frame is looked at. High reads small text better but answers more ' +
    'slowly and uses more battery; Low is fastest. Recommended is worked out for this phone. ' +
    'Suggest High for reading labels, signs and documents.',
  film_when_locked:
    'On: the live camera keeps filming and remembering with the screen off (phone or USB ' +
    'camera), so nothing is missed in a pocket or on a mount. Off: the camera pauses until you ' +
    'unlock. It can be paused or stopped at any time from the notification. Filming uses ' +
    'battery and storage. Android only.',
  camera_low_power:
    'On: the live camera films at 480p (about 0.27 GB an hour instead of 0.5 GB), looks at a ' +
    'smaller picture and at most one frame a second, so a walk lasts longer on one charge and ' +
    'more hours of video fit. Small text in the video is harder to read; stored frames keep ' +
    'their usual size. Storage estimates follow this choice. Android only.',
  describe_camera_frames:
    'When you are not using Sidekick, it writes down what each stored camera frame shows ' +
    '(things, how many, text, movement), so later questions like "how many people were at the ' +
    'bus stop?" work; it also makes photos findable by meaning. All on the phone; it stops ' +
    'when you ask something and pauses when the phone is hot. While charging: only then. On ' +
    'battery too: uses noticeably more battery and stops below 30%. Off: later questions about ' +
    'what the camera saw work less well. Suggest While charging; Off to save the most battery.',
  remember_conversations:
    'On: while Listen is on, what is said around you is written down and kept as text, not ' +
    'only your own questions, so you can ask "what did Tom say about the plumber?". Off: only ' +
    'what you say to Sidekick is kept. Other people’s words are covered by Consent mode. ' +
    'Everything stays on the phone, encrypted. Turning it on asks for approval. Android only.',
  show_conversation:
    'Shows what is being said, and who said it, on the main screen while Listen is on. It is ' +
    'display only: off hides the lines but changes nothing about what is kept. Android only.',
  save_photos_to_gallery:
    'On: a photo taken with Sidekick’s camera is also saved to the phone’s own photos, where ' +
    'other apps can see it and a photo backup may upload it. Off: it stays inside Sidekick ' +
    'only. Turning it on asks for approval because the photo leaves the app.',

  // Privacy
  app_lock:
    'On: opening Sidekick asks for your face, fingerprint or the phone’s PIN (Face ID or the ' +
    'passcode on an iPhone), checked by the phone itself. Spoken answers with the screen off ' +
    'still need the phone unlocked for anything personal. It needs a screen lock set on the ' +
    'phone. Turning it off also asks for you first. Suggest it when other people use the phone.',
  app_lock_ask_again:
    'How long Sidekick can be out of view before the app lock asks again. A shorter time is ' +
    'safer; a longer one is less interruption. Only used while App lock is on.',
  instructions_only:
    'For when you are with other people: nothing said around you is written down or kept. ' +
    'Only what follows the wake word and what you say while holding the mic is taken. Turning ' +
    'it off again means speech around you is kept as before. Android only.',
  consent_mode:
    'On: other people’s speech is kept only after they agree, for example you ask "is it OK if ' +
    'I take notes?" and they say yes. Automatic follows the recording law of the place you ' +
    'are in, worked out on the phone. Off: speech is kept without asking. This is not legal ' +
    'advice. Suggest Automatic. Android only.',
  quiet_hours:
    'On: listening pauses every day between the start and end times. While paused Sidekick ' +
    'does not listen for the wake word or keep anything; holding the mic still works. Answers ' +
    'are still spoken. Saves battery at night.',
  work_hours:
    'On: when you ask when you are free, Monday to Friday is searched only between the start and ' +
    'end times. Off: free time is looked for between 8:00 and 20:00 every day. Weekends always ' +
    'use 8:00 to 20:00. Nothing leaves the phone.',
  work_hours_start:
    'The time your working day starts, in 24-hour time such as 09:00. Used by Working hours.',
  work_hours_end:
    'The time your working day ends, in 24-hour time such as 17:30. Used by Working hours.',
  quiet_hours_start:
    'The time of day quiet hours begin, in 24-hour time such as 22:00. Used by Quiet hours ' +
    '(listening pauses).',
  quiet_hours_end:
    'The time of day quiet hours end, in 24-hour time such as 07:00. Listening starts again ' +
    'then, and answers may be spoken again.',
  pause_places:
    'Places where listening pauses by itself, such as work or a doctor’s surgery. Add the ' +
    'place you are at now with a name; within about that spot Sidekick does not listen for the ' +
    'wake word or keep anything, and holding the mic still works. Needs the location ' +
    'permission; the place is kept on the phone. Android only.',
  searxng_server:
    'Optional, for people who run their own SearXNG search server: its https address, with ' +
    'JSON output enabled. With Online lookup on, your search words are then also sent to that ' +
    'server for full web results. Empty: no server is used. Most people leave it empty.',
  news_feeds:
    'Optional news feeds (RSS or Atom, https) read for news questions, up to a few. The whole ' +
    'feed is downloaded and matched on the phone, so no question words are sent to it. Add ' +
    'only feeds whose terms allow your use; none are included. Only used with Online lookup on.',
  keep_memories:
    'How long memories are kept before they are deleted automatically: 30 days, 90 days, 1 ' +
    'year or forever. A shorter time frees storage and keeps less about you, but deletes what ' +
    'is older for good, so changing to a shorter time asks you to type DELETE. Location ' +
    'history follows the same period.',
  suggest_private_facts:
    'On: Sidekick may suggest saving facts about health, religion or beliefs, sexuality, ' +
    'politics or money, yours or other people’s. Off: it never suggests those. What you ' +
    'yourself ask it to remember is always saved. Everything stays on the phone.',

  // Connections
  sending:
    'How messages, emails, calendar events and calls go out. After 5 s: a card shows what will ' +
    'be sent and counts down; tap Cancel or say stop. At once: no countdown, so nothing can be ' +
    'stopped; asks for approval. Ask me first: nothing goes until you tap. On an iPhone this ' +
    'covers adding calendar events. Suggest After 5 s.',
  read_messages_aloud:
    'Reads new messages out as they arrive; say "reply …" to answer. With headphones or in ' +
    'the car: only then. Always: also through the speaker, where people nearby can hear, so it ' +
    'asks for approval. Needs Notification access. Android only.',
  say_who_is_calling:
    'When the phone rings, the name the phone app shows for the caller (or the number, digit by ' +
    'digit) is said once, in the app’s language, even when Sidekick is closed. Never while ' +
    'another call is going on, when the phone is on silent or vibrate, or when Do Not Disturb ' +
    'hides the call. Uses Notification access, not the phone app’s role; nothing is kept. ' +
    'Android only.',
  notes_source:
    'Lets you type notes for Sidekick to remember and search, under Settings → Connections → ' +
    'Your data sources. Notes stay on the phone, encrypted, and are in the export. Off: the ' +
    'note box is hidden; saved notes stay until deleted.',
  contacts_source:
    'Keeps a read-only copy of your contacts inside Sidekick, so "what’s Sam’s number" works ' +
    'and voices can be named. Asks for the contacts permission. The copy stays on the phone; ' +
    'your contacts are never changed. Off: the copy is deleted.',
  calendar_source:
    'Reads your events from the past year and the coming year into memory, so "when is my ' +
    'dentist" works even while thinking about other things. Asks for the calendar permission. ' +
    'Read only; stays on the phone.',
  notifications_source:
    'Keeps the text of other apps’ notifications in memory so you can ask about them later; ' +
    'one-time codes are skipped. Needs Notification access, allowed in the phone’s settings ' +
    'under "Sidekick memory". Stays on the phone, encrypted. Uses some storage. Android only.',

  // Advanced and storage
  storage_reserve:
    'Space Sidekick always leaves free for the rest of the phone. When free space drops to ' +
    'this, the oldest video is deleted first, then camera stills past their keep period; ' +
    'text, memories and photos you asked about are never deleted without asking. Recommended ' +
    'is worked out from this phone’s storage.',
  mobile_data_downloads:
    'What happens when a large download (an AI model of 1 GB or more) is needed away from ' +
    'Wi-Fi. Ask me: asks each time. Allow: downloads on mobile data, which can use up a data ' +
    'allowance, so it asks for approval. Wi-Fi only: waits for Wi-Fi.',
  quick_fixes:
    'On: small fixes to the app arrive on Wi-Fi without a store update. For this the app ' +
    'contacts Expo, the update service, at most every 6 hours; the request carries the app ' +
    'version only, nothing about you. Off: the app never contacts Expo and fixes come only with store updates. ' +
    'Suggest leaving it on.',
  keep_video:
    'How long the rolling camera video is kept. Video takes about 0.5 GB for each hour ' +
    'recorded; stills, text and search stay longer. A shorter time frees storage and deletes ' +
    'older video for good (you type DELETE); a longer one keeps more. Recommended is worked ' +
    'out from this phone’s free space. Android only.',
  keep_audio:
    'How long the sound of conversations is kept for listening back from an answer or a ' +
    'search result. About 7 MB for each hour of speech. The written text stays for as long as ' +
    'memories are kept. A shorter time deletes older audio for good. Android only.',
  keep_stills:
    'How long still frames from the camera are kept: 30 days, 90 days, 1 year or forever. ' +
    'Stills are small next to video. A shorter time deletes older stills for good. Photos you ' +
    'asked about are not stills and are not deleted by this. Android only.',
  keep_thumbs:
    'How long the small pictures of camera frames are kept: 30 days, 90 days, 1 year or ' +
    'forever (the default). They stay after the larger stills are deleted, so an answer can ' +
    'still show what was seen; once the stills are gone they are thinned to about one every ' +
    '30 seconds, keeping the ones with text. The words and search index of a memory are not ' +
    'deleted by this. A shorter time deletes older small pictures for good. Android only.',

  // Models and pictures
  ai_model:
    'The AI model that answers, running on the phone. Recommended picks the best one for this ' +
    'phone and changes by itself if a better one comes out. A fixed choice trades speed for ' +
    'quality: a larger model answers better but more slowly and takes more storage (1 to 4 ' +
    'GB). Models are downloaded once from Hugging Face, the model host, and then need no ' +
    'internet.',
  download_picture_model:
    'The optional model that draws pictures on the phone ("draw a fox reading a book"): 0.7 ' +
    'GB, downloaded once on Wi-Fi from the model host. Its licence terms are shown first, and ' +
    'downloading means agreeing to them. A picture takes about 40 seconds on a 2020 phone. ' +
    'Nothing you draw is sent anywhere. Not on iPhone yet.',
  delete_picture_model:
    'Deletes the picture model to free 0.7 GB. Pictures already made stay. Drawing asks to ' +
    'download it again. You type DELETE to confirm.',
  measure_ai_chip:
    'Sidekick timed each of this phone’s processors once and uses the fastest for the AI. ' +
    'This times them again on your next question, which makes that one answer slower. Suggest ' +
    'it when answers have become slow, for example after a phone update. Android only.',

  // Devices
  camera_device:
    'Which camera is used: a plugged-in USB camera is used first, else the phone camera. ' +
    'Choosing one here keeps it until it is unplugged. Android only.',
  microphone:
    'Which microphone listens: a camera or headphone microphone when connected, else the ' +
    'phone’s own. Choosing one here keeps it while it is connected. Android only.',
  sound_output:
    'Where answers are spoken: headphones when connected, else the phone speaker. Choosing ' +
    'one here keeps it while it is connected. Android only.',

  // Quick ways to ask
  quick_settings_tile:
    'Adds an "Ask Sidekick" button to the panel you pull down from the top of the screen, so a ' +
    'question is one tap away from any app. If the phone does not offer to add it, pull down ' +
    'Quick Settings, tap the pencil and drag "Ask Sidekick" in. Android only.',
  home_screen_widget:
    'Adds the Sidekick widget to the home screen, to ask or take a photo with one tap. If the ' +
    'phone does not offer to add it, press and hold the home screen, tap Widgets and pick ' +
    'Sidekick. Android only.',

  // Permissions
  photos_access:
    'iPhone: lets Sidekick read the Photos library (all photos, or only the ones you pick in ' +
    'the phone’s own picker) to find and show a photo you ask for. Android: opens Phone ' +
    'search, where you choose the photo folders Sidekick may read. Photos stay on this phone; ' +
    'sharing one anywhere always shows a card with the photo and waits for your tap.',
  location_access:
    'Lets Sidekick work out where you are, the nearest town and what is near, and name places ' +
    'you stay at. Used on this phone only; no map or position is sent anywhere. If the phone ' +
    'says it will not ask again, Settings → Apps → Sidekick → Permissions is where to allow it.',
  phone_calls_access:
    'Android only: lets Sidekick start a call itself instead of opening the dialler. A call ' +
    'always shows a card with the name and number and starts only after your tap. The iPhone ' +
    'starts every call itself, so there is nothing to allow there.',
  alerts_access:
    'Lets Sidekick show a notification: a reminder at its time, or an answer that was waiting ' +
    'for you. Made on this phone; nothing comes from a server. Off: reminders are not shown ' +
    'until you open Sidekick.',
  calendar_access:
    'The phone’s calendar permission. With it Sidekick reads your events on the phone to say ' +
    'what is on, and adds, moves or deletes events after you confirm. It is asked in the chat ' +
    'the first time a request needs it, then the request carries on. Events never leave the ' +
    'phone. Taken back in the phone’s settings.',
  contacts_access:
    'The phone’s contacts permission. With it Sidekick finds the number or email of a person ' +
    'you name. It is asked in the chat the first time it is needed. Contacts never leave the ' +
    'phone. Taken back in the phone’s settings.',
  reminders_access:
    'The iPhone’s Reminders permission, needed only when Where reminders go is Apple ' +
    'Reminders. With it Sidekick adds, reads, ticks off, changes and deletes reminders in the ' +
    'Reminders app (deleting after you confirm). It is asked in the chat the first time it is ' +
    'needed. Reminders never leave the phone. Taken back in the iPhone’s settings. iPhone only.',
  smart_home_connection:
    'Where your Home Assistant box is: its address on your home network (such as ' +
    'homeassistant.local:8123) and a long-lived access token made in Home Assistant ' +
    'under your profile → Security. Both are entered on Settings → Connections → Smart home ' +
    'and kept in the phone’s secure keystore, never in exports, backups or logs. Sidekick ' +
    'talks only to that box. "Remove from this phone" deletes them; Delete everything does too.',
  mail_connection:
    'Where your mailbox is: the incoming (IMAP) server, such as imap.example.org, an optional ' +
    'outgoing (SMTP) server, your user name and an app password made in your mail account’s ' +
    'security page. They are entered on Settings → Connections → Mail and kept in the phone’s ' +
    'secure keystore, never in exports, backups or logs. Sidekick connects to those servers ' +
    'only, encrypted. "Remove from this phone" deletes them; Delete everything does too. ' +
    'Android only.',
  notification_access:
    'Android’s Notification access. With it Sidekick reads and answers your messages and ' +
    'controls music through their notifications. It is allowed in the phone’s settings, which ' +
    'Sidekick opens for you; choose "Sidekick memory" there. Notifications are read on the ' +
    'phone and never leave it. Android only.',
  usage_access:
    'Android’s Usage access. With it Sidekick sees how long each app was open, to answer ' +
    'about screen time. Allowed in the phone’s settings, which Sidekick opens. Read on the ' +
    'phone only. Android only.',
  dnd_access:
    'Android’s Do Not Disturb access. With it Sidekick switches Do Not Disturb on and off ' +
    'when you ask, and only then. Allowed in the phone’s settings, which Sidekick opens. ' +
    'Android only.',
  modify_settings_access:
    'Android’s "Modify system settings" permission. With it Sidekick changes the screen ' +
    'brightness when you ask, and only then. Allowed in the phone’s settings, which Sidekick ' +
    'opens. Android only.',
  exact_times:
    'Android’s Alarms & reminders permission. With it reminders and routines run at the exact ' +
    'minute; without it the phone may run them some minutes late to save battery. Allowed in ' +
    'the phone’s settings, which Sidekick opens. Android only.',

  // Routines
  routines:
    'Things Sidekick does by itself at a time or when something happens, for example "every ' +
    'weekday at 8 brief me". Make one by asking in the chat; pause, resume or delete one by ' +
    'name here or by asking. Deleting asks you to confirm. The answer shows in the chat and ' +
    'as a notification, and is spoken into headphones or the car (not during quiet hours); ' +
    'messages a routine writes wait for you to tap Send. Limits: up to 20 routines, at most ' +
    'every 15 minutes. Routines that need the AI wait while battery saver is on or the ' +
    'battery is under 15% (unless charging) and run later, marked late; a time missed by more ' +
    'than 12 hours is skipped. Charging, unlock and headphone triggers work while Sidekick is ' +
    'running, for example with Listen on; message and notification triggers need Notification ' +
    'access. A notification trigger starts a routine only when a notification has the words you ' +
    'described (for example "when a notification about my parcel arrives"): the phone checks ' +
    'each one itself, nothing is run or sent for the others, and one routine runs at most every ' +
    '2 minutes. A place trigger needs location allowed. Android ' +
    'only: an iPhone app cannot run by itself, but reminders work there.',

  // Interpreter
  interpreter_languages:
    'The languages whose speech model is kept on the phone for the interpreter (Settings → ' +
    'Models → Language packs lists every language with its size, and downloads or deletes them), so a ' +
    'conversation in that language starts at once and works with no internet. Each takes ' +
    'storage; removing one may delete its model, and it downloads again on Wi-Fi when needed.',

  // Your data
  export_data:
    'Copies everything Sidekick holds (chats, memories, people, reminders, settings, routines, ' +
    'messages waiting to send, named places, where the phone has been, photos, video and audio) ' +
    'to a folder you choose, as one ordinary zip file. Sign-ins, keys and voiceprints are not in it. ' +
    'The copy is not encrypted, so it asks for approval and you should keep it somewhere safe. ' +
    'Nothing is sent online.',
  backup:
    'Opens the Backup page (Settings, Privacy, Backup and restore). A backup is one file ' +
    'encrypted with a passphrase the user chooses: the chat, memories, people and their ' +
    'voiceprints, facts, notes, reminders, routines, settings, photos, speech audio and the ' +
    'messages waiting to send, which come back as drafts and are never sent by the restore. Not ' +
    'in it: the AI models (they download again), video, sign-ins, and the location history and ' +
    'named places, which stay on this phone. The file is saved to a ' +
    'folder the user picks and needs no account; nothing is sent online. Restore replaces ' +
    'what is on the phone with a backup file, from a folder or, on Android, from Google ' +
    'Drive, and needs the passphrase. A forgotten passphrase cannot be recovered. The ' +
    'passphrase is typed on that page only, never in the chat.',
  back_up_now:
    'Uploads a backup to your own Google Drive now. Needs "Back up to Google Drive" on under ' +
    'Connections, a Google sign-in and a backup passphrase (Settings, Privacy, Backup and ' +
    'restore): the file is always encrypted, and without a passphrase nothing is uploaded. A ' +
    'forgotten passphrase cannot be recovered, and then the backups cannot be opened. The file ' +
    'goes to Google, under your account; the last two backups are kept, and Sidekick can restore ' +
    'them on this or a new phone. Otherwise it backs up weekly on Wi-Fi while charging.',
  delete_last_hour:
    'Deletes everything Sidekick kept from the last hour: chat, memories, photos, video and ' +
    'audio. It cannot be undone; a sheet says what goes and you type DELETE.',
  delete_today:
    'Deletes everything Sidekick kept since midnight: chat, memories, photos, video and ' +
    'audio. It cannot be undone; a sheet says what goes and you type DELETE.',
  delete_range:
    'Deletes everything Sidekick kept from a stretch of time you name, the last ten minutes or ' +
    'between two times: chat, memories, photos, camera pictures, video text and audio. It cannot ' +
    'be undone; a sheet says what goes and you type DELETE.',
  delete_source:
    'Deletes everything Sidekick kept from one source: notes, files read from folders, ' +
    'calendar events, the contacts copy or notifications. The originals in the phone’s own ' +
    'apps are not touched. You type DELETE to confirm.',
  delete_location_history:
    'Deletes every remembered position and the town names on memories. Places you named stay. ' +
    'It cannot be undone; you type DELETE to confirm.',
  delete_everything:
    'Deletes all memories, people, facts, photos, video, settings and downloaded models, as ' +
    'if Sidekick had been uninstalled; the app then closes. It cannot be undone; a sheet says ' +
    'what goes and you type DELETE. Export first to keep a copy.',

  // Phone search
  search_photos:
    'Lets Sidekick find your photos and screenshots by what they show and the words in them. ' +
    'It reads them on the phone, newest first, a little at a time; nothing is uploaded. On an ' +
    'iPhone it uses the Photos permission; on Android you pick the photo folders. New photos ' +
    'can be found by date and name at once; their words and contents are read quickly while ' +
    'charging, a little at a time on battery if Read photos on battery is on (not when the ' +
    'phone is warm), and at once when you ask about recent ones. Off deletes what was read; ' +
    'your photos are not touched.',
  photo_folders:
    'The photo folders Sidekick may read on Android, such as Camera or Screenshots. Adding ' +
    'one opens the phone’s folder picker. Removing one deletes what was read from it; the ' +
    'photos stay.',
  choose_allowed_photos:
    'On an iPhone you can allow only some photos. This opens the phone’s own picker to change ' +
    'which ones Sidekick may see.',
  remove_photo_index:
    'Deletes what Sidekick read from your photos, to start again; the photos are not touched. ' +
    'They are then read again, newest first. You type DELETE to confirm.',
  folders_source:
    'Lets Sidekick read documents, spreadsheets and PDFs in the folders and files you pick, ' +
    'so you can ask about what is in them. Read on the phone; nothing is uploaded. Off ' +
    'deletes what was read and forgets the picks; your files are not touched.',
  folders:
    'The folders Sidekick may read. Adding one opens the phone’s folder picker; everything ' +
    'readable inside it is read. Removing one deletes what was read from it; the files stay.',
  picked_files:
    'Single files Sidekick may read. Adding opens the phone’s file picker (in Downloads on ' +
    'Android). Removing one deletes what was read from it; the file stays.',
  pause_phone_search:
    'Stops reading new photos and files for now, to save battery or keep the phone cool. What ' +
    'is already read can still be found. Turn it off to carry on.',
  read_photos_on_battery:
    'On: new photos are read a little at a time on battery too, so search is up to date ' +
    'sooner, at some cost in battery. Off: photos are read only while charging. Suggest off ' +
    'for longer battery life.',
  lowest_battery_for_reading:
    'With Read photos on battery on, reading stops when the battery is below this level and ' +
    'carries on when it is charged again.',
};

/** Wording that differs on an iPhone (the Android words mean nothing there). */
export const SETTING_IOS: Record<string, { name?: string; desc?: string }> = {
  app_lock: { desc: 'Face ID or the iPhone’s passcode to open Sidekick' },
  sending: {
    name: 'Adding calendar events',
    desc: 'after a 5 s countdown, at once, or ask first',
  },
  quick_fixes: { desc: 'small app fixes on Wi-Fi, without an App Store update' },
  driving_walking_mode: { desc: 'spoken answers, read-back and bigger buttons' },
  read_back: { desc: 'say what is about to be added and wait for yes' },
  location_memory: { desc: 'where the phone was while Sidekick was open, kept on the phone' },
  search_photos: { desc: 'find photos and screenshots by what they show and the words in them' },
};

/** The pages a settings row opens: name and one line, as the row shows them. */
export type PageId =
  | 'assistant'
  | 'camera'
  | 'connections'
  | 'phoneSearch'
  | 'privacy'
  | 'features'
  | 'advanced'
  | 'memory'
  | 'storage'
  | 'about'
  | 'pictures'
  | 'routines'
  | 'languagePacks'
  | 'knowledgePacks';

export const PAGES: Record<
  PageId,
  { name: string; desc: string; descIos?: string; detail: string }
> = {
  assistant: {
    name: 'Assistant',
    desc: 'How Sidekick talks, listens and answers.',
    detail:
      'Your own instructions for answers, the voice and its speed, the wake word, hands-free ' +
      'use, the AI model, follow-up suggestions and the quick ways to open Sidekick.',
  },
  camera: {
    name: 'Camera & audio',
    desc: 'What the camera and microphone remember.',
    descIos: 'Photos you ask about.',
    detail:
      'Which camera, microphone and speaker are used, how much the live camera remembers, how ' +
      'long video and audio are kept, and whether conversations and photos are remembered.',
  },
  connections: {
    name: 'Connections',
    desc: 'The phone’s apps Sidekick can use for you.',
    detail:
      'Calendar, contacts, messages, calls, maps, music and other apps, each with its own ' +
      'switches and permissions; how things are sent; and extra sources to remember.',
  },
  phoneSearch: {
    name: 'Phone search',
    desc: 'Photos, folders and files Sidekick may search.',
    detail:
      'Choose the photos, folders and single files Sidekick may read so it can find things in ' +
      'them. Everything is read on the phone; nothing is uploaded.',
  },
  privacy: {
    name: 'Privacy',
    desc: 'What is kept, what goes online, and deleting.',
    detail:
      'App lock, what is recorded and when listening pauses, location memory, online lookup ' +
      '(off until you turn it on), how long memories are kept, export, backup and delete.',
  },
  features: {
    name: 'Phone features',
    desc: 'What this phone can and can’t do.',
    detail:
      'A list of Sidekick’s features with a tick for each one this phone supports, and the ' +
      'reason for any it does not.',
  },
  advanced: {
    name: 'Advanced',
    desc: 'Technical options most people never need.',
    detail:
      'Space kept free for the phone, large downloads on mobile data, quick fixes, measuring ' +
      'the AI chip again, and setting everything back to Recommended.',
  },
  memory: {
    name: 'Memory',
    desc: 'What Sidekick remembers about you.',
    detail:
      'Facts about you, the people it has heard, to-dos and reminders, a timeline of what was ' +
      'kept, and things you saved. All of it can be changed or deleted there.',
  },
  storage: {
    name: 'Storage',
    desc: 'What uses space and how long things are kept.',
    detail:
      'How much space models, video, audio, photos and memories take, how long each is kept, ' +
      'and buttons to free space.',
  },
  about: {
    name: 'About Sidekick',
    desc: 'Version, what’s new, privacy policy and feedback.',
    detail:
      'The app version, what changed in it, the privacy policy, the open-source licences and ' +
      'a way to send feedback to the makers.',
  },
  pictures: {
    name: 'Make pictures',
    desc: 'Draw pictures on this phone.',
    descIos: 'Not on iPhone yet.',
    detail:
      'An optional 0.7 GB model that draws a picture from a description, on the phone, in ' +
      'about 40 seconds on a 2020 phone. Its licence terms are shown before the download.',
  },
  languagePacks: {
    name: 'Language packs',
    desc: 'Languages Sidekick can speak and hear without internet.',
    descIos: 'Languages your iPhone can speak and hear without internet.',
    detail:
      'Every language Sidekick interprets, with the size of what it needs on the phone, whether ' +
      'it is installed, and buttons to download or delete it. Several languages share one speech ' +
      'model; it counts once. Translating text needs no pack. On an iPhone the speech comes ' +
      'from iOS and nothing is downloaded.',
  },
  knowledgePacks: {
    name: 'Offline knowledge',
    desc: 'Wikipedia, travel guides, a dictionary and places on this phone, for answers without internet.',
    descIos: 'Not on iPhone yet.',
    detail:
      'Optional downloads: the opening of the most-read Wikipedia articles (English, and the ' +
      "app's other languages), Wikivoyage travel guides, the English dictionary of Wiktionary, " +
      'and the named places of a country (cafes, pharmacies, shops) for finding the nearest with ' +
      'no signal. Their size is shown before you download. With a text pack installed, a look-up ' +
      'can answer from it without the internet, and quickly with it. The text is under CC BY-SA ' +
      '4.0 and the places under CDLA-Permissive-2.0, and every answer from them says so. Nothing ' +
      'leaves the phone when they are read; only the download uses the network.',
  },
  routines: {
    name: 'Routines',
    desc: 'Things Sidekick does by itself.',
    detail:
      'Things done at a time or when something happens, for example "every weekday at 8 brief ' +
      'me". Made by asking in the chat; paused, resumed or deleted on the page.',
  },
};
