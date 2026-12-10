# Sidekick privacy policy

Last updated: 10 December 2026

Sidekick is an AI assistant that runs entirely on your phone. This policy explains what it does with your information. In short: **we don't collect anything.** There are no accounts, no analytics, no ads and no tracking, and we have no servers that receive your data.

## What stays on your phone

Everything Sidekick sees, hears and remembers stays on your phone:

- What you ask, and the answers, including pictures you ask Sidekick to draw, objects you erase from photos and photos you enlarge (all made on the phone).
- Photos, video and audio from the camera and microphone, and the transcripts and notes made from them.
- People, places, to-dos, reminders and facts it remembers.
- Contacts, calendar events and notifications it reads, if you allow it. When you ask what is in your calendar, Sidekick reads it on the phone at that moment; events and contacts are deleted or changed only after you confirm on a card that says exactly what changes.
- A record of what Sidekick did for you (events, messages, alarms, contacts, settings, with the time and the result), shown under Memory → Activity. Nothing is added to it while you are off the record.
- Photos, folders and files you allow it to search (Settings → Phone search, off until you turn it on): on iPhone your whole photo library or only the photos you choose, on Android only the photo folders you pick (such as Camera and Screenshots), and only the folders and files you pick. Sidekick reads them on the phone and keeps only an encrypted index (the date, the place, the words in a photo and a description of it as numbers); your photos and files stay where they are and are never sent anywhere. Sidekick changes one only when you ask it to (share, rename, move or delete the photo or file it just found), only inside the folders you picked, and it deletes or moves it only after you tap the card that names it. Turning Phone search off, or removing a folder, deletes what was read from it.
- Where you have been, if you turn on location: places are kept as points on the phone and named using a list of towns built into the app.
- Phone activity you allow it to read, such as step counts, which apps you used and for how long (screen time), and text you copy, if you ask about it.
- Phone calls: Answer calls by voice is not in this version of Sidekick for Android, so Sidekick is not told when your phone rings.
- What you dictate with the Sidekick keyboard (Android, only if you switch it on in the phone's keyboard settings): turned into text on the phone and typed into the app you are using. Sidekick keeps neither the sound nor the text.
- **Health data, only when you ask about it.** If you ask something like "how many steps today?" or "how did I sleep this week?", Sidekick reads your steps, distance, sleep, heart rate or workouts from Apple Health (iPhone), each only after you allow that kind of data. Health data is not in this version of Sidekick for Android: it does not ask for Health Connect permissions or read Health Connect. The numbers are read on the phone, used by the AI model on the phone to write your answer, and then dropped. Sidekick does not keep health records, does not write to Apple Health, does not send health data to anyone and never uses it for advertising or profiling. Your question and the answer stay in the chat on your phone like any other. You can take the permission back at any time in the Health app.
- Reminders in the iPhone's Reminders app, if you choose to keep your reminders there: Sidekick adds, reads, completes, changes and deletes them on the phone when you ask, and deletes only after you confirm.
- Your texts (SMS) and call history: this version of Sidekick for Android does not read them and does not send texts itself. When you ask it to text someone, it opens your messaging app (such as Messages) with the text filled in, and you tap Send there.
- Files you share into Sidekick or attach in the chat (documents, spreadsheets, e-books, zips, pictures, recordings, videos), and files in folders you pick: read on the phone, the temporary copy deleted once read. What you ask about them is kept like any question, unless Off the record. A spreadsheet you change, and a file you ask Sidekick to make from an answer (a PDF, Word file, spreadsheet or text file), is saved only where you choose.
- Routines you set up (for example "every evening, recap my day"): these run on the phone at the time you chose.

All of this is processed on the phone by AI models that run on the phone. The memory database is encrypted, with its key kept in the phone's secure key store. Location, if you allow it, is turned into a town name using a list built into the app, with no online lookup. Sidekick turns off Android's automatic cloud backup, so this data is not copied to Google's backup either.

You can see and delete any of it in the app (Memory, Storage and Privacy settings). You can export everything to a file. Uninstalling Sidekick deletes all of it.

## When Sidekick uses the internet

Sidekick works offline. It connects to the internet only in these cases:

1. **Downloading its AI models.** On first run, later when a better model for your phone is available (by default only on Wi-Fi while charging; you can switch this off), and when you ask for a language pack or accept the offer of one for the country you are in (only on unmetered Wi-Fi unless you tap to use mobile data; the country is read on the phone from its mobile network or time zone, with no location and nothing sent), Sidekick downloads model files from Hugging Face (huggingface.co) and GitHub (github.com, raw.githubusercontent.com). These are plain file downloads: nothing about you is sent. Like any website, those services can see your phone's IP address.
2. **Online lookup — off unless you turn it on.** When it is on and a general question needs the web, a few search words for it (written on the phone, with the names of people you know taken out) are sent to Wikipedia (in the language of the place when the question is about one) and its sister site Wikidata, and to DuckDuckGo (its instant answers and its search results page), and to a SearXNG server if you set one up. For research, Sidekick also opens a few of the pages those results link to, to read them on the phone; each is requested with no question words, as for a link you share. For news questions they also go to GDELT (api.gdeltproject.org), and Sidekick downloads Wikipedia's current-events pages and any news feeds you added (these downloads send no question words). Nothing else is sent: no memory, photos, voice, location (except for weather, below), contacts or identifiers. Those services see your IP address and the search words, under their own privacy policies. When you paste or share a web link and ask about it, Sidekick downloads that address (and, for a video page, its captions) and reads it on the phone; only the address is requested, with no question words. A page that shows almost nothing without running its scripts is opened once in a hidden browser on the phone that starts empty, keeps no cookies and is thrown away afterwards; as in any browser, that page can load things from other sites. Requests carry no cookies, no referrer and no identifier, and name only the app, not your phone. If there's no internet, a question or research you asked for waits on the phone (a few days at most) and is looked up once you're back online; its card in the chat has Cancel.
3. **Google features — off unless you turn them on.** If you sign in with Google for a feature, your phone talks directly to Google; nothing goes through us:
   - **Email:** sends an email you have approved, using Gmail (permission to send only; Sidekick cannot read your mail).
   - **Google Tasks:** keeps your Sidekick to-dos and Google Tasks in step.
   - **Google Drive backup:** uploads your exported backup file to your Drive. Sidekick can only see files it created.

   Google's privacy policy applies to that data. You can turn each feature off in Settings, and remove Sidekick's access at myaccount.google.com/permissions. Sidekick's use of information received from Google APIs follows the [Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy), including the Limited Use requirements.

4. **Weather — only with online lookup on, when you ask about the weather.** Your location, rounded to about 1 km, is sent to the Norwegian Meteorological Institute (api.met.no) to get the forecast. Nothing else is sent. Also with online lookup on, when you ask to convert money, Sidekick downloads the day's exchange rates from the European Central Bank (www.ecb.europa.eu), at most every few hours: a plain download of one public file that does not say which amount or currencies you asked about; the rates are kept on the phone and the sum is done there. Also with online lookup on, when you ask where you are, your position is sent to Google's address lookup built into Android to get the street name.
5. **Links and apps you open.** When you tap a link, or send a message through another app (such as Messages or WhatsApp), that app or website handles it under its own policy. Directions you ask for while offline wait on the phone (3 hours at most) and are handed to your maps app once you're back online, when you tap them or right away if you asked a few minutes before. **Report** under a picture Sidekick drew opens your email app with a draft to us (the reason and what was asked for, no picture); nothing is sent unless you send it. **Searches you ask Sidekick to open, and Google Lens.** When you ask Sidekick to search the web, or tap "Search the web in your browser", it opens your browser or the Google app on a results page for the search words, on the engine you pick in Settings (Google, DuckDuckGo or Bing; Google unless changed). Sidekick sends nothing itself: your browser makes the request, under that engine's own policy. When you ask what something in a photo is, Sidekick shows a card with the photo; only if you tap its button is the photo handed to Google Lens (through the phone's share sheet, or Google's Lens page in your browser), and Google's privacy policy applies to it from then on. Nothing is sent before that tap.

6. **Smart home — off unless you set it up** (Settings → Connections → Smart home). If you have a Home Assistant box at home and enter its address and an access token, then when you ask about your home Sidekick sends that box your command (for example, turn on a light) or a request for your list of devices. This goes to your own box, at the address you typed, and nowhere else: not to us and not to any cloud service. On an iPhone with no box entered, Sidekick uses Apple Home instead: iPhone asks once whether Sidekick may use your home, and your commands go from the phone to your accessories through Apple Home (Apple's own service, under Apple's privacy terms), never to us. The address and token are kept in your phone's secure key store. Because a box on a home network usually has no security certificate, the connection to it is normally not encrypted, as when you open it in a browser at home. Unlocking a door, disarming an alarm or opening a garage always asks you to confirm first.

7. **Quick fixes — on unless you turn them off** (Settings → Advanced → Get quick fixes). On Wi-Fi, at most every few hours, Sidekick asks Expo (expo.dev, the service that delivers small app fixes) whether a fix is available. The request contains only the app's version information (runtime version, platform, update channel and the current update's id), with no identifier for your phone or your copy of the app; like any internet request, Expo sees your phone's IP address. No personal information, memories or usage data are sent. Turned off, Sidekick never contacts Expo and fixes arrive with Google Play updates.

8. **"Is my app up to date?" — only when you ask.** When you ask Sidekick whether it is up to date, it asks the store once. On Android the Google Play Store app on your phone answers (Google Play's own update check; Play already knows which apps it installed). On iPhone Sidekick asks Apple's public App Store lookup (`itunes.apple.com`) for Sidekick's current version; the request names the app only, with no cookies, identifiers or anything about you, and like any internet request Apple sees your phone's IP address. Sidekick never checks the store on its own and never starts an update.

9. **Links you send — only when you send one, with Online on.** The page is requested with no cookies, no referrer and no identifier (some pages are shown in a browser view nobody sees, which keeps nothing and cannot reach the app). A YouTube link is opened in a player nobody sees, on your phone, to read its captions and take a few pictures at set times; the player loads only YouTube's own hosts, plays muted, keeps cookies only for that one read, and cannot call the app. Only what is read from the video (its words and the text in the pictures) is kept, in your memory on the phone, with the link. For a video with no captions its sound is caught muted and turned into text on the phone. YouTube sees your IP address and the video's address, under its own policy; nothing else about you is sent. YouTube can stop this working, and the app then says it could not read the video.

Full app updates come through Google Play or the App Store.

## Camera, microphone and other permissions

Sidekick asks for each permission when you first use the feature that needs it. Nearby devices (Bluetooth) is asked only if you ask Sidekick to turn Bluetooth on or to say what is connected; Sidekick uses it for that and never scans for or records devices around you. You can refuse or withdraw it in the app's Settings or in Android settings. The camera and microphone are only used while you have listening or the camera turned on, and Android shows its indicator whenever they are in use. Consent mode, which is on by default where the law requires everyone's agreement to record, keeps nothing of voices that haven't agreed.

If you turn the live camera on, it keeps filming while your phone is locked, until you pause or stop it from the notification. You can turn this off in Settings → Camera & audio. Video and frames stay on the phone.

Photos permission (iPhone only): asked only when you turn on photo search. You can allow all photos or only the ones you choose, and change it at any time in Settings → Phone search or the phone's settings. On Android, Sidekick does not ask for access to your photos: you pick the photo folders it may read with the phone's own folder picker. The place a photo was taken, when the photo has one, is named using the list of towns built into the app. Folders and files need no permission: you pick each one with the phone's own picker, and Sidekick sees only what you picked (it never asks for access to all files).

Health permissions (iPhone only): asked one kind of data at a time, the first time you ask about that kind, after Sidekick has told you what it will read and why. Reminders permission (iPhone only): asked only if you choose to keep reminders in the Reminders app. To run one of your Tasker tasks by name, Android asks you once to let Sidekick run Tasker tasks, and Tasker has its own switch for it.

If you turn on **Understand other languages around me** (off by default), lines heard in other languages are translated on the phone; nothing is sent over the network.

## Children

Sidekick is not directed at children under 13 and does not knowingly collect information from anyone. Since nothing leaves the phone, nothing is collected from children either.

## Changes

If this policy changes, the new version will be posted at the same address, with a new date at the top, and mentioned in the app's "What's new".

## Contact

Questions? Email **info@sashy.ai**, or use **Settings → About → Send feedback** in the app.

This policy is published at https://robert-whiteley.github.io/sidekick-site/privacy.
