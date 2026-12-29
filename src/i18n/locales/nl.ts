/** Dutch. English text → its translation; see ../index.ts. Kept in the order of the English text. */
const table: Record<string, string> = {
  'Here is the picture.': 'Hier is de foto.',
  'No alarm is set.': 'Er staat geen wekker.',
  'The download has stalled. Sidekick keeps trying.':
    'De download staat stil. Sidekick blijft het proberen.',
  'To set one, say the time.': 'Zeg een tijd om er een te zetten.',
  'I didn’t do that: nothing was set, sent or changed. Try saying it another way.':
    'Dat heb ik niet gedaan: er is niets ingesteld, verstuurd of gewijzigd. Probeer het anders te zeggen.',
  'Nothing was set, sent or changed.': 'Er is niets ingesteld, verstuurd of gewijzigd.',
  'About the answer before:': 'Over het antwoord hiervoor:',
  'Correction: your camera’s memory has pictures, and I didn’t look at them for this answer. Ask what the camera saw and I will.':
    'Correctie: het camerageheugen bevat beelden en ik heb ze voor dit antwoord niet bekeken. Vraag wat de camera heeft gezien, dan kijk ik.',
  'Correction: I didn’t do that. Nothing was set, sent or changed.':
    'Correctie: dat heb ik niet gedaan. Er is niets ingesteld, verstuurd of gewijzigd.',
  '1. Here, send a backup straight to the new phone with Quick Share, AirDrop or a cable. Sidekick uploads nothing; the file only goes online if you pick an online app.':
    '1. Stuur hier een back-up rechtstreeks naar de nieuwe telefoon met Quick Share, AirDrop of een kabel. Sidekick uploadt niets; het bestand gaat alleen online als je een online app kiest.',
  '2. On the new phone, install Sidekick and finish its set-up.':
    '2. Installeer Sidekick op de nieuwe telefoon en rond de installatie af.',
  '3. There, save the received file to Files, use “Restore from a file” below, and type your passphrase. It works between Android and iPhone.':
    '3. Bewaar daar het ontvangen bestand in Bestanden, gebruik hieronder ‘Herstellen uit een bestand’ en typ je wachtwoordzin. Het werkt tussen Android en iPhone.',
  '3. There, share the received file to Sidekick, or use “Restore from a file” below, and type your passphrase. It works between Android and iPhone.':
    '3. Deel daar het ontvangen bestand met Sidekick, of gebruik hieronder ‘Herstellen uit een bestand’, en typ je wachtwoordzin. Het werkt tussen Android en iPhone.',
  'A backup is one encrypted file with your chat, memories, people and their voices, facts, notes, reminders, routines, settings, photos and audio. Messages waiting to send are in it too: after a restore each one is a draft, sent only if you tap Send. It needs no account.':
    'Een back-up is één versleuteld bestand met je chat, herinneringen, personen en hun stemmen, feiten, notities, reminders, routines, instellingen, foto’s en audio. Berichten die nog verstuurd moeten worden zitten er ook in: na het herstellen is elk bericht een concept, dat alleen wordt verstuurd als je op Versturen tikt. Er is geen account nodig.',
  'The export is not encrypted. Voiceprints, passwords, keys and sign-ins are not in it.':
    'De export is niet versleuteld. Stemafdrukken, wachtwoorden, sleutels en aanmeldingen zitten er niet in.',
  'Google Drive backup waits until you set a passphrase. Nothing is uploaded without one.':
    'De Google Drive-back-up wacht tot je een wachtzin instelt. Zonder wachtzin wordt niets geüpload.',
  'Delete the older backups that are not encrypted?':
    'De oudere, niet-versleutelde back-ups verwijderen?',
  'They are deleted from your Google Drive for good. The app can’t restore them; on a computer they can still be opened and read.':
    'Ze worden voorgoed uit je Google Drive verwijderd. De app kan ze niet herstellen; op een computer zijn ze nog te openen en te lezen.',
  'Deleted from Google Drive.': 'Uit Google Drive verwijderd.',
  'Not all of them could be deleted. Try again, or delete them in Drive.':
    'Niet alles kon worden verwijderd. Probeer het opnieuw of verwijder ze in Drive.',
  'A backup needs a passphrase: only encrypted backups go to Google Drive. Until you set one, nothing is uploaded.':
    'Een back-up heeft een wachtzin nodig: alleen versleutelde back-ups gaan naar Google Drive. Tot je er een instelt, wordt niets geüpload.',
  'Write the passphrase down. If you forget it, nobody can recover it and the backups can’t be opened.':
    'Schrijf de wachtzin op. Als je hem vergeet, kan niemand hem terughalen en zijn de back-ups niet te openen.',
  'Set a passphrase': 'Een wachtzin instellen',
  'Backups from before are still in your Google Drive, not encrypted. They stay there unless you delete them.':
    'Eerdere back-ups staan nog onversleuteld in je Google Drive. Ze blijven daar als je ze niet verwijdert.',
  'Delete the older backups': 'Oudere back-ups verwijderen',
  'An encrypted backup of everything, to your Google Drive.':
    'Een versleutelde back-up van alles naar je Google Drive.',
  'Save an encrypted backup to your Google Drive, under a passphrase you choose. Sidekick can only see the backup files it made.':
    'Sla een versleutelde back-up op in je Google Drive, met een wachtzin die je zelf kiest. Sidekick ziet alleen de back-upbestanden die het zelf heeft gemaakt.',
  'Save an encrypted backup to your Google Drive, under a passphrase you choose.':
    'Sla een versleutelde back-up op in je Google Drive, met een wachtzin die je zelf kiest.',
  'This was waiting to send when your backup was made. It has not been sent.':
    'Dit bericht moest nog verstuurd worden toen je back-up werd gemaakt. Het is niet verstuurd.',
  'A passphrase is set. It is kept in this phone’s secure keystore so backups can be made without typing it; a restore always asks for it.':
    'Er is een wachtwoordzin ingesteld. Die staat in de beveiligde sleutelopslag van deze telefoon, zodat back-ups kunnen zonder hem te typen; bij herstellen wordt er altijd om gevraagd.',
  'AI model': 'AI-model',
  About: 'Over',
  'About Sidekick': 'Over Sidekick',
  'About them': 'Over deze persoon',
  'About you': 'Over jou',
  'Add a routine': 'Routine toevoegen',
  'Adding calendar events': 'Agenda-afspraken toevoegen',
  Advanced: 'Geavanceerd',
  'Alarms and timers: Set alarms and timers': 'Wekkers en timers: Wekkers en timers zetten',
  'Also save photos I take to the phone’s gallery':
    'Foto’s die ik maak ook in de galerij van de telefoon bewaren',
  'Always allow for this': 'Altijd toestaan voor dit',
  'Always allowed': 'Altijd toegestaan',
  'Read without a card each time. Remove one to be asked again.':
    'Wordt zonder kaart gelezen. Verwijder er een om weer gevraagd te worden.',
  'Ask again before reading {source}': 'Opnieuw vragen voor het lezen van {source}',
  'Always keep free for the phone': 'Altijd vrijhouden voor de telefoon',
  'Answer calls by voice': 'Oproepen met je stem aannemen',
  'App lock': 'App-vergrendeling',
  'App lock asks again': 'App-vergrendeling vraagt opnieuw',
  'Apps Sidekick can use': 'Apps die Sidekick kan gebruiken',
  'Ask Sidekick': 'Vraag het Sidekick',
  'Ask about it': 'Vraag hierover',
  'Ask about “{subject}”': 'Vraag over ‘{subject}’',
  'Asked of them': 'Wat hun gevraagd is',
  Assistant: 'Assistent',
  'At least {count} characters; several words are best. Write it down: without it a backup can’t be opened, and nobody can reset it.':
    'Minstens {count} tekens; meerdere woorden is het beste. Schrijf hem op: zonder kan een back-up niet worden geopend, en niemand kan hem opnieuw instellen.',
  'Attach a file': 'Bestand bijvoegen',
  'Auto-pause': 'Automatisch pauzeren',
  'Back up': 'Back-up maken',
  'Back up to Google Drive now': 'Nu een back-up naar Google Drive maken',
  Backup: 'Back-up',
  'Backup and restore': 'Back-up en herstel',
  'Better models': 'Betere modellen',
  Calendar: 'Agenda',
  'Calendar permission': 'Agendatoestemming',
  'Calendar: Add and change events': 'Agenda: Afspraken toevoegen en wijzigen',
  'Calendar: Read my calendar': 'Agenda: Mijn agenda lezen',
  Camera: 'Camera',
  'Camera & audio': 'Camera en audio',
  'Camera memory': 'Camerageheugen',
  Cancel: 'Annuleren',
  'Change passphrase': 'Wachtwoordzin wijzigen',
  'Choose a folder for the backup…': 'Kies een map voor de back-up…',
  'Choose a model': 'Kies een model',
  'Choose the backup file…': 'Kies het back-upbestand…',
  'Choose which photos': 'Kies welke foto’s',
  'Close camera': 'Camera sluiten',
  'Close the answer': 'Antwoord sluiten',
  'Collecting your data…': 'Je gegevens worden verzameld…',
  Connection: 'Verbinding',
  Connections: 'Verbindingen',
  'Consent mode': 'Toestemmingsmodus',
  Contacts: 'Contacten',
  'Contacts permission': 'Contactentoestemming',
  'Contacts: Answer about birthdays': 'Contacten: Vragen over verjaardagen beantwoorden',
  'Contacts: Save, change and delete contacts (you confirm each one)':
    'Contacten: Contacten opslaan, wijzigen en verwijderen (je bevestigt elk)',
  'Contacts: Look up contacts': 'Contacten: Contacten opzoeken',
  'Conversation notes': 'Gespreksnotities',
  'Delete everything': 'Alles verwijderen',
  'Delete location history': 'Locatiegeschiedenis verwijderen',
  'Delete one source': 'Eén bron verwijderen',
  'Delete the last hour': 'Het laatste uur verwijderen',
  'Delete the picture model': 'Het afbeeldingsmodel verwijderen',
  'Delete today': 'Vandaag verwijderen',
  'Describe camera frames': 'Camerabeelden beschrijven',
  'Do Not Disturb access': 'Toegang tot Niet storen',
  Download: 'Downloaden',
  'Download the picture model': 'Het afbeeldingsmodel downloaden',
  Downloaded: 'Gedownload',
  'Downloading from Google Drive…': 'Downloaden uit Google Drive…',
  Downloads: 'Downloads',
  'Draft text': 'Concepttekst',
  'Draw pictures on this phone.': 'Teken afbeeldingen op deze telefoon.',
  'Driving and walking mode': 'Rij- en loopmodus',
  'Email (Gmail): Send emails from Sidekick': 'E-mail (Gmail): E-mails versturen vanuit Sidekick',
  'Encrypting… keep Sidekick open.': 'Versleutelen… houd Sidekick open.',
  'Exact reminder and routine times': 'Exacte tijden voor reminders en routines',
  'Export everything': 'Alles exporteren',
  Feedback: 'Feedback',
  'Folders and files': 'Mappen en bestanden',
  Forecast: 'Verwachting',
  'Forget my voice': 'Mijn stem vergeten',
  'Forget passphrase on this phone': 'Wachtwoordzin op deze telefoon vergeten',
  'Frames per question': 'Beelden per vraag',
  'Frames per second': 'Beelden per seconde',
  'Get quick fixes': 'Snelle oplossingen ontvangen',
  'Google Drive backup': 'Google Drive-back-up',
  'Google Drive backup: Back up to Google Drive':
    'Google Drive-back-up: Back-up maken naar Google Drive',
  'Google Tasks: Sync with Google Tasks': 'Google Tasks: Synchroniseren met Google Tasks',
  'Got it': 'Begrepen',
  'Hands-free': 'Handsfree',
  'Health: Read health data when asked': 'Gezondheid: Gezondheidsgegevens lezen als ik erom vraag',
  'Home-screen widget': 'Widget op het startscherm',
  'How Sidekick talks, listens and answers.': 'Hoe Sidekick praat, luistert en antwoordt.',
  'Image detail': 'Beelddetail',
  'Inputs and outputs': 'In- en uitvoer',
  'Instructions only': 'Alleen instructies',
  'Interpreter languages': 'Tolktalen',
  Keep: 'Bewaren',
  'Keep camera stills for': 'Camerabeelden bewaren voor',
  'Keep conversation audio for': 'Gespreksaudio bewaren voor',
  'Low-power camera': 'Zuinige camera',
  'Keep filming when the phone is locked': 'Blijven filmen als de telefoon vergrendeld is',
  'Keep memories for': 'Herinneringen bewaren voor',
  'Keep periods': 'Bewaartermijnen',
  'Keep video for': 'Video bewaren voor',
  Language: 'Taal',
  Languages: 'Talen',
  'Offline knowledge': 'Offline kennis',
  'Wikipedia, travel guides, a dictionary and places on this phone, for answers without internet.':
    'Wikipedia, reisgidsen, een woordenboek en plaatsen op deze telefoon, voor antwoorden zonder internet.',
  'Language packs': 'Taalpakketten',
  'Language packs when travelling': 'Taalpakketten onderweg',
  'Languages Sidekick can speak and hear without internet.':
    'Talen die Sidekick zonder internet kan spreken en verstaan.',
  'Languages your iPhone can speak and hear without internet.':
    'Talen die je iPhone zonder internet kan spreken en verstaan.',
  'When you travel': 'Als je reist',
  'Large downloads on mobile data': 'Grote downloads via mobiele data',
  Licences: 'Licenties',
  'Live camera on. Tap to stop.': 'Live camera aan. Tik om te stoppen.',
  'Live conversation notes': 'Live gespreksnotities',
  Location: 'Locatie',
  'Looking in Google Drive…': 'Zoeken in Google Drive…',
  'Lowest battery for reading': 'Laagste batterijniveau voor lezen',
  'Make pictures': 'Afbeeldingen maken',
  'Maps and directions: Open directions': 'Kaarten en routes: Route openen',
  'Measure the AI chip again': 'De AI-chip opnieuw meten',
  Memory: 'Geheugen',
  'Messages: Read new messages when asked':
    'Berichten: Nieuwe berichten voorlezen als ik erom vraag',
  'Messages: Read texts and send them directly (when Sidekick is your assistant)':
    'Berichten: Sms’jes lezen en direct versturen (als Sidekick je assistent is)',
  'Messages: Reply from Sidekick (through the notification)':
    'Berichten: Antwoorden vanuit Sidekick (via de melding)',
  'Messages: Write new messages (opens the app ready to send)':
    'Berichten: Nieuwe berichten schrijven (opent de app, klaar om te versturen)',
  Microphone: 'Microfoon',
  Model: 'Model',
  'Modify system settings': 'Systeeminstellingen wijzigen',
  'Move to a new phone': 'Overstappen naar een nieuwe telefoon',
  'Music and media: Control playback': 'Muziek en media: Afspelen bedienen',
  "Music and media: Say what's playing": 'Muziek en media: Zeggen wat er speelt',
  'Mute this answer': 'Dit antwoord dempen',
  Name: 'Naam',
  'News feeds': 'Nieuwsfeeds',
  'Next version': 'Volgende versie',
  'No encrypted backups in Google Drive yet. Backups made before a passphrase was set can’t be restored in the app.':
    'Nog geen versleutelde back-ups in Google Drive. Back-ups van voordat er een wachtwoordzin was, kunnen niet in de app worden hersteld.',
  'Not in it: the AI models (they download again), video, sign-ins, the location history and the places you named (a memory still says where it was made), and the folders you picked for Phone search (pick them again after a restore).':
    'Zit er niet in: de AI-modellen (die worden opnieuw gedownload), video, aanmeldingen, de locatiegeschiedenis en de plaatsen die je een naam gaf (een herinnering vermeldt nog wel waar die is gemaakt), en de mappen die je koos voor Zoeken op de telefoon (kies ze opnieuw na het herstellen).',
  'Not now': 'Niet nu',
  'Not on iPhone yet.': 'Nog niet op iPhone.',
  Note: 'Notitie',
  Notes: 'Notities',
  'Notes and recaps': 'Notities en terugblikken',
  'Notification access': 'Toegang tot meldingen',
  Notifications: 'Meldingen',
  'Notifications: Read notifications when asked':
    'Meldingen: Meldingen voorlezen als ik erom vraag',
  'Off the record': 'Vertrouwelijk',
  'On this phone': 'Op deze telefoon',
  'Online lookup': 'Online opzoeken',
  'Open chat': 'Chat openen',
  'Opening and checking the backup…': 'Back-up openen en controleren…',
  'Other apps: Rides': 'Andere apps: Ritten',
  'Other apps: Search and Waze': 'Andere apps: Zoeken en Waze',
  Passphrase: 'Wachtwoordzin',
  'Passphrase again': 'Wachtwoordzin nogmaals',
  'Passphrase of this backup': 'Wachtwoordzin van deze back-up',
  'Passphrase set. Write it down somewhere safe.':
    'Wachtwoordzin ingesteld. Schrijf hem op een veilige plek op.',
  'Pause reading': 'Lezen pauzeren',
  People: 'Personen',
  'Permission to change contacts': 'Toestemming om contacten te wijzigen',
  Person: 'Persoon',
  'Phone assistant': 'Telefoonassistent',
  'Phone calls: Call straight away (no dialler step)':
    'Telefoongesprekken: Meteen bellen (zonder kiesscherm)',
  'Phone calls: Who called and missed calls (when Sidekick is your assistant)':
    'Telefoongesprekken: Wie er belde en gemiste oproepen (als Sidekick je assistent is)',
  'Phone camera': 'Camera van de telefoon',
  'Phone controls: Do Not Disturb': 'Telefoonbediening: Niet storen',
  'Phone controls: Open Wi-Fi, Bluetooth, data and airplane switches':
    'Telefoonbediening: Schakelaars voor wifi, bluetooth, data en vliegtuigmodus openen',
  'Phone controls: Open apps by name': 'Telefoonbediening: Apps openen op naam',
  'Phone controls: Play songs, albums and podcasts by name':
    'Telefoonbediening: Nummers, albums en podcasts afspelen op naam',
  'Phone controls: Screen brightness, rotation and timeout':
    'Telefoonbediening: Schermhelderheid, rotatie en time-out',
  'Phone controls: Torch': 'Telefoonbediening: Zaklamp',
  'Phone controls: Volume and ringer': 'Telefoonbediening: Volume en beltoon',
  'Phone features': 'Telefoonfuncties',
  'Phone info: Battery, storage and phone status':
    'Telefooninfo: Batterij, opslag en telefoonstatus',
  'Phone info: Find my phone (rings for 30 s)':
    'Telefooninfo: Mijn telefoon vinden (gaat 30 s over)',
  'Phone info: Read and copy the clipboard': 'Telefooninfo: Het klembord lezen en kopiëren',
  'Phone info: Screen time per app': 'Telefooninfo: Schermtijd per app',
  'Phone info: Steps (from the phone’s step counter)':
    'Telefooninfo: Stappen (van de stappenteller van de telefoon)',
  'Phone search': 'Zoeken op de telefoon',
  Photo: 'Foto',
  'Photo folders': 'Fotomappen',
  Photos: 'Foto’s',
  'Photos you ask about.': 'Foto’s waarover je iets vraagt.',
  'Photos, folders and files Sidekick may search.':
    'Foto’s, mappen en bestanden die Sidekick mag doorzoeken.',
  'Pick a part': 'Kies een deel',
  'Picked files': 'Gekozen bestanden',
  'Picked folders': 'Gekozen mappen',
  'Places where listening pauses': 'Plekken waar het luisteren pauzeert',
  'Previous version': 'Vorige versie',
  Privacy: 'Privacy',
  'Privacy policy': 'Privacybeleid',
  'Quick Settings tile': 'Tegel voor Snelle instellingen',
  'Quick ways to ask': 'Snelle manieren om iets te vragen',
  'Quiet hours': 'Stille uren',
  'Quiet hours end': 'Einde stille uren',
  'Quiet hours start': 'Begin stille uren',
  'Read aloud': 'Voorlezen',
  'Read back before sending': 'Voorlezen voor het versturen',
  'Read new messages aloud': 'Nieuwe berichten voorlezen',
  'Read photos on battery': 'Foto’s lezen op de batterij',
  Reading: 'Lezen',
  'Recent conversations': 'Recente gesprekken',
  Recommended: 'Aanbevolen',
  'Remember conversations': 'Gesprekken onthouden',
  'Remember photos': 'Foto’s onthouden',
  'Remember where I was': 'Onthouden waar ik was',
  Reminders: 'Reminders',
  'Reminders permission': 'Toestemming voor reminders',
  'Remove screenshot': 'Schermafbeelding verwijderen',
  'Remove the photo index': 'De foto-index verwijderen',
  'Replace in the app': 'Vervangen in de app',
  'Replace what is on this phone?': 'Vervangen wat er op deze telefoon staat?',
  Reset: 'Opnieuw instellen',
  Restore: 'Herstellen',
  'Restore from Google Drive': 'Herstellen uit Google Drive',
  'Restore from a file': 'Herstellen uit een bestand',
  'Restore this backup': 'Deze back-up herstellen',
  'Restored {rows} items and {files} files. Restarting Sidekick…':
    '{rows} items en {files} bestanden hersteld. Sidekick start opnieuw…',
  'Restored {rows} items and 1 file. Restarting Sidekick…':
    '{rows} items en 1 bestand hersteld. Sidekick start opnieuw…',
  'Restored. Close Sidekick and open it again to see your data.':
    'Hersteld. Sluit Sidekick en open het opnieuw om je gegevens te zien.',
  'Restoring replaces the chat, memories, people, notes, reminders and settings Sidekick holds on this phone with the backup. This can’t be undone.':
    'Herstellen vervangt de chat, herinneringen, personen, notities, reminders en instellingen die Sidekick op deze telefoon bewaart door de back-up. Dit kan niet ongedaan worden gemaakt.',
  'Restoring replaces what Sidekick holds on this phone with the backup, then restarts Sidekick. Backups from an older version of the app can be restored.':
    'Herstellen vervangt wat Sidekick op deze telefoon bewaart door de back-up en start Sidekick daarna opnieuw. Back-ups van een oudere versie van de app kunnen worden hersteld.',
  'Restoring…': 'Herstellen…',
  Retry: 'Opnieuw',
  Routines: 'Routines',
  Save: 'Opslaan',
  'Save a backup file': 'Een back-upbestand opslaan',
  'Save sheet': 'Blad opslaan',
  Saved: 'Opgeslagen',
  'Screenshot. Drag a box over the part to ask about.':
    'Schermafbeelding. Sleep een kader over het deel waarover je iets wilt vragen.',
  'Scroll to the latest message': 'Naar het nieuwste bericht',
  'Search folders I choose': 'Zoeken in mappen die ik kies',
  'Search my photos': 'Mijn foto’s doorzoeken',
  Send: 'Versturen',
  'Send a backup to another phone': 'Een back-up naar een andere telefoon sturen',
  Sending: 'Versturen',
  'Set a passphrase first.': 'Stel eerst een wachtwoordzin in.',
  'Set passphrase': 'Wachtwoordzin instellen',
  Settings: 'Instellingen',
  Share: 'Delen',
  'Show conversation': 'Gesprek tonen',
  Sidekick: 'Sidekick',
  'Smart home': 'Slim huis',
  'Smart home connection': 'Verbinding met slim huis',
  Mail: 'E-mail',
  'Mail connection': 'E-mailverbinding',
  Sound: 'Geluid',
  'Speak answers': 'Antwoorden uitspreken',
  'Speech speed': 'Spreeksnelheid',
  Speed: 'Snelheid',
  'Speed test': 'Snelheidstest',
  Stop: 'Stoppen',
  'Stop asking about this': 'Hier niet meer over vragen',
  'Stop dictating': 'Dicteren stoppen',
  'Stop listening by itself when I pause': 'Vanzelf stoppen met luisteren als ik pauzeer',
  'Spoken answers off. Tap to turn on.': 'Gesproken antwoorden uit. Tik om in te schakelen.',
  'Spoken answers on. Tap to mute.': 'Gesproken antwoorden aan. Tik om te dempen.',
  'Stop speaking and mute answers': 'Stop met spreken en demp antwoorden',
  'Show the whole answer': 'Toon het hele antwoord',
  'Stop reading aloud': 'Stoppen met voorlezen',
  Storage: 'Opslag',
  'Suggest follow-ups': 'Vervolgvragen voorstellen',
  'Suggest private facts': 'Privéfeiten voorstellen',
  'Take photo': 'Foto maken',
  'Technical options most people never need.':
    'Technische opties die de meeste mensen nooit nodig hebben.',
  Terms: 'Voorwaarden',
  'That passphrase doesn’t open this backup. Check it and try again.':
    'Die wachtwoordzin opent deze back-up niet. Controleer hem en probeer het opnieuw.',
  'The backup file is damaged or incomplete. Nothing was changed.':
    'Het back-upbestand is beschadigd of onvolledig. Er is niets gewijzigd.',
  'The passphrase was removed from this phone. Earlier backups still need it.':
    'De wachtwoordzin is van deze telefoon verwijderd. Eerdere back-ups hebben hem nog nodig.',
  'The phone couldn’t read or write the file. Nothing was changed.':
    'De telefoon kon het bestand niet lezen of schrijven. Er is niets gewijzigd.',
  'The phone’s apps Sidekick can use for you.':
    'De apps op de telefoon die Sidekick voor je kan gebruiken.',
  'The two don’t match yet.': 'De twee komen nog niet overeen.',
  'There is not enough free storage on the phone for this.':
    'Er is hiervoor niet genoeg vrije opslag op de telefoon.',
  'Things Sidekick does by itself.': 'Wat Sidekick uit zichzelf doet.',
  'This backup was made by a newer Sidekick. Update the app, then restore.':
    'Deze back-up is gemaakt door een nieuwere Sidekick. Werk de app bij en herstel daarna.',
  'This file is not a Sidekick backup.': 'Dit bestand is geen Sidekick-back-up.',
  'This version of the app can’t do backups yet. Update Sidekick from the store.':
    'Deze versie van de app kan nog geen back-ups maken. Werk Sidekick bij via de store.',
  Timeline: 'Tijdlijn',
  'Try again': 'Opnieuw proberen',
  'Understand other languages around me': 'Andere talen om me heen begrijpen',
  'Usage access': 'Toegang tot gebruiksgegevens',
  'Use this part': 'Dit deel gebruiken',
  'Version, what’s new, privacy policy and feedback.':
    'Versie, wat er nieuw is, privacybeleid en feedback.',
  'Vibrate on send and listen': 'Trillen bij versturen en luisteren',
  Voice: 'Stem',
  'Voice for answers': 'Stem voor antwoorden',
  'Voice typing keyboard': 'Toetsenbord voor spraakinvoer',
  'Wake word': 'Wekwoord',
  'What Sidekick did': 'Wat Sidekick heeft gedaan',
  'What Sidekick remembers about you.': 'Wat Sidekick over jou onthoudt.',
  'What is kept, what goes online, and deleting.':
    'Wat wordt bewaard, wat online gaat, en verwijderen.',
  'What the camera and microphone remember.': 'Wat de camera en de microfoon onthouden.',
  'What this phone can and can’t do.': 'Wat deze telefoon wel en niet kan.',
  'What uses space and how long things are kept.':
    'Wat ruimte inneemt en hoe lang dingen worden bewaard.',
  'What was said': 'Wat er is gezegd',
  "What's new": 'Wat is er nieuw',
  'Where notes go': 'Waar notities naartoe gaan',
  'Where reminders go': 'Waar reminders naartoe gaan',
  'You choose the folder. Keep the file somewhere other than this phone.':
    'Jij kiest de map. Bewaar het bestand ook ergens anders dan op deze telefoon.',
  'Your automations: Run my automations by name':
    'Je automatiseringen: Mijn automatiseringen starten op naam',
  'Your data': 'Je gegevens',
  'Your data sources': 'Je gegevensbronnen',
  'Your own search server': 'Je eigen zoekserver',
  'Ask before using other apps': 'Vragen voor andere apps worden gebruikt',
  'Keep small pictures for': 'Kleine afbeeldingen bewaren voor',
  'Location permission': 'Locatietoestemming',
  'Notifications permission': 'Meldingstoestemming',
  'Permission to start calls': 'Toestemming om te bellen',
  'Photos permission': 'Fototoestemming',
  'Apps Sidekick may read': 'Apps die Sidekick mag lezen',
  'Stop filming': 'Stop met filmen',
  'Delete a stretch of time': 'Een periode verwijderen',
  '{n} s': '{n} s',
  '{n} min': '{n} min',
  'About {time}': 'Ongeveer {time}',
  'Finding it on your phone': 'Zoeken op je telefoon',
  Writing: 'Schrijven',
  'Looking it up': 'Opzoeken',
  'Working it out': 'Uitrekenen',
  'Setting it up': 'Instellen',
  'Working on it': 'Bezig',
  'Waiting for its turn': 'Wacht op zijn beurt',
  'Needs you': 'Heeft jou nodig',
  'Done in {time}': 'Klaar in {time}',
  'Stopped when the app closed': 'Gestopt toen de app sloot',
  'Could not finish': 'Kon niet worden afgerond',
  Stopped: 'Gestopt',
  'A step did not work': 'Een stap werkte niet',
  'Switching to your chat…': 'Overschakelen naar je chat…',
  'Finishing a task step, then answering…': 'Ik rond een taakstap af en antwoord dan…',
  'Run again': 'Opnieuw uitvoeren',
  Done: 'Klaar',
  Failed: 'Mislukt',
  Running: 'Bezig',
  Tasks: 'Taken',
  'Nothing running. Ask for something with several steps and it runs here.':
    'Er loopt niets. Vraag iets met meerdere stappen en het draait hier.',
  'Notify me about tasks': 'Mij op de hoogte brengen van taken',
  'Tasks, {n} open': 'Taken, {n} open',
  'Draft ready': 'Concept klaar',
  'Could be downloaded': 'Kan worden gedownload',
  'Voice chat': 'Spraakchat',
  'Stop voice chat': 'Spraakchat stoppen',
  'Voice chat: listening': 'Spraakchat: ik luister',
  Mute: 'Dempen',
  Unmute: 'Dempen opheffen',
  'Voice chat: muted': 'Spraakchat: gedempt',
  'Voice chat: speaking': 'Spraakchat: ik spreek',
  'Voice chat: thinking': 'Spraakchat: ik denk na',
  'Talk back and forth: I listen, answer out loud and listen again':
    'Heen en weer praten: ik luister, antwoord hardop en luister weer',
  'Opens the camera full screen to take one photo':
    'Opent de camera op volledig scherm voor één foto',
  Context: 'Context',
  'Context: hearing on, seeing off': 'Context: horen aan, zien uit',
  'Context: hearing off, seeing on': 'Context: horen uit, zien aan',
  'Context: hearing on, seeing on': 'Context: horen aan, zien aan',
  'Context: hearing off, seeing off': 'Context: horen uit, zien uit',
  'Context: seeing on': 'Context: zien aan',
  'Context: seeing off': 'Context: zien uit',
  'Context is how Sidekick understands what is going on around you.':
    'Context is hoe Sidekick begrijpt wat er om je heen gebeurt.',
  Hearing: 'Horen',
  'Listens for your wake word and remembers what is said around you.':
    'Luistert naar je activeringswoord en onthoudt wat er om je heen gezegd wordt.',
  Seeing: 'Zien',
  'Looks through the camera and remembers what it sees.':
    'Kijkt door de camera en onthoudt wat hij ziet.',
  'All of it stays on this phone. Nothing is uploaded.':
    'Alles blijft op deze telefoon. Er wordt niets geüpload.',
  'Seeing is on: I keep looking through the camera and remember what I see, until you switch it off in Context. The camera at the bottom takes just one photo.':
    'Zien staat aan: ik blijf door de camera kijken en onthoud wat ik zie, tot je het uitzet bij Context. De camera onderaan maakt maar één foto.',
  More: 'Meer',
  'Live captions': 'Live-ondertitels',
  'What Sidekick remembers: you, people, notes, timeline.':
    'Wat Sidekick onthoudt: jij, mensen, notities, tijdlijn.',
  'Subtitles of speech or phone sound on screen, right now. Not saved like Context.':
    'Ondertitels op het scherm van spraak of telefoongeluid, nu meteen. Wordt niet bewaard zoals Context.',
  'Nothing in this chat is saved while it is on':
    'Zolang dit aan staat, wordt niets van deze chat bewaard',
  'A recording is still being saved': 'Een opname wordt nog opgeslagen',
  'Ask off the record': 'Vraag zonder opslag',
  Close: 'Sluiten',
  'Go offline': 'Offline gaan',
  'Handing this to a task, about {time}.': 'Ik geef dit door aan een taak, ongeveer {time}.',
  Leave: 'Verlaten',
  'Leave off the record?': 'Zonder opslag verlaten?',
  'Leave voice chat?': 'Spraakchat verlaten?',
  'Off the record · {time}': 'Zonder opslag · {time}',
  'Off the record. Nothing here is saved.': 'Zonder opslag. Hier wordt niets bewaard.',
  'Off the record: not saved, and gone when you leave':
    'Zonder opslag: niets wordt bewaard en alles is weg als je vertrekt',
  'Online tasks are still running. Go offline and stop them?':
    'Er lopen nog online taken. Offline gaan en ze stoppen?',
  'Opens the photos full screen': "Opent de foto's op volledig scherm",
  'Opens the task': 'Opent de taak',
  'Photo {n} of {total}': 'Foto {n} van {total}',
  'Something is still running here. Leaving ends this chat and nothing from it is kept.':
    'Hier loopt nog iets. Als je vertrekt, stopt deze chat en wordt niets bewaard.',
  Task: 'Taak',
  'Task: {name}': 'Taak: {name}',
  'The answer being given will stop.': 'Het antwoord dat nu wordt gegeven stopt.',
  'Turn off': 'Uitzetten',
  'Turning Context off now can cut it short. Turn it off anyway?':
    'Context nu uitzetten kan de opname afkappen. Toch uitzetten?',
  '{n} photos': "{n} foto's",
  'Delete this moment': 'Dit moment verwijderen',
  'Not this one': 'Niet deze',
  Brightness: 'Helderheid',
  'Choose from the gallery': 'Kiezen uit de galerij',
  'Flash off': 'Flits uit',
  'Flash on': 'Flits aan',
  'Flash when it is dark': 'Flits bij weinig licht',
  'Grid lines': 'Rasterlijnen',
  Light: 'Zaklamp',
  'Photo mode': 'Fotomodus',
  'Recording {time}': 'Opnemen {time}',
  Retake: 'Opnieuw',
  'Self-timer off': 'Zelfontspanner uit',
  'Self-timer {n} seconds': 'Zelfontspanner {n} seconden',
  'Start filming': 'Opname starten',
  'Telephoto camera': 'Telecamera',
  'The photo waits for you to use it or retake it. Hold to save it to memory with a voice note instead.':
    'De foto wacht tot je hem gebruikt of opnieuw neemt. Houd ingedrukt om hem met een spraaknotitie in het geheugen op te slaan.',
  'The photo you took': 'De genomen foto',
  'Use photo': 'Foto gebruiken',
  'Use the back camera': 'Achtercamera gebruiken',
  'Use the front camera': 'Voorcamera gebruiken',
  Video: 'Video',
  'Video mode': 'Videomodus',
  'Wide camera': 'Groothoekcamera',
  'Zoom {zoom}': 'Zoom {zoom}',
  'Drag a box over the part you want to ask about.':
    'Sleep een kader over het deel waarover je wilt vragen.',
  'Let Sidekick read the text on your screen?': 'Sidekick de tekst op je scherm laten lezen?',
  'Sidekick uses Android’s Accessibility service to read the text shown on your screen, including text from other apps, such as messages, web pages and emails, when you ask it a question like “what’s on my screen?” or “summarise this”. It does this only when you ask. It does not tap, type or change anything in other apps, and it does not take screenshots with this service.':
    'Sidekick gebruikt de toegankelijkheidsservice van Android om de tekst op je scherm te lezen, ook van andere apps, zoals berichten, webpagina’s en e-mails, als je een vraag stelt als “wat staat er op mijn scherm?” of “vat dit samen”. Dat gebeurt alleen als je het vraagt. Sidekick tikt, typt of verandert niets in andere apps en maakt met deze service geen schermafbeeldingen.',
  'The text is read and answered on your phone by Sidekick’s on-device model. It is not sent to us or to anyone else, and Sidekick has no servers. It is kept only until you close the answer (up to 2 hours for “recent screens”; you can clear it any time). Some apps hide their text from every app that is not a screen reader; Sidekick will not see that. You can exclude apps in Settings, and switch this off any time in Android’s Accessibility settings.':
    'De tekst wordt op je telefoon gelezen en beantwoord door het model van Sidekick. Hij wordt niet naar ons of iemand anders gestuurd, en Sidekick heeft geen servers. Hij wordt alleen bewaard totdat je het antwoord sluit (maximaal 2 uur voor “recente schermen”; je kunt hem altijd wissen). Sommige apps verbergen hun tekst voor elke app die geen schermlezer is; Sidekick ziet dat niet. Je kunt apps uitsluiten in Instellingen en dit altijd uitzetten in de toegankelijkheidsinstellingen van Android.',
  'This is not an accessibility tool. Android will warn that the service can “see what’s on your screen”. That is correct: it can see it, and this is the only way Sidekick uses that access.':
    'Dit is geen toegankelijkheidshulpmiddel. Android waarschuwt dat de service kan “zien wat er op je scherm staat”. Dat klopt: hij kan het zien, en dit is de enige manier waarop Sidekick die toegang gebruikt.',
  'Agree and continue': 'Akkoord en verder',
  'Let Sidekick remember what you see on screen?':
    'Sidekick laten onthouden wat je op het scherm ziet?',
  'Sidekick can also remember the text you see in apps, so you can search it later (“what did Sam say about the book?”). While this is on, it reads the text of each screen you look at, not only when you ask. It keeps it on this phone, encrypted, for 7 days (you choose), skips password fields and the apps you exclude, and deletes it when you tell it to.':
    'Sidekick kan ook de tekst onthouden die je in apps ziet, zodat je er later in kunt zoeken (“wat zei Sam over het boek?”). Zolang dit aanstaat, leest het de tekst van elk scherm waar je naar kijkt, niet alleen als je het vraagt. Het bewaart die versleuteld op deze telefoon, 7 dagen lang (jij kiest), slaat wachtwoordvelden en uitgesloten apps over en wist alles als je dat zegt.',
  'It is not included in backups or in Export everything unless you turn that on. Nothing is sent anywhere. This is off until you agree below.':
    'Het zit niet in back-ups of in “Alles exporteren”, tenzij je dat aanzet. Er wordt niets verstuurd. Dit staat uit totdat je hieronder akkoord gaat.',
  'Turn it on in Android': 'Zet het aan in Android',
  'Android opens its Accessibility settings. Find Sidekick (under Downloaded apps or Installed apps), turn it on and confirm. Android will warn you; that is the warning explained on the last screen.':
    'Android opent de toegankelijkheidsinstellingen. Zoek Sidekick (onder “Gedownloade apps” of “Geïnstalleerde apps”), zet het aan en bevestig. Android waarschuwt je; dat is de waarschuwing die op het vorige scherm is uitgelegd.',
  'Open Android settings': 'Android-instellingen openen',
  'Reading {n} of {m}': 'Voorlezen {n} van {m}',
  'Back a bit': 'Een stukje terug',
  'Resume reading aloud': 'Voorlezen hervatten',
  'Pause reading aloud': 'Voorlezen pauzeren',
  'Skip ahead': 'Vooruit springen',
  'Remember this': 'Onthoud dit',
  Erase: 'Wissen',
  'There is no photo to erase from. Ask Sidekick about a photo, then tap “Brush over it”.':
    'Er is geen foto om uit te wissen. Vraag Sidekick iets over een foto en tik dan op “Brush over it”.',
  '1 day': '1 dag',
  '1 download takes about {size} on this phone. {free} is free.':
    '1 download neemt ongeveer {size} in beslag op deze telefoon. {free} is vrij.',
  '1 memory': '1 herinnering',
  '1 screen kept.': '1 scherm bewaard.',
  'A note needs some words.': 'Een notitie heeft wat tekst nodig.',
  'A one-time download of {size}; you can leave the app while it runs.':
    'Eenmalige download van {size}; je kunt de app verlaten terwijl dit loopt.',
  'About 1 minute left': 'Nog ongeveer 1 minuut',
  'About {h} h {m} min left': 'Nog ongeveer {h} u {m} min',
  'About {n} minutes left': 'Nog ongeveer {n} minuten',
  'Action items are offered as follow-ups in Memory › To-dos; nothing is used until you approve it.':
    'Actiepunten worden aangeboden als vervolgacties onder Geheugen › Taken; er wordt niets gebruikt voordat je het goedkeurt.',
  Add: 'Toevoegen',
  'Add Documents': 'Documenten toevoegen',
  'Add Quick Settings tile': 'Tegel aan Snelle instellingen toevoegen',
  'Add a time for this reminder first.': 'Voeg eerst een tijd toe aan deze herinnering.',
  'Add an app (package name)': 'App toevoegen (pakketnaam)',
  'Add another folder': 'Nog een map toevoegen',
  'Add another photo folder': 'Nog een fotomap toevoegen',
  'Add camera photos': 'Camerafoto’s toevoegen',
  'Add feed': 'Feed toevoegen',
  'Add files': 'Bestanden toevoegen',
  'Add files from Downloads': 'Bestanden uit Downloads toevoegen',
  'Add home-screen widget': 'Widget aan beginscherm toevoegen',
  'Add one in Settings › Accessibility › Spoken Content › Voices.':
    'Voeg er een toe via Instellingen › Toegankelijkheid › Gesproken content › Stemmen.',
  'Add screenshots': 'Schermafbeeldingen toevoegen',
  'Address of your Home Assistant box': 'Adres van je Home Assistant-box',
  'Adds this routine': 'Voegt deze routine toe',
  'Agree and download ({size} GB)': 'Akkoord en downloaden ({size} GB)',
  'Agreed to notes: what they say is remembered.':
    'Heeft ingestemd met notities: wat ze zeggen wordt onthouden.',
  Allow: 'Toestaan',
  'Allow exact reminder times': 'Exacte herinneringstijden toestaan',
  'Allow location': 'Locatie toestaan',
  'Allow only some photos': 'Alleen enkele foto’s toestaan',
  'Allow the rest': 'De rest toestaan',
  'Allow ticked': 'Aangevinkte toestaan',
  'Allow {name}': '{name} toestaan',
  'Allow “Sidekick memory” in the phone’s settings':
    '‘Sidekick-geheugen’ toestaan in de instellingen van de telefoon',
  Allowed: 'Toegestaan',
  'An assistant that sees and hears what you do, remembers it, and answers questions about it.':
    'Een assistent die ziet en hoort wat je doet, het onthoudt en vragen erover beantwoordt.',
  'An assistant you ask by voice or text. Show it a photo or tell it something, and it remembers and answers questions about it.':
    'Een assistent die je met stem of tekst iets vraagt. Laat een foto zien of vertel iets, en hij onthoudt het en beantwoordt vragen erover.',
  'Anything to remember about {name}': 'Iets om te onthouden over {name}',
  'Apple Home is blocked for Sidekick: allow it under Settings → Privacy & Security → HomeKit.':
    'Apple Woning is geblokkeerd voor Sidekick: sta het toe via Instellingen → Privacy en beveiliging → HomeKit.',
  'Apple Home: the first time you ask, iPhone asks whether Sidekick may use your home. Commands go from this iPhone to your accessories through Apple Home and nowhere else.':
    'Apple Woning: de eerste keer vraagt de iPhone of Sidekick je woning mag gebruiken. Opdrachten gaan van deze iPhone via Apple Woning naar je accessoires en nergens anders heen.',
  Approve: 'Goedkeuren',
  'Apps that are never read': 'Apps die nooit worden gelezen',
  'Ask Sidekick to draw something and it makes the picture on this phone.':
    'Vraag Sidekick iets te tekenen en het maakt de afbeelding op deze telefoon.',
  'Ask about this': 'Hier iets over vragen',
  'Ask about, summarise or translate what is on your screen, from the tile, widget or voice':
    'Stel vragen over, vat samen of vertaal wat op je scherm staat, via de tegel, de widget of je stem',
  'Ask “what’s on my screen?”, “summarise this” or “translate this”, pull out dates, addresses and tracking numbers, have a reply drafted, or hear a page read aloud, from the Read my screen tile, the widget or by voice, without making Sidekick your phone’s assistant. It only reads: it never taps, types or changes anything in other apps, takes no screenshots, and nothing leaves your phone.':
    'Vraag ‘wat staat er op mijn scherm?’, ‘vat dit samen’ of ‘vertaal dit’, haal datums, adressen en trackingnummers eruit, laat een antwoord opstellen of een pagina voorlezen, via de tegel Mijn scherm lezen, de widget of je stem, zonder van Sidekick de assistent van je telefoon te maken. Het leest alleen: het tikt, typt of wijzigt nooit iets in andere apps, maakt geen schermafbeeldingen en niets verlaat je telefoon.',
  'Audio no longer kept': 'Audio niet meer bewaard',
  Available: 'Beschikbaar',
  'Back 5 seconds': '5 seconden terug',
  'Back to moment': 'Terug naar het moment',
  'Back up now': 'Nu back-uppen',
  'Backed up to Google Drive.': 'Geback-upt naar Google Drive.',
  'Backing up…': 'Back-up wordt gemaakt…',
  'Backup failed; see the chat.': 'Back-up mislukt; zie de chat.',
  'Being tracked': 'Wordt bijgehouden',
  'Brush over what to remove, a little wider than it, then tap Erase.':
    'Streek over wat weg moet, iets breder dan het zelf, en tik dan op Wissen.',
  'By downloading you agree to the terms below.':
    'Door te downloaden ga je akkoord met de voorwaarden hieronder.',
  'Calendar permission was not given.': 'De agendatoestemming is niet gegeven.',
  'Captions could not start.': 'De ondertiteling kon niet starten.',
  'Checking…': 'Controleren…',
  'Choose a folder for the export…': 'Kies een map voor de export…',
  'Choose a screenshot': 'Kies een schermafbeelding',
  'Choose in the screen that opened, then come back.':
    'Kies in het scherm dat openging en kom dan terug.',
  'Close captions': 'Ondertiteling sluiten',
  'Close this tip': 'Deze tip sluiten',
  'Connected. Smart home is on.': 'Verbonden. Slim huis staat aan.',
  'Contacts permission was not given.': 'De contactentoestemming is niet gegeven.',
  'Contrast: high': 'Contrast: hoog',
  'Contrast: normal': 'Contrast: normaal',
  'Couldn’t keep that.': 'Dat kon niet worden bewaard.',
  'Couldn’t open settings.': 'De instellingen konden niet worden geopend.',
  'Couldn’t open the calendar.': 'De agenda kon niet worden geopend.',
  'Couldn’t open the photo.': 'De foto kon niet worden geopend.',
  'Couldn’t open the picker.': 'De kiezer kon niet worden geopend.',
  'Couldn’t read that time': 'Die tijd kon niet worden gelezen',
  Delete: 'Verwijderen',
  'Delete all': 'Alles verwijderen',
  'Delete all screen memories': 'Alle schermherinneringen verwijderen',
  'Delete all screen memories?': 'Alle schermherinneringen verwijderen?',
  'Delete memory': 'Herinnering verwijderen',
  'Delete this note': 'Deze notitie verwijderen',
  'Delete this place?': 'Deze plek verwijderen?',
  'Delete this row': 'Deze rij verwijderen',
  'Delete {name}': '{name} verwijderen',
  'Delete {name} and everything they said': '{name} en alles wat is gezegd verwijderen',
  'Delete {name}?': '{name} verwijderen?',
  Dismiss: 'Negeren',
  'Done speaking': 'Klaar met praten',
  'Done: if it isn’t right, undo or brush a bit wider.':
    'Klaar: als het niet goed is, maak het ongedaan of streek iets breder.',
  'Download now': 'Nu downloaden',
  'Download progress': 'Downloadvoortgang',
  'Download {size} now on mobile data, or wait for Wi-Fi?':
    '{size} nu downloaden via mobiele data of wachten op wifi?',
  'Downloading the picture model': 'Afbeeldingsmodel wordt gedownload',
  'Downloading {name}': '{name} wordt gedownload',
  'Due {when}': 'Vervalt {when}',
  'Each chip is timed on your next question.': 'Elke chip wordt getimed bij je volgende vraag.',
  Edit: 'Bewerken',
  Email: 'E-mail',
  'English ⇄ {name}': 'Engels ⇄ {name}',
  'Erase more': 'Meer wissen',
  'Every weekday at 8am brief me': 'Elke werkdag om 8 uur geef me een overzicht',
  'Everything Sidekick did for you, newest first. Nothing is kept here while you are off the record.':
    'Alles wat Sidekick voor je deed, nieuwste eerst. Zolang je vertrouwelijk bent, wordt hier niets bewaard.',
  'Everything works with no internet, even in airplane mode. Only web search goes online, and only if you turn it on.':
    'Alles werkt zonder internet, ook in vliegtuigmodus. Alleen zoeken op het web gaat online, en alleen als je dat aanzet.',
  'Export everything first': 'Eerst alles exporteren',
  '1 file could not be read and is not in it.':
    '1 bestand kon niet worden gelezen en zit er niet in.',
  '{n} files could not be read and are not in it.':
    '{n} bestanden konden niet worden gelezen en zitten er niet in.',
  'Export stopped. Nothing was saved.': 'Export gestopt. Er is niets opgeslagen.',
  'There is not enough free storage for the export, so nothing was saved. Free some space or pick another folder, then try again.':
    'Er is niet genoeg vrije opslag voor de export, dus er is niets opgeslagen. Maak ruimte vrij of kies een andere map en probeer het opnieuw.',
  'The export could not be written, so nothing was saved. Try again, or pick another folder.':
    'De export kon niet worden geschreven, dus er is niets opgeslagen. Probeer het opnieuw of kies een andere map.',
  'Stopping the export…': 'Export wordt gestopt…',
  'Exporting: {done} of {total} files.': 'Exporteren: {done} van {total} bestanden.',
  'Keep Sidekick open until it is done: in the background the phone may pause or end the export.':
    'Houd Sidekick open tot het klaar is: op de achtergrond kan de telefoon de export pauzeren of beëindigen.',
  'Stop the export': 'Export stoppen',
  'The last export was cut off because Sidekick was closed. Export again. If its folder has a file that ends in “.part”, delete that file.':
    'De vorige export is afgebroken omdat Sidekick werd gesloten. Exporteer opnieuw. Staat er in de map een bestand dat eindigt op ‘.part’, verwijder dat dan.',
  'Stopped. Nothing was changed.': 'Gestopt. Er is niets gewijzigd.',
  'Saving the backup in the folder…': 'Back-up wordt in de map opgeslagen…',
  'Exported {n} files to “{folder}”.': '{n} bestanden geëxporteerd naar ‘{folder}’.',
  'Exported 1 file to “{folder}”.': '1 bestand geëxporteerd naar ‘{folder}’.',
  'Filling it in…': 'Wordt opgevuld…',
  'Find Sidekick under Downloaded apps or Installed apps and switch it on. If the switch is greyed out because Sidekick was installed from a file, open Sidekick’s App info, tap the three dots and choose Allow restricted settings, then try again.':
    'Zoek Sidekick onder Gedownloade apps of Geïnstalleerde apps en zet het aan. Is de schakelaar grijs omdat Sidekick vanuit een bestand is geïnstalleerd, open dan de app-info van Sidekick, tik op de drie puntjes, kies Beperkte instellingen toestaan en probeer het opnieuw.',
  'Follow-ups': 'Opvolging',
  'Forward 5 seconds': '5 seconden vooruit',
  'Full screen': 'Volledig scherm',
  'Get voice': 'Stem ophalen',
  'Getting Sidekick ready': 'Sidekick wordt klaargemaakt',
  'Getting {name} speech ({mb} MB)': 'Spraak voor {name} wordt opgehaald ({mb} MB)',
  'Has not agreed to notes. With consent mode on, what they say is not kept.':
    'Heeft niet ingestemd met notities. Met toestemmingsmodus aan wordt niet bewaard wat ze zeggen.',
  Hide: 'Verbergen',
  'High contrast, off': 'Hoog contrast, uit',
  'High contrast, on': 'Hoog contrast, aan',
  'How Sidekick works': 'Zo werkt Sidekick',
  'If one of these is a person, rename them and they go back in the list.':
    'Als een hiervan een persoon is, geef die een naam en ze komt terug in de lijst.',
  'Include in backups and Export everything': 'Opnemen in back-ups en Alles exporteren',
  'Is this {name}?': 'Is dit {name}?',
  'It is switched on.': 'Hij staat aan.',
  "It's a small AI that runs on your phone, so it isn't an expert on deep specifics and can get things wrong. Check anything important.":
    'Het is een kleine AI die op je telefoon draait, dus geen expert in diepe details en het kan fouten maken. Controleer alles wat belangrijk is.',
  'Its limits': 'De beperkingen',
  'Just freed {size} of old media.': 'Zojuist {size} aan oude media vrijgemaakt.',
  'Keep less so it fits': 'Minder bewaren zodat het past',
  'Keep screen memories for': 'Schermherinneringen bewaren gedurende',
  'Keep these captions as a note': 'Deze ondertiteling als notitie bewaren',
  'Kept in Notes': 'Bewaard in Notities',
  'Kept in Sidekick since {when}; edit it, delete it or send it to a notes app.':
    'Bewaard in Sidekick sinds {when}; bewerk, verwijder of stuur naar een notitie-app.',
  'Keyboard settings': 'Toetsenbordinstellingen',
  Kind: 'Soort',
  'Language packs use {size} on this phone. {free} free.':
    'Taalpakketten nemen {size} in beslag op deze telefoon. {free} vrij.',
  'Larger text': 'Grotere tekst',
  'Last backup: {when}.': 'Laatste back-up: {when}.',
  'Last heard {when}.': 'Laatst gehoord {when}.',
  'Less than a minute left': 'Minder dan een minuut te gaan',
  'Listening back…': 'Luistert terug…',
  'Listening…': 'Luistert…',
  'Load more': 'Meer laden',
  'Location isn’t allowed for Sidekick yet.': 'Locatie is nog niet toegestaan voor Sidekick.',
  'Location unknown. Allow location for Sidekick, start listening, then try again.':
    'Locatie onbekend. Sta locatie toe voor Sidekick, begin met luisteren en probeer het opnieuw.',
  'Long-lived access token': 'Langlevende toegangstoken',
  'Long-press the home screen, tap Widgets and pick Sidekick.':
    'Houd het beginscherm ingedrukt, tik op Widgets en kies Sidekick.',
  'Make Sidekick the phone’s assistant': 'Sidekick de assistent van de telefoon maken',
  'Make the token in Home Assistant: your profile, Security, Long-lived access tokens. The address and token are kept in this phone’s secure keystore and are not in exports or backups.':
    'Maak het token in Home Assistant: je profiel, Beveiliging, Langlevende toegangstokens. Het adres en het token worden bewaard in de beveiligde sleutelopslag van deze telefoon en staan niet in exports of back-ups.',
  'Memories ({n})': 'Herinneringen ({n})',
  'Messages and notifications': 'Berichten en meldingen',
  'Music and video': 'Muziek en video',
  'Name, e.g. Work': 'Naam, bijv. Werk',
  'Named automatically (they said their name).': 'Automatisch benoemd (ze noemden hun naam).',
  'Needs a full https:// address.': 'Heeft een volledig https://-adres nodig.',
  'Needs a full https:// address; not used.':
    'Heeft een volledig https://-adres nodig; wordt niet gebruikt.',
  'Needs: {needs}': 'Vereist: {needs}',
  'Never read, and never remembered. Starts with password managers, banks and payment, and health apps; remove any you want, add more by package name.':
    'Nooit gelezen en nooit onthouden. Begint met wachtwoordmanagers, bank- en betaal-apps en gezondheidsapps; verwijder wat je wilt, voeg meer toe met de pakketnaam.',
  'New name for {name}': 'Nieuwe naam voor {name}',
  'New note': 'Nieuwe notitie',
  'New routine': 'Nieuwe routine',
  'News feed address': 'Adres van de nieuwsfeed',
  No: 'Nee',
  'No account, no cloud. Nothing you say, show or type is sent to anyone.':
    'Geen account, geen cloud. Niets wat je zegt, laat zien of typt wordt naar iemand verstuurd.',
  'No apps yet.': 'Nog geen apps.',
  'No facts saved yet.': 'Nog geen feiten opgeslagen.',
  'No follow-ups yet.': 'Nog geen opvolging.',
  'No notes with those words.': 'Geen notities met deze woorden.',
  'No notes yet.': 'Nog geen notities.',
  'No saved photos yet. Photos you ask about are kept here.':
    'Nog geen bewaarde foto’s. Foto’s waarover je vragen stelt, worden hier bewaard.',
  'No time': 'Geen tijd',
  'No voices yet. They appear as Sidekick hears people.':
    'Nog geen stemmen. Ze verschijnen zodra Sidekick mensen hoort.',
  'None yet.': 'Nog geen.',
  'Not allowed. The phone will not ask again: open its settings to allow it.':
    'Niet toegestaan. De telefoon vraagt het niet opnieuw: open de instellingen om het toe te staan.',
  'Not allowed. You can allow it later in Settings → Connections, or when you ask for it.':
    'Niet toegestaan. Je kunt het later toestaan via Instellingen → Verbindingen, of wanneer je erom vraagt.',
  'Not available in this version of Sidekick.': 'Niet beschikbaar in deze versie van Sidekick.',
  'Not available on this phone': 'Niet beschikbaar op deze telefoon',
  'Not backed up yet.': 'Nog niet geback-upt.',
  'Not found.': 'Niet gevonden.',
  'Not tracked yet': 'Nog niet bijgehouden',
  'Notes you write here or ask Sidekick to keep.':
    'Notities die je hier schrijft of die Sidekick moet bewaren.',
  'Nothing kept yet. Share something to Sidekick from any app, or use a button above.':
    'Nog niets bewaard. Deel iets met Sidekick vanuit een app of gebruik een knop hierboven.',
  'Nothing kept.': 'Niets bewaard.',
  'Nothing remembered yet.': 'Nog niets onthouden.',
  'Nothing remembered yet. What Sidekick sees, hears or is told to remember shows up here, by day.':
    'Nog niets onthouden. Wat Sidekick ziet, hoort of moet onthouden verschijnt hier, per dag.',
  'Nothing to allow: it opens your email app.': 'Niets om toe te staan: het opent je e-mailapp.',
  'Nothing to allow: it opens your music app.': 'Niets om toe te staan: het opent je muziekapp.',
  'Nothing to allow: the phone starts the call after you confirm.':
    'Niets om toe te staan: de telefoon start het gesprek nadat je bevestigt.',
  'Nothing yet. Ask Sidekick to add an event or set an alarm and it shows here.':
    'Nog niets. Vraag Sidekick een afspraak toe te voegen of een wekker te zetten en het verschijnt hier.',
  'Nothing yet. When you say e.g. “{name}, can you send the report by Friday?” it shows here.':
    'Nog niets. Als je bijvoorbeeld zegt ‘{name}, kun je het rapport vóór vrijdag sturen?’, verschijnt het hier.',
  'Notifications are off for Sidekick, so results show only in the chat.':
    'Meldingen staan uit voor Sidekick, dus resultaten verschijnen alleen in de chat.',
  'Notifications are off for Sidekick, so this reminder will not alert you.':
    'Meldingen staan uit voor Sidekick, dus deze herinnering waarschuwt je niet.',
  OK: 'OK',
  'Off by default, with its own agreement. When on, Sidekick keeps the text of what you look at, encrypted on this phone, so you can ask “what was that article I read about …?” or “what was that number?”. Passwords, codes and card numbers are never kept.':
    'Standaard uit, met een eigen toestemming. Als het aan staat, bewaart Sidekick de tekst van wat je bekijkt, versleuteld op deze telefoon, zodat je kunt vragen ‘welk artikel over … las ik?’ of ‘wat was dat nummer?’. Wachtwoorden, codes en kaartnummers worden nooit bewaard.',
  'Off the record: shown here only, and can’t be kept.':
    'Vertrouwelijk: alleen hier getoond en kan niet worden bewaard.',
  'Off. Nothing is read.': 'Uit. Er wordt niets gelezen.',
  'Off: screen memories stay on this phone only. On: they go into Drive backups and exports like everything else.':
    'Uit: schermherinneringen blijven alleen op deze telefoon. Aan: ze gaan mee in Drive-back-ups en exports, zoals al het andere.',
  'Off: turn on “Back up to Google Drive” in Connections.':
    'Uit: zet ‘Back-up naar Google Drive’ aan bij Verbindingen.',
  'Offline knowledge uses {size} on this phone. {free} free.':
    'Offline kennis neemt {size} in beslag op deze telefoon. {free} vrij.',
  'Offline packs are not on the iPhone yet.': 'Offlinepakketten zijn er nog niet op de iPhone.',
  'On iPhone the speakers can’t be told apart, and captions stop when you leave this screen.':
    'Op de iPhone kunnen sprekers niet worden onderscheiden en stopt de ondertiteling als je dit scherm verlaat.',
  'On iPhone: {list}': 'Op de iPhone: {list}',
  'On. Sidekick reads the text on your screen only when you ask.':
    'Aan. Sidekick leest de tekst op je scherm alleen als je erom vraagt.',
  'Only kept facts are used in answers.': 'Alleen bewaarde feiten worden gebruikt in antwoorden.',
  Open: 'Openen',
  'Open Android’s Accessibility settings': 'Toegankelijkheidsinstellingen van Android openen',
  'Open full screen': 'Volledig scherm openen',
  'Open in {app}': 'Openen in {app}',
  'Open notes': 'Notities openen',
  'Open phone settings': 'Telefooninstellingen openen',
  'Open settings': 'Instellingen openen',
  'Open storage settings': 'Opslaginstellingen openen',
  'Opens a draft in your email app, with only the app version and phone model added.':
    'Opent een concept in je e-mailapp, met alleen de appversie en het telefoonmodel erbij.',
  'Opens it in its app': 'Opent het in de bijbehorende app',
  'Opens the choices': 'Opent de keuzes',
  'Optional files that let Sidekick look things up without the internet, and quickly with it. Nothing is downloaded until you tap Download. They are used only on this phone.':
    'Optionele bestanden waarmee Sidekick dingen kan opzoeken zonder internet, en sneller mét internet. Er wordt niets gedownload tot je op Downloaden tikt. Ze worden alleen op deze telefoon gebruikt.',
  'Otherwise Android may deliver reminders late.':
    'Anders kan Android herinneringen te laat tonen.',
  'Paste the token': 'Plak het token',
  'Paste what I copied': 'Plak wat ik heb gekopieerd',
  Pause: 'Pauzeren',
  'Pause 1 hour': '1 uur pauzeren',
  'Pause 15 minutes': '15 minuten pauzeren',
  'Pause listening here': 'Luisteren hier pauzeren',
  'Paused. Nothing is read until you resume.': 'Gepauzeerd. Er wordt niets gelezen tot je hervat.',
  'Phone assistant settings': 'Instellingen voor de telefoonassistent',
  'Phone calls': 'Telefoongesprekken',
  'Photo no longer kept': 'Foto niet meer bewaard',
  'Photo. Drag over what to remove.': 'Foto. Sleep over wat weg moet.',
  'Pick a picture or a screenshot.': 'Kies een afbeelding of een schermafbeelding.',
  Play: 'Afspelen',
  'Play the recording': 'Opname afspelen',
  'Press and hold any setting to ask about it.':
    'Houd een instelling ingedrukt om er iets over te vragen.',
  'Pull down Quick Settings, tap the pencil and drag “Ask Sidekick” in.':
    'Trek Snelle instellingen omlaag, tik op het potlood en sleep ‘Sidekick vragen’ erin.',
  'Read the screen text': 'Schermtekst lezen',
  'Read them again now': 'Nu opnieuw lezen',
  'Reading calendar': 'Agenda wordt gelezen',
  'Reading contacts': 'Contacten worden gelezen',
  'Reading the clipboard is off. Turn it on in Settings, Connections.':
    'Het lezen van het klembord staat uit. Zet het aan bij Instellingen, Verbindingen.',
  'Recommended for this phone: {model}': 'Aanbevolen voor deze telefoon: {model}',
  Reject: 'Afwijzen',
  'Remember what I see on screen': 'Onthouden wat ik op het scherm zie',
  "Remembering what you saw and heard, reminders, drafting messages and emails, and telling you about what's in front of you.":
    'Onthouden wat je zag en hoorde, herinneringen, berichten en e-mails opstellen en vertellen wat er voor je is.',
  "Remembering what you told it and showed it, reminders, calendar events, and telling you about what's in your photos.":
    'Onthouden wat je vertelde en liet zien, herinneringen, agenda-afspraken en vertellen wat er op je foto’s staat.',
  Remove: 'Verwijderen',
  'Remove file {name}': 'Bestand {name} verwijderen',
  'Remove folder {name}': 'Map {name} verwijderen',
  'Remove from this phone': 'Van deze telefoon verwijderen',
  'Remove photo folder {name}': 'Fotomap {name} verwijderen',
  Rename: 'Hernoemen',
  'Rename {name}': '{name} hernoemen',
  Resume: 'Hervatten',
  Routine: 'Routine',
  'Runs on your phone, with no account and no tracking.':
    'Draait op je telefoon, zonder account en zonder tracking.',
  'Save and check': 'Opslaan en controleren',
  'Save notes': 'Notities opslaan',
  'Save wake word': 'Wekwoord opslaan',
  'Saved (type to replace)': 'Opgeslagen (typ om te vervangen)',
  'Saved.': 'Opgeslagen.',
  'Say it': 'Inspreken',
  'Say “remember that…” to save a fact.': 'Zeg ‘onthoud dat…’ om een feit op te slaan.',
  'Say “this is home” where you are to name a place.':
    'Zeg ‘dit is thuis’ waar je bent om een plek een naam te geven.',
  'Says it again': 'Zegt het nog eens',
  'Screen memory': 'Schermgeheugen',
  'SearXNG server address': 'Adres van de SearXNG-server',
  'Search notes': 'Notities zoeken',
  'Send feedback': 'Feedback sturen',
  Show: 'Tonen',
  'Show more': 'Meer tonen',
  'Showing what the microphone hears. Switch to what the phone plays':
    'Toont wat de microfoon hoort. Overschakelen naar wat de telefoon afspeelt',
  'Showing what the phone plays. Switch to the microphone':
    'Toont wat de telefoon afspeelt. Overschakelen naar de microfoon',
  'Sidekick doesn’t know your voice yet; it learns it from your next spoken questions.':
    'Sidekick kent je stem nog niet; hij leert die van je volgende gesproken vragen.',
  'Sidekick hit a problem on this screen. Nothing you saved is lost.':
    'Sidekick had een probleem op dit scherm. Niets van wat je hebt opgeslagen gaat verloren.',
  'Sidekick is locked': 'Sidekick is vergrendeld',
  'Sidekick is ready: choose above, then it opens.':
    'Sidekick is klaar: kies hierboven, dan opent hij.',
  'Sidekick is your phone’s assistant.': 'Sidekick is de assistent van je telefoon.',
  'Sidekick needs {size} more free space on this phone.':
    'Sidekick heeft {size} meer vrije ruimte nodig op deze telefoon.',
  'Sidekick uses {used} · {free} free on the phone':
    'Sidekick gebruikt {used} · {free} vrij op de telefoon',
  'Smaller text': 'Kleinere tekst',
  Someone: 'Iemand',
  'Something to keep': 'Iets om te bewaren',
  'Something went wrong': 'Er ging iets mis',
  'Source: microphone': 'Bron: microfoon',
  'Source: phone audio': 'Bron: audio van de telefoon',
  'Speak English': 'Engels spreken',
  'Speak {name}': '{name} spreken',
  Start: 'Starten',
  'Start again from the suggested list': 'Opnieuw beginnen met de voorgestelde lijst',
  'Start subtitles': 'Ondertiteling starten',
  'Start with when: "Every day at 6pm …", "Whenever Sam messages me, …" or "When a notification about my parcel arrives, …".':
    'Begin met het wanneer: ‘Elke dag om 18.00 uur …’, ‘Wanneer Sam me een bericht stuurt, …’ of ‘Wanneer er een melding over mijn pakket binnenkomt, …’.',
  'Starting…': 'Starten…',
  'Stop excluding {app}': '{app} niet meer uitsluiten',
  'Stop subtitles': 'Ondertiteling stoppen',
  'Stop the recording': 'Opname stoppen',
  'Storage used by kind': 'Opslag in gebruik per soort',
  'Subtitles are off.': 'Ondertiteling staat uit.',
  'Subtitles could not start. Tap Start to try again.':
    'De ondertiteling kon niet starten. Tik op Starten om het opnieuw te proberen.',
  'Suggested (approve, edit or dismiss)': 'Voorgesteld (goedkeuren, bewerken of negeren)',
  'Suggested from what you said (only used once you approve)':
    'Voorgesteld op basis van wat je zei (pas gebruikt na je goedkeuring)',
  'Suggested {kind}': 'Voorgesteld: {kind}',
  'Switch lights, heating and other devices by asking, through Apple Home on this iPhone, or through your own Home Assistant box on your Wi-Fi (the box is used when you enter one).':
    'Bedien verlichting, verwarming en andere apparaten door het te vragen, via Apple Woning op deze iPhone of via je eigen Home Assistant-box op je wifi (de box wordt gebruikt zodra je er een invoert).',
  'Switch lights, heating and other devices by asking, through your own Home Assistant box on your Wi-Fi.':
    'Bedien verlichting, verwarming en andere apparaten door het te vragen, via je eigen Home Assistant-box op je wifi.',
  'Switch on “Sidekick voice typing” in the list that opens.':
    'Zet ‘Sidekick-spraakinvoer’ aan in de lijst die opent.',
  'Take back in phone settings': 'Intrekken in de telefooninstellingen',
  'Tap one to add it.': 'Tik op een om toe te voegen.',
  'That is not an address. Use the one you open Home Assistant with in your browser.':
    'Dat is geen adres. Gebruik het adres waarmee je Home Assistant in je browser opent.',
  'The address and token were removed from this phone.':
    'Het adres en het token zijn van deze telefoon verwijderd.',
  'The lines were deleted.': 'De regels zijn verwijderd.',
  'The passphrase could not be kept on this phone.':
    'De wachtzin kon niet op deze telefoon worden bewaard.',
  'The picture model is on this phone ({size} GB).':
    'Het afbeeldingsmodel staat op deze telefoon ({size} GB).',
  'The wake word can\'t be empty. Keeping "{word}".':
    'Het wekwoord mag niet leeg zijn. ‘{word}’ blijft behouden.',
  'The {name} voice isn’t downloaded, so it can’t be spoken offline. Translations are still shown.':
    'De stem voor {name} is niet gedownload en kan dus niet offline worden uitgesproken. Vertalingen worden nog wel getoond.',
  'There is nothing copied.': 'Er is niets gekopieerd.',
  'They do not fit.': 'Ze passen niet.',
  'Things they say about themselves (“I live in Leeds”) are suggested here.':
    'Wat ze over zichzelf zeggen (‘ik woon in Leeds’) wordt hier voorgesteld.',
  'Things you share, copy, pick as a screenshot or say are kept on this phone. Ask about them in the chat. Dates in them can become reminders you approve here.':
    'Wat je deelt, kopieert, als schermafbeelding kiest of zegt, wordt op deze telefoon bewaard. Vraag er in de chat naar. Datums erin kunnen herinneringen worden die je hier goedkeurt.',
  'This can’t be undone.': 'Dit kan niet ongedaan worden gemaakt.',
  'This iPhone can’t hear {name} offline. You can still speak; your words are shown and spoken in {name}.':
    'Deze iPhone kan {name} niet offline verstaan. Je kunt wel gewoon spreken; je woorden worden getoond en uitgesproken in {name}.',
  'This note was deleted.': 'Deze notitie is verwijderd.',
  'This person was deleted.': 'Deze persoon is verwijderd.',
  'This phone': 'Deze telefoon',
  'This phone has no {name} voice, so translations are shown but not spoken.':
    'Deze telefoon heeft geen stem voor {name}, dus vertalingen worden getoond maar niet uitgesproken.',
  'Tick what you want. The phone asks about each one only when you tap Allow. Anything else asks the first time you need it. Every time Sidekick uses another app, a card asks first; you can change that in Settings.':
    'Vink aan wat je wilt. De telefoon vraagt per onderdeel pas als je op Toestaan tikt. Al het andere vraagt het de eerste keer dat het nodig is. Elke keer dat Sidekick een andere app gebruikt, vraagt eerst een kaart; dat kun je wijzigen in Instellingen.',
  Title: 'Titel',
  'To hear {name}, Sidekick needs a {mb} MB download once (then it works offline). You can still speak; they can reply after it is in.':
    'Om {name} te verstaan heeft Sidekick eenmalig een download van {mb} MB nodig (daarna werkt het offline). Je kunt wel gewoon spreken; ze kunnen antwoorden zodra het klaar is.',
  'To-dos and reminders': 'Taken en herinneringen',
  'Together your choices use about {total} in the long run (anything kept for ever counted for a year); {room} is free for them.':
    'Je keuzes samen nemen op de lange termijn ongeveer {total} in beslag (wat voor altijd wordt bewaard telt voor een jaar); {room} is ervoor vrij.',
  'Translating text needs nothing: Sidekick does it itself. Interpreting a conversation needs a speech model for the other person’s language. Languages that share a model are one download, and the phone’s own voice for a language is installed separately.':
    'Tekst vertalen heeft niets nodig: Sidekick doet dat zelf. Een gesprek tolken heeft een spraakmodel nodig voor de taal van de ander. Talen die een model delen zijn één download, en de eigen stem van de telefoon voor een taal wordt apart geïnstalleerd.',
  'Translating…': 'Vertalen…',
  'Turn an app off and Sidekick never reads, keeps or summarises its notifications, and cannot reply to or clear them. Notifications an app marks as private on the lock screen, and authenticator and password apps, are left alone. Apps appear here after they first post a notification.':
    'Zet een app uit en Sidekick leest, bewaart of vat de meldingen ervan nooit samen, en kan er niet op reageren of ze wissen. Meldingen die een app als privé markeert op het vergrendelscherm, en authenticator- en wachtwoordapps, blijven met rust. Apps verschijnen hier nadat ze voor het eerst een melding hebben geplaatst.',
  'Turn on': 'Aanzetten',
  'Turn on voice typing keyboard': 'Spraakinvoertoetsenbord aanzetten',
  'Type {word} to confirm': 'Typ {word} om te bevestigen',
  Undo: 'Ongedaan maken',
  Unlock: 'Ontgrendelen',
  'Up to {n} feeds.': 'Maximaal {n} feeds.',
  'Use all Recommended values': 'Alle aanbevolen waarden gebruiken',
  'Use contact {name}': 'Contact {name} gebruiken',
  'Use {name}': '{name} gebruiken',
  'Version {v}': 'Versie {v}',
  'Video position': 'Videopositie',
  'Wait for Wi-Fi': 'Wachten op wifi',
  'Waiting for Wi-Fi…': 'Wachten op wifi…',
  'Waiting for an internet connection…': 'Wachten op een internetverbinding…',
  'Waiting for sound…': 'Wachten op geluid…',
  'Waiting for you to turn it on in Android’s Accessibility settings.':
    'Wachten tot je het aanzet in de toegankelijkheidsinstellingen van Android.',
  'Wake word set to "{word}".': 'Wekwoord ingesteld op ‘{word}’.',
  What: 'Wat',
  'What Sidekick does': 'Wat Sidekick doet',
  'What is sent: your command, or a request for your device list, with the access token, to the address below and nowhere else. Nothing goes to any cloud. Unlocking a door, disarming an alarm or opening a garage always asks you to confirm first.':
    'Wat wordt verstuurd: je opdracht, of een verzoek om je apparatenlijst, met het toegangstoken, naar het adres hieronder en nergens anders heen. Niets gaat naar een cloud. Een deur ontgrendelen, een alarm uitschakelen of een garage openen vraagt altijd eerst om je bevestiging.',
  "What it's good at": 'Waar het goed in is',
  'What should Sidekick be able to use?': 'Wat moet Sidekick kunnen gebruiken?',
  'What the camera saw': 'Wat de camera zag',
  'When, e.g. “next Tuesday at 3” (optional)':
    'Wanneer, bijv. ‘volgende dinsdag om 3 uur’ (optioneel)',
  'While it is on, Android shows a notice that the service can see what is on your screen, and Sidekick shows a notification with a Pause button. Some apps hide their text from every app that is not a screen reader; Sidekick cannot read those.':
    'Zolang het aan staat, toont Android een melding dat de service kan zien wat er op je scherm staat, en toont Sidekick een melding met een Pauzeknop. Sommige apps verbergen hun tekst voor elke app die geen schermlezer is; Sidekick kan die niet lezen.',
  'Wikipedia text is CC BY-SA 4.0; news headlines from GDELT (gdeltproject.org) link to the publisher.':
    'Wikipedia-tekst valt onder CC BY-SA 4.0; nieuwskoppen van GDELT (gdeltproject.org) linken naar de uitgever.',
  'Working out time left…': 'Resterende tijd wordt berekend…',
  'Works offline': 'Werkt offline',
  'Write a note': 'Schrijf een notitie',
  'Write something to keep': 'Schrijf iets om te bewaren',
  Yes: 'Ja',
  You: 'Jij',
  'You are off the record, so nothing can be kept right now.':
    'Je bent vertrouwelijk bezig, dus er kan nu niets worden bewaard.',
  'Your data stays on your phone': 'Je gegevens blijven op je telefoon',
  'Your iPhone has its own on-device speech and voices. Translating text needs nothing to download. Add a language’s dictation under Settings → General → Keyboard → Dictation and its voice under Accessibility → Spoken Content.':
    'Je iPhone heeft eigen spraak en stemmen op het apparaat. Tekst vertalen vraagt geen download. Voeg het dicteren van een taal toe via Instellingen → Algemeen → Toetsenbord → Dicteren en de stem via Toegankelijkheid → Gesproken content.',
  'Your phone blocks this (Advanced Protection or a restriction), so it cannot be turned on.':
    'Je telefoon blokkeert dit (Geavanceerde bescherming of een beperking), dus het kan niet worden aangezet.',
  'Your places': 'Je plekken',
  'Your routines ({n} of {max})': 'Je routines ({n} van {max})',
  'agreed to notes': 'heeft ingestemd met notities',
  'build {n}': 'build {n}',
  'call someone after you confirm on a card': 'iemand bellen nadat je op een kaart hebt bevestigd',
  'failed.': 'mislukt.',
  'failed:': 'mislukt:',
  fast: 'snel',
  'find a number or email when you say a name':
    'een nummer of e-mailadres vinden als je een naam zegt',
  'find and show photos when you ask': 'foto’s zoeken en tonen als je erom vraagt',
  'last ran {when}': 'laatst uitgevoerd {when}',
  medium: 'gemiddeld',
  'not available': 'niet beschikbaar',
  paused: 'gepauzeerd',
  photo: 'foto',
  'play songs and videos in your music apps': 'nummers en video’s afspelen in je muziekapps',
  'read what you missed and answer messages after you confirm; show reminders':
    'lezen wat je gemist hebt en berichten beantwoorden nadat je bevestigt; herinneringen tonen',
  'say where you are and what is near': 'vertellen waar je bent en wat er in de buurt is',
  selected: 'geselecteerd',
  slower: 'trager',
  'tell you what is coming up and add events after you confirm':
    'vertellen wat eraan komt en afspraken toevoegen nadat je bevestigt',
  to: 'tot',
  'write an email in your email app, ready for you to send':
    'een e-mail opstellen in je e-mailapp, klaar om te versturen',
  '{name} is forgotten. This can’t be undone.':
    '{name} wordt vergeten. Dit kan niet ongedaan worden gemaakt.',
  '{notes} notes, {files} passages read, {events} events, {notifications} notifications kept.':
    '{notes} notities, {files} gelezen passages, {events} afspraken, {notifications} bewaarde meldingen.',
  '{n} days': '{n} dagen',
  '{n} downloads take about {size} on this phone. {free} is free.':
    '{n} downloads nemen ongeveer {size} in beslag op deze telefoon. {free} is vrij.',
  '{n} kept screens will be deleted from this phone. This can’t be undone.':
    '{n} bewaarde schermen worden van deze telefoon verwijderd. Dit kan niet ongedaan worden gemaakt.',
  '1 kept screen will be deleted from this phone. This can’t be undone.':
    '1 bewaard scherm wordt van deze telefoon verwijderd. Dit kan niet ongedaan worden gemaakt.',
  '{n} lines': '{n} regels',
  '1 line': '1 regel',
  '{n} memories': '{n} herinneringen',
  '{n} passages read.': '{n} passages gelezen.',
  '1 passage read.': '1 passage gelezen.',
  '{n} positions kept.': '{n} locaties bewaard.',
  '1 position kept.': '1 locatie bewaard.',
  '{n} screens kept.': '{n} schermen bewaard.',
  '{phone} · {speed} for AI': '{phone} · {speed} voor AI',
  '"{word}" can\'t be used as a wake word (unsupported letters). Keeping "{kept}".':
    '‘{word}’ kan niet als wekwoord worden gebruikt (niet-ondersteunde letters). ‘{kept}’ blijft behouden.',
  'App password': 'App-wachtwoord',
  'Ask Sidekick to read your newest mail, find a message, or write a draft, using your own mailbox.':
    'Laat Sidekick je nieuwste mail lezen, een bericht zoeken of een concept schrijven, met je eigen mailbox.',
  'Connected. Mail is on: ask about your mail in the chat.':
    'Verbonden. Mail staat aan: vraag in de chat naar je mail.',
  'Incoming mail server (IMAP)': 'Server voor inkomende mail (IMAP)',
  'Mail works on Android only for now: this phone cannot connect a mailbox.':
    'Mail werkt voorlopig alleen op Android: deze telefoon kan geen mailbox verbinden.',
  'Outgoing mail server (SMTP), if different':
    'Server voor uitgaande mail (SMTP), als die anders is',
  'Paste the app password': 'Plak het app-wachtwoord',
  'Sidekick connects to the servers you type below and to nothing else, always encrypted, and only while you ask. Your mail is read on this phone and is not kept; the password stays in the secure keystore, not in exports or backups. Nothing is sent or saved to your mailbox until you tap Send or Save to Drafts on the card showing the mail.':
    'Sidekick maakt alleen verbinding met de servers die je hieronder invult, altijd versleuteld en alleen als je het vraagt. Je mail wordt op deze telefoon gelezen en niet bewaard; het wachtwoord blijft in de beveiligde sleutelopslag, niet in exports of back-ups. Er wordt niets naar je mailbox gestuurd of opgeslagen tot je op de kaart met de mail op Versturen of Opslaan als concept tikt.',
  'The mail settings and password were removed from this phone.':
    'De mailinstellingen en het wachtwoord zijn van deze telefoon verwijderd.',
  'Use an app password made in your mail account’s security page, not your main password. Port 993 (SSL/TLS) is used for incoming mail unless you add another, such as imap.example.org:993; outgoing uses 465, or add :587 for STARTTLS.':
    'Gebruik een app-wachtwoord dat je op de beveiligingspagina van je mailaccount hebt gemaakt, niet je hoofdwachtwoord. Voor inkomende mail wordt poort 993 (SSL/TLS) gebruikt, tenzij je een andere toevoegt, zoals imap.example.org:993; uitgaand gebruikt 465, of voeg :587 toe voor STARTTLS.',
  'User name': 'Gebruikersnaam',
  'your email address': 'je e-mailadres',
  '(auto)': '(automatisch)',
  '1 file': '1 bestand',
  '1 hour': '1 uur',
  '1 message is waiting its turn.': '1 bericht wacht op zijn beurt.',
  '1 message, up to the latest.': '1 bericht, tot en met het laatste.',
  '1 minute': '1 minuut',
  '1 minute ago': '1 minuut geleden',
  '1 photo': '1 foto',
  'A document, spreadsheet, picture, recording, video or any file to ask about':
    'Een document, spreadsheet, afbeelding, opname, video of elk ander bestand om iets over te vragen',
  'A message can carry up to {n} photos and files.':
    'Een bericht kan maximaal {n} foto’s en bestanden bevatten.',
  'About “{subject}”': 'Over ‘{subject}’',
  'Adding in {n} s': 'Toevoegen over {n} s',
  'Saving in {n} s': 'Opslaan over {n} s',
  'Allow the camera to capture.': 'Geef de camera toestemming om op te nemen.',
  'Answer ready': 'Antwoord klaar',
  'Answer: {text}': 'Antwoord: {text}',
  'Answered in {n} s': 'Beantwoord in {n} s',
  'As a PDF': 'Als pdf',
  'As text': 'Als tekst',
  'Ask anything, or tap the camera.': 'Vraag iets, of tik op de camera.',
  'Asked Sidekick': 'Vroeg Sidekick',
  'Asking about the part you picked': 'Vraag over het gekozen deel',
  'Asking about the shared picture': 'Vraag over de gedeelde afbeelding',
  'Asking about your screen': 'Vraag over je scherm',
  'Asking about your screen (text only)': 'Vraag over je scherm (alleen tekst)',
  'At {time}': 'Op {time}',
  'Attached: {name}': 'Bijlage: {name}',
  'Back camera': 'Camera achterkant',
  Call: 'Bellen',
  'Calling in {n} s': 'Bellen over {n} s',
  'Camera memory is off': 'Cameraheugen staat uit',
  'Camera permission is needed.': 'Cameratoestemming is nodig.',
  Cancelled: 'Geannuleerd',
  'Captured · keep holding to add a voice note':
    'Vastgelegd · blijf vasthouden om een spraaknotitie toe te voegen',
  Copied: 'Gekopieerd',
  Copy: 'Kopiëren',
  "Couldn't connect. Check your internet and try again.":
    'Verbinden is niet gelukt. Controleer je internet en probeer het opnieuw.',
  "Couldn't cut that part out.": 'Dat deel kon niet worden uitgesneden.',
  "Couldn't hear you. {reason}": 'Ik kon je niet horen. {reason}',
  "Couldn't keep that.": 'Dat kon niet worden bewaard.',
  "Couldn't open the file picker.": 'De bestandskiezer kon niet worden geopend.',
  "Couldn't read the screen (the app on screen may block it, or Read the screen text is off in Settings).":
    'Het scherm kon niet worden gelezen (de app op het scherm blokkeert dit misschien, of ‘Schermtekst lezen’ staat uit in Instellingen).',
  "Couldn't save the sheet.": 'Het blad kon niet worden opgeslagen.',
  "Couldn't save. {reason}": 'Opslaan is niet gelukt. {reason}',
  "Couldn't start listening. {reason}": 'Luisteren kon niet starten. {reason}',
  "Couldn't start the live camera.": 'De live camera kon niet starten.',
  "Couldn't take the photo. {reason}": 'De foto kon niet worden genomen. {reason}',
  "Couldn't take the video. {reason}": 'De video kon niet worden opgenomen. {reason}',
  'Delete this exchange?': 'Deze uitwisseling verwijderen?',
  'Delete this moment?': 'Dit moment verwijderen?',
  'Deleted that moment.': 'Moment verwijderd.',
  'Deleted. The chat’s summary is being written again without it.':
    'Verwijderd. De samenvatting van de chat wordt opnieuw geschreven zonder dit.',
  'Deleted. The chat’s summary was cleared, as it could have held it.':
    'Verwijderd. De samenvatting van de chat is gewist, omdat die het kon bevatten.',
  "Didn't work": 'Mislukt',
  Document: 'Document',
  'E-book': 'E-boek',
  'Earlier conversation': 'Eerder gesprek',
  Editing: 'Bewerken',
  'Editing a queued message: it waits until you send.':
    'Je bewerkt een wachtend bericht: het wacht tot je verstuurt.',
  'Editing your last question: sending replaces it and its answer.':
    'Je bewerkt je laatste vraag: versturen vervangt die en het antwoord.',
  'Email it': 'Mailen',
  File: 'Bestand',
  'File {i} of {n}: {status}': 'Bestand {i} van {n}: {status}',
  'From earlier in this chat, {day}: {quote}. Go to it':
    'Eerder in deze chat, {day}: {quote}. Ga ernaartoe',
  'From your memory · {label}': 'Uit je geheugen · {label}',
  'Front camera': 'Camera voorkant',
  'Getting ready, sends by itself': 'Wordt voorbereid, verstuurt vanzelf',
  'Getting ready…': 'Wordt voorbereid…',
  'Getting ready, about {n} s…': 'Wordt voorbereid, nog ongeveer {n} s…',
  'Thinking…': 'Denkt na…',
  'Loading the model…': 'Model wordt geladen…',
  'Loading model…': 'Model wordt geladen…',
  'Testing {chip} (first run only)…': '{chip} wordt getest (alleen de eerste keer)…',
  'How can I help?': 'Waarmee kan ik helpen?',
  'I couldn’t make the file.': 'Ik kon het bestand niet maken.',
  'I couldn’t read that to answer. Try sending it again.':
    'Ik kon dit niet lezen om te antwoorden. Probeer het opnieuw te versturen.',
  "I didn't catch that.": 'Dat heb ik niet verstaan.',
  "I stopped to listen, but didn't catch what you said. Please say it again.":
    'Ik stopte om te luisteren, maar verstond niet wat je zei. Zeg het alsjeblieft nog eens.',
  'Instructions only: nothing around you is transcribed; say “Sidekick …” or hold the mic.':
    'Alleen opdrachten: niets om je heen wordt uitgeschreven; zeg ‘Sidekick …’ of houd de microfoon ingedrukt.',
  'Interrupted — check before trying again.':
    'Onderbroken — controleer het voordat je het opnieuw probeert.',
  'It waits until this answer is finished': 'Het wacht tot dit antwoord klaar is',
  'Keep it': 'Bewaren',
  'Let go to send, slide away to keep': 'Loslaten om te versturen, wegschuiven om te bewaren',
  'Let go when done': 'Laat los als je klaar bent',
  'Listen is on with Instructions only: I wait for {wake} and nothing else around you is written down or kept. {ask}':
    'Luisteren staat aan, alleen voor opdrachten: ik wacht op {wake} en niets anders om je heen wordt opgeschreven of bewaard. {ask}',
  'Listen is on: I write down what is said around you and keep it, with short notes of each conversation, in Memory (the menu at the top left). {ask} Anything else you say is kept, not answered.':
    'Luisteren staat aan: ik schrijf op wat er om je heen wordt gezegd en bewaar het, met korte notities per gesprek, in Geheugen (het menu linksboven). {ask} Al het andere dat je zegt wordt bewaard, niet beantwoord.',
  'Listen is on: what is said around you is shown here as it is heard, but not kept. {ask} Anything else you say is not answered.':
    'Luisteren staat aan: wat er om je heen wordt gezegd, wordt hier getoond zodra het gehoord wordt, maar niet bewaard. {ask} Al het andere dat je zegt wordt niet beantwoord.',
  'Listening paused. Tap to resume.': 'Luisteren is gepauzeerd. Tik om te hervatten.',
  'Listening {time}': 'Luisteren {time}',
  'Listening, tap when done': 'Ik luister, tik als je klaar bent',
  'Listening. {hint}': 'Ik luister. {hint}',
  'Long-press to select text': 'Lang indrukken om tekst te selecteren',
  'Look it up online': 'Online opzoeken',
  'Microphone permission is needed.': 'Microfoontoestemming is nodig.',
  'New conversation, {gap}': 'Nieuw gesprek, {gap}',
  Next: 'Volgende',
  'No screenshot to save (the app on screen may block them).':
    'Geen schermafbeelding om op te slaan (de app op het scherm blokkeert die misschien).',
  'Not keeping video: storage is low. {cam}':
    'Video wordt niet bewaard: opslag is bijna vol. {cam}',
  'Nothing heard yet.': 'Nog niets gehoord.',
  'Nothing you say here is saved.': 'Niets van wat je hier zegt wordt bewaard.',
  Notification: 'Melding',
  'Off the record: nothing is saved. Leave it to save photos.':
    'Vertrouwelijk: er wordt niets bewaard. Verlaat deze modus om foto’s op te slaan.',
  Offline: 'Offline',
  'Offline · no internet': 'Offline · geen internet',
  'Offline: answers come only from this phone. Tap to allow online lookup.':
    'Offline: antwoorden komen alleen van deze telefoon. Tik om online opzoeken toe te staan.',
  'Offline: no internet. Answers come only from this phone.':
    'Offline: geen internet. Antwoorden komen alleen van deze telefoon.',
  'One-time setup': 'Eenmalige installatie',
  Online: 'Online',
  'Online: questions may be looked up on Wikipedia and DuckDuckGo. Tap to go offline.':
    'Online: vragen mogen worden opgezocht op Wikipedia en DuckDuckGo. Tik om offline te gaan.',
  'Only hear what I say to Sidekick': 'Alleen horen wat ik tegen Sidekick zeg',
  'Open saved facts': 'Opgeslagen feiten openen',
  'Open {title}': '{title} openen',
  'Opening the browser…': 'Browser wordt geopend…',
  'Opening the file…': 'Bestand wordt geopend…',
  'Opens in your browser': 'Opent in je browser',
  'Opens your email app with a draft saying the reason and what was asked for. You can change it before sending; the picture isn’t attached. Reports help make the picture tool safer.':
    'Opent je mail-app met een concept met de reden en wat er gevraagd was. Je kunt het vóór het versturen aanpassen; de afbeelding wordt niet bijgevoegd. Meldingen helpen de afbeeldingstool veiliger te maken.',
  PDF: 'PDF',
  'PDF · {name}': 'PDF · {name}',
  'Pause when done': 'Pauzeer als je klaar bent',
  'Paused while the phone is locked': 'Gepauzeerd terwijl de telefoon op slot zit',
  'Paused. {cam} is not filming': 'Gepauzeerd. {cam} filmt niet',
  'Person {n}': 'Persoon {n}',
  'Photo {name}': 'Foto {name}',
  Picture: 'Afbeelding',
  'Picture Sidekick drew': 'Afbeelding die Sidekick tekende',
  'Picture from {time}': 'Afbeelding van {time}',
  'Play video {name}': 'Video {name} afspelen',
  'Play video {name}, {length}': 'Video {name} afspelen, {length}',
  Queued: 'In de wachtrij',
  'Reading the recording': 'Opname wordt gelezen',
  'Reading the screen…': 'Scherm wordt gelezen…',
  'Reading the video': 'Video wordt gelezen',
  'Reading {name}…': '{name} wordt gelezen…',
  'Reading {name}… {pct}%': '{name} wordt gelezen… {pct}%',
  'Reading… {pct}%': 'Lezen… {pct}%',
  Recording: 'Opname',
  'Recording · {name}': 'Opname · {name}',
  'Remove {label}': '{label} verwijderen',
  'Report this picture': 'Deze afbeelding melden',
  'Routine: {name}': 'Routine: {name}',
  'Saved photo': 'Foto opgeslagen',
  'Saved photo with note: “{note}”': 'Foto opgeslagen met notitie: ‘{note}’',
  'Saved screenshot': 'Schermafbeelding opgeslagen',
  'Scheduling in {n} s': 'Plannen over {n} s',
  Screen: 'Scherm',
  'Search with Google Lens': 'Zoeken met Google Lens',
  'Selected text · {text}': 'Geselecteerde tekst · {text}',
  'Send now': 'Nu versturen',
  'Send the report?': 'Melding versturen?',
  'Sending in {n} s': 'Versturen over {n} s',
  'Share as PDF': 'Delen als pdf',
  'Share as a Word file': 'Delen als Word-bestand',
  'Share chat from here': 'Chat vanaf hier delen',
  'Share the PDF anyway': 'Toch de pdf delen',
  'Share {name}': '{name} delen',
  'Shared to Sidekick. Keep it to ask about later?':
    'Gedeeld met Sidekick. Bewaren om er later naar te vragen?',
  'Show what is heard, here': 'Toon hier wat er gehoord wordt',
  'Show {n} more': 'Nog {n} tonen',
  'Shows what was said before': 'Toont wat eerder is gezegd',
  "Sidekick couldn't read or save that just now. Try again.":
    'Sidekick kon dat net niet lezen of opslaan. Probeer het opnieuw.',
  'Sidekick downloads its AI once ({size}, best on Wi-Fi), then runs on this phone.':
    'Sidekick downloadt zijn AI eenmalig ({size}, bij voorkeur via wifi) en draait daarna op deze telefoon.',
  'Sidekick needs your permission for that. You can allow it in Settings.':
    'Sidekick heeft hiervoor je toestemming nodig. Je kunt die geven in Instellingen.',
  Slides: 'Dia’s',
  'Slowed down to save battery': 'Vertraagd om batterij te sparen',
  'Slowed down: the phone is short of memory': 'Vertraagd: de telefoon heeft weinig geheugen',
  'Slowed down: the phone is warm': 'Vertraagd: de telefoon is warm',
  'Some letters here can’t be shown in a PDF made on the phone (they would show as “?”). A Word file keeps every script.':
    'Sommige letters hier kunnen niet worden getoond in een pdf die op de telefoon is gemaakt (ze verschijnen als ‘?’). Een Word-bestand behoudt elk schrift.',
  'Something went wrong answering that. Try again.':
    'Er ging iets mis bij het antwoorden. Probeer het opnieuw.',
  'Something went wrong. Try again.': 'Er ging iets mis. Probeer het opnieuw.',
  'A file Sidekick needs arrived damaged or changed, so it was deleted. Try again, on Wi-Fi if you can.':
    'Een bestand dat Sidekick nodig heeft, kwam beschadigd of gewijzigd aan en is verwijderd. Probeer het opnieuw, liefst via wifi.',
  'Sorry, looking at the picture took too long on this phone, so I stopped. Please try again, or ask about the text in it.':
    'Sorry, het bekijken van de afbeelding duurde te lang op deze telefoon, dus ik ben gestopt. Probeer het opnieuw, of vraag naar de tekst erin.',
  'Sorry, that took too long on this phone, so I stopped. Please try again.':
    'Sorry, dat duurde te lang op deze telefoon, dus ik ben gestopt. Probeer het opnieuw.',
  'Sources · {n}': 'Bronnen · {n}',
  Spreadsheet: 'Spreadsheet',
  'Stopped.': 'Gestopt.',
  'Stops listening and asks what you said': 'Stopt met luisteren en vraagt wat je zei',
  'Stops listening and sends what you said': 'Stopt met luisteren en verstuurt wat je zei',
  'Stops listening and sends what you said. It waits until this answer is finished.':
    'Stopt met luisteren en verstuurt wat je zei. Het wacht tot dit antwoord klaar is.',
  'Stops listening. Your words stay in the box to edit or send.':
    'Stopt met luisteren. Je woorden blijven in het vak staan om te bewerken of te versturen.',
  'Stops the answer being written': 'Stopt het schrijven van het antwoord',
  'Subject: {subject}': 'Onderwerp: {subject}',
  Talk: 'Praten',
  'Tap Send when done': 'Tik op Versturen als je klaar bent',
  'Tap the mic when done': 'Tik op de microfoon als je klaar bent',
  'Tap to stop reading aloud. Long-press to select text':
    'Tik om het voorlezen te stoppen. Lang indrukken om tekst te selecteren',
  'Tap to talk, then tap Send. Or hold to talk and let go to send.':
    'Tik om te praten en tik dan op Versturen. Of houd ingedrukt om te praten en laat los om te versturen.',
  'Tell the developer this picture is harmful or wrong':
    'Meld aan de ontwikkelaar dat deze afbeelding schadelijk of onjuist is',
  Text: 'Tekst',
  'That app is no longer waiting for the text. Copy it instead.':
    'Die app wacht niet meer op de tekst. Kopieer hem in plaats daarvan.',
  "The AI didn't load. {reason}": 'De AI is niet geladen. {reason}',
  'The answer is in Sidekick on your phone.': 'Het antwoord staat in Sidekick op je telefoon.',
  'The photo that would be sent to Google Lens': 'De foto die naar Google Lens zou worden gestuurd',
  'The picture, the video of it and what was written down about it are removed from this phone.':
    'De afbeelding, de video ervan en wat erover is genoteerd worden van deze telefoon verwijderd.',
  'The question and its answer leave the chat and memory.':
    'De vraag en het antwoord verdwijnen uit de chat en het geheugen.',
  'The question and its answer leave the chat and memory. If the chat’s running summary held it, the summary is written again from what is left.':
    'De vraag en het antwoord verdwijnen uit de chat en het geheugen. Als de lopende samenvatting van de chat ze bevatte, wordt die opnieuw geschreven met wat er overblijft.',
  'The video file is no longer on this phone, so it can’t be played here.':
    'Het videobestand staat niet meer op deze telefoon en kan hier niet worden afgespeeld.',
  "There isn't enough room on this phone. Free some space, then try again.":
    'Er is niet genoeg ruimte op deze telefoon. Maak wat ruimte vrij en probeer het opnieuw.',
  'Thought {n} s': '{n} s nagedacht',
  'To ask me something, say {wake} first, or use the mic or the keyboard.':
    'Om mij iets te vragen, zeg eerst {wake} of gebruik de microfoon of het toetsenbord.',
  'To: {recipients}': 'Aan: {recipients}',
  Today: 'Vandaag',
  'Transcribing…': 'Transcriberen…',
  'Turning it into text on this phone… {pct}%. You can leave the app; it carries on.':
    'Wordt op deze telefoon omgezet in tekst… {pct}%. Je kunt de app verlaten; het gaat door.',
  'Turning its speech into text on this phone… {pct}%. You can leave the app; it carries on.':
    'De spraak wordt op deze telefoon omgezet in tekst… {pct}%. Je kunt de app verlaten; het gaat door.',
  'USB camera': 'USB-camera',
  'Version {i} of {n}': 'Versie {i} van {n}',
  'Video still': 'Videostilstand',
  'Video · {name}': 'Video · {name}',
  'Voice chat ended: I heard nothing.': 'Spraakchat beëindigd: ik hoorde niets.',
  'Voice {id}': 'Stem {id}',
  'Waiting for internet: sends by itself': 'Wacht op internet: verstuurt vanzelf',
  'Watching. {cam}': 'Kijkt mee. {cam}',
  'Web page': 'Webpagina',
  'Web page · {name}': 'Webpagina · {name}',
  'What is wrong with it?': 'Wat is er mis mee?',
  'Word document': 'Word-document',
  Yesterday: 'Gisteren',
  'Your note': 'Je notitie',
  Zip: 'Zip',
  'a video link': 'een videolink',
  'answered in {n} s': 'in {n} s beantwoord',
  'at {time}': 'om {time}',
  'just now': 'zojuist',
  'low {temp}': 'laagste {temp}',
  'not saved': 'niet opgeslagen',
  'not sent': 'niet verstuurd',
  'yesterday at {time}': 'gisteren om {time}',
  '{action} in {app}': '{action} in {app}',
  '{a} and {b}': '{a} en {b}',
  '{day} at {time}': '{day} om {time}',
  '{error} Close it with the ✕ to ask about something else.':
    '{error} Sluit het met de ✕ om iets anders te vragen.',
  '{hours} {minutes} later': '{hours} {minutes} later',
  '{h} h later': '{h} u later',
  '{h} h {m} min later': '{h} u {m} min later',
  '{i} of {n} · {question}': '{i} van {n} · {question}',
  '{label} attached': '{label} bijgevoegd',
  '{label}, available in a moment': '{label}, zo beschikbaar',
  '{label}. Hide the sources': '{label}. Bronnen verbergen',
  '{label}. Show the sources': '{label}. Bronnen tonen',
  '{lens} camera': '{lens}camera',
  '{n} files': '{n} bestanden',
  '{n} hours': '{n} uur',
  '{n} messages are waiting their turn.': '{n} berichten wachten op hun beurt.',
  '{n} messages, up to the latest.': '{n} berichten, tot en met het laatste.',
  '{n} min ago': '{n} min geleden',
  '{n} min later': '{n} min later',
  '{n} minutes': '{n} minuten',
  '{n} minutes ago': '{n} minuten geleden',
  '{reason}. {cam}': '{reason}. {cam}',
  '{span} later': '{span} later',
  '{status} · {n} s': '{status} · {n} s',
  '{type} · {name}': '{type} · {name}',
  '{who}, {when}: {text}': '{who}, {when}: {text}',
  '…and {n} more': '… en nog {n}',
  'Listening for “{phrase}”': 'Ik luister naar ‘{phrase}’',
  '24 more European languages heard and translated into English (0.5 GB on Wi-Fi).':
    '24 andere Europese talen worden gehoord en naar het Engels vertaald (0,5 GB via wifi).',
  '480p video (about 0.27 GB an hour) and fewer frames, for longer on one charge.':
    '480p-video (ongeveer 0,27 GB per uur) en minder beelden, voor langer gebruik op één lading.',
  'A SearXNG address (https) used for online lookups; empty for none.':
    'Een SearXNG-adres (https) voor online opzoeken; leeg voor geen.',
  'A Sidekick keyboard with a microphone: tap it and speak to type in any app (switched on in the phone’s keyboard settings).':
    'Een Sidekick-toetsenbord met microfoon: tik erop en spreek om in elke app te typen (aan te zetten in de toetsenbordinstellingen van de telefoon).',
  'A card asks first each time Sidekick reads or uses another app or phone function; sending, sharing or deleting always asks, even when this is off.':
    'Een kaart vraagt eerst elke keer dat Sidekick een andere app of telefoonfunctie leest of gebruikt; versturen, delen of verwijderen vraagt altijd, ook als dit uit staat.',
  'A light tick on send, cancel and when listening starts.':
    'Een lichte tik bij versturen, annuleren en wanneer het luisteren begint.',
  'A plugged-in USB camera or the phone camera.':
    'Een aangesloten USB-camera of de telefooncamera.',
  'A read-only copy of your contacts, for numbers and naming voices.':
    'Een alleen-lezen kopie van je contacten, voor nummers en het benoemen van stemmen.',
  'A searchable memory copy of events; asking about your calendar works without it.':
    'Een doorzoekbare geheugenkopie van afspraken; vragen over je agenda werkt ook zonder.',
  'A shortcut with that name in the Shortcuts app':
    'Een opdracht met die naam in de Opdrachten-app',
  'Add a folder (the folder picker opens) or remove one by name.':
    'Een map toevoegen (de mapkiezer opent) of er een op naam verwijderen.',
  'Add a photo folder (the folder picker opens) or remove one by name.':
    'Een fotomap toevoegen (de mapkiezer opent) of er een op naam verwijderen.',
  'Add and change events': 'Afspraken toevoegen en wijzigen',
  'Add files (the file picker opens) or remove one by name.':
    'Bestanden toevoegen (de bestandskiezer opent) of er een op naam verwijderen.',
  'Add the Ask Sidekick tile.': 'De tegel ‘Vraag het Sidekick’ toevoegen.',
  'Add the Sidekick widget.': 'De Sidekick-widget toevoegen.',
  'Add the place you are at now, or remove one by name.':
    'Voeg de plek toe waar je nu bent, of verwijder er een op naam.',
  'After a 5 s countdown, at once, or ask first.': 'Na 5 s aftellen, meteen, of eerst vragen.',
  'After you tap the mic, stop listening when you pause for a few seconds.':
    'Na een tik op de microfoon stopt het luisteren als je een paar seconden pauzeert.',
  'Alarms and timers': 'Wekkers en timers',
  'All memories, people, facts, photos, video, settings and models.':
    'Alle herinneringen, personen, feiten, foto’s, video’s, instellingen en modellen.',
  'An encrypted backup file to keep, and restoring from one.':
    'Een versleuteld back-upbestand om te bewaren, en terugzetten vanuit een bestand.',
  'An iPhone doesn’t let an app read the sound of another app or of a call, so I can’t subtitle what the phone is playing. Live captions can show what the microphone hears, so play it out loud next to the phone.':
    'Een iPhone laat een app het geluid van een andere app of van een gesprek niet lezen, dus ik kan niet ondertitelen wat de telefoon afspeelt. Live ondertitels kunnen tonen wat de microfoon hoort, dus speel het hardop af naast de telefoon.',
  'Android asks before Sidekick may read what the phone is playing. You said no, so subtitles are off. Tap Start to be asked again.':
    'Android vraagt of Sidekick mag lezen wat de telefoon afspeelt. Je zei nee, dus ondertitels staan uit. Tik op Starten om het opnieuw te worden gevraagd.',
  'Android gives the phone’s playing sound only to apps with the microphone permission. Allow the microphone for Sidekick, then tap Start.':
    'Android geeft het geluid dat de telefoon afspeelt alleen aan apps met microfoontoestemming. Geef Sidekick toegang tot de microfoon en tik dan op Starten.',
  'Android only': 'Alleen Android',
  'Android’s Alarms & reminders permission, so nothing runs late.':
    'De Android-toestemming ‘Wekkers en herinneringen’, zodat niets te laat gebeurt.',
  'Answer about birthdays': 'Antwoorden over verjaardagen',
  'Answer about your steps, distance, sleep, heart rate and workouts from the phone’s health data.':
    'Antwoorden over je stappen, afstand, slaap, hartslag en trainingen uit de gezondheidsgegevens van de telefoon.',
  'Answer about your steps, distance, sleep, heart rate and workouts from the phone’s health data. Read when you ask; nothing is stored or sent.':
    'Antwoorden over je stappen, afstand, slaap, hartslag en trainingen uit de gezondheidsgegevens van de telefoon. Gelezen als je het vraagt; niets wordt opgeslagen of verstuurd.',
  'Answer from your calendar and add or change events after you confirm.':
    'Antwoorden uit je agenda en afspraken toevoegen of wijzigen nadat je bevestigt.',
  'Apple Health permission for each kind of data (asked the first time)':
    'Apple Gezondheid-toestemming voor elk soort gegevens (wordt de eerste keer gevraagd)',
  'Apple Home didn’t give me your home. Allow Sidekick under Settings → Privacy & Security → HomeKit, and check the home is set up in the Home app.':
    'Apple Woning gaf me je woning niet. Geef Sidekick toegang onder Instellingen → Privacy en beveiliging → HomeKit en controleer of de woning is ingesteld in de Woning-app.',
  'Apple Home refused that.': 'Apple Woning weigerde dat.',
  'Ask me, allow, or Wi-Fi only.': 'Mij vragen, toestaan of alleen wifi.',
  'Audio for listening back (about 7 MB an hour of speech).':
    'Audio om terug te luisteren (ongeveer 7 MB per uur spraak).',
  'Back up to Google Drive': 'Back-up naar Google Drive',
  'Battery, storage and phone status': 'Batterij, opslag en telefoonstatus',
  'Battery, storage, memory, what is switched on (Bluetooth, Wi-Fi, sound, display), steps and screen time when you ask; read or copy the clipboard; ring the phone when you can’t find it.':
    'Batterij, opslag, geheugen, wat aan staat (Bluetooth, wifi, geluid, scherm), stappen en schermtijd als je het vraagt; het klembord lezen of kopiëren; de telefoon laten overgaan als je hem niet kunt vinden.',
  'Calendar permission (asked the first time)': 'Agendatoestemming (wordt de eerste keer gevraagd)',
  'Call someone after you tap Call.': 'Iemand bellen nadat je op Bellen tikt.',
  'Call straight away (no dialler step)': 'Meteen bellen (zonder tussenstap in de belapp)',
  'Camera frames remembered each second.': 'Camerabeelden die elke seconde worden onthouden.',
  'Camera, headphone or phone microphone.': 'Camera-, hoofdtelefoon- of telefoonmicrofoon.',
  'Captions need a newer version of the app.':
    'Ondertitels hebben een nieuwere versie van de app nodig.',
  'Save, change and delete contacts (you confirm each one)':
    'Contacten opslaan, wijzigen en verwijderen (je bevestigt elk contact)',
  'Contacts permission (asked the first time)':
    'Contactentoestemming (wordt de eerste keer gevraagd)',
  'Control playback': 'Weergave bedienen',
  'Copy all your data to a folder you choose.': 'Kopieer al je gegevens naar een map naar keuze.',
  'Delete what Sidekick learned of how you sound; it learns it again from your next questions.':
    'Wis wat Sidekick heeft geleerd over hoe je klinkt; het leert dat opnieuw van je volgende vragen.',
  'Delete what was read from your photos; it is read again, newest first.':
    'Wis wat uit je foto’s is gelezen; het wordt opnieuw gelezen, de nieuwste eerst.',
  'Do Not Disturb': 'Niet storen',
  'Do Not Disturb access and "Modify system settings" (asked the first time)':
    'Toegang tot ‘Niet storen’ en ‘Systeeminstellingen wijzigen’ (wordt de eerste keer gevraagd)',
  'Download better AI models on Wi-Fi while charging and switch automatically.':
    'Betere AI-modellen downloaden via wifi tijdens het opladen en automatisch overschakelen.',
  'Email (Gmail)': 'E-mail (Gmail)',
  Event: 'Afspraak',
  'Events you ask for: added after a 5 s countdown, at once, or ask first (messages, emails and calls always wait for your tap).':
    'Afspraken waar je om vraagt: toegevoegd na 5 s aftellen, meteen, of eerst vragen (berichten, e-mails en gesprekken wachten altijd op je tik).',
  'Every remembered position and the town names on memories.':
    'Elke onthouden positie en de plaatsnamen bij herinneringen.',
  'Everything from the last few minutes or hours, or from between two times.':
    'Alles van de laatste minuten of uren, of tussen twee tijdstippen.',
  'Everything from the last hour.': 'Alles van het laatste uur.',
  'Everything from today.': 'Alles van vandaag.',
  'Everything kept from notes, folders, calendar, contacts or notifications.':
    'Alles wat bewaard is uit notities, mappen, agenda, contacten of meldingen.',
  'Face ID or the iPhone’s passcode to open Sidekick.':
    'Face ID of de toegangscode van de iPhone om Sidekick te openen.',
  'Face, fingerprint or the phone’s PIN to open Sidekick.':
    'Gezicht, vingerafdruk of de pincode van de telefoon om Sidekick te openen.',
  'Find my phone (rings for 30 s)': 'Mijn telefoon zoeken (gaat 30 s over)',
  'Find numbers and email addresses for the people you name, and change or delete a contact after you confirm.':
    'Nummers en e-mailadressen vinden van de mensen die je noemt, en een contact wijzigen of verwijderen nadat je bevestigt.',
  'Find photos and screenshots by what they show and the words in them.':
    'Foto’s en schermafbeeldingen vinden aan de hand van wat ze tonen en de woorden erin.',
  'Frees 0.7 GB; pictures already made stay.':
    'Maakt 0,7 GB vrij; al gemaakte afbeeldingen blijven.',
  'Google Tasks': 'Google Taken',
  'Google could not be reached. Check the internet and try again.':
    'Google was niet te bereiken. Controleer je internet en probeer het opnieuw.',
  'Google does not recognise this build of Sidekick (its app name and signing key are not registered for Google sign-in), so it cannot connect. Builds from the store can.':
    'Google herkent deze build van Sidekick niet (de appnaam en ondertekeningssleutel zijn niet geregistreerd voor inloggen met Google), dus verbinden lukt niet. Builds uit de store kunnen dat wel.',
  'Google sign-in failed, so it stays off.': 'Inloggen met Google is mislukt, dus het blijft uit.',
  'Google sign-in is not available on this phone.':
    'Inloggen met Google is niet beschikbaar op deze telefoon.',
  'Google sign-in is not set up in this build.':
    'Inloggen met Google is niet ingesteld in deze build.',
  'Google sign-in was cancelled, so it stays off.':
    'Inloggen met Google is geannuleerd, dus het blijft uit.',
  'Headphones or the phone speaker.': 'Hoofdtelefoon of de telefoonluidspreker.',
  Health: 'Gezondheid',
  'Health Connect, and its permission for each kind of data (asked the first time)':
    'Health Connect en de toestemming ervan voor elk soort gegevens (wordt de eerste keer gevraagd)',
  'Higher reads small text better but answers more slowly.':
    'Hoger leest kleine tekst beter, maar antwoordt langzamer.',
  'How fast answers are spoken, 50% to 200%.':
    'Hoe snel antwoorden worden uitgesproken, 50% tot 200%.',
  'I couldn’t reach Apple Home. Open the Home app and check the home and its hub (Apple TV or HomePod) are online.':
    'Ik kon Apple Woning niet bereiken. Open de Woning-app en controleer of de woning en de hub (Apple TV of HomePod) online zijn.',
  'I couldn’t reach your Home Assistant box. Check that the phone is on your home Wi-Fi and the address in Settings → Connections → Smart home is right.':
    'Ik kon je Home Assistant-box niet bereiken. Controleer of de telefoon op je wifi thuis zit en of het adres in Instellingen → Koppelingen → Slim huis klopt.',
  'In driving and walking mode, say who is calling and answer or decline when you say so.':
    'In rij- en loopmodus zeggen wie er belt en opnemen of weigeren als je dat zegt.',
  'Keep photos you ask about, so later questions can look again.':
    'Foto’s waarover je vraagt bewaren, zodat latere vragen ze opnieuw kunnen bekijken.',
  'Keep the text of other apps’ notifications.': 'De tekst van meldingen van andere apps bewaren.',
  'Keep transcripts of what is said around you while listening.':
    'Transcripties bewaren van wat er om je heen wordt gezegd tijdens het luisteren.',
  'Keep your Sidekick to-dos and reminders in step with Google Tasks, both ways.':
    'Houd je Sidekick-taken en herinneringen gelijk met Google Taken, in beide richtingen.',
  'Keep your Sidekick to-dos and reminders in step with Google Tasks, both ways. Sends only the to-do titles, dates and done state.':
    'Houd je Sidekick-taken en herinneringen gelijk met Google Taken, in beide richtingen. Alleen de titels, datums en de status afgerond worden verstuurd.',
  'Languages whose speech model is kept for interpreting.':
    'Talen waarvan het spraakmodel wordt bewaard voor het tolken.',
  'Lets Sidekick add, read, tick off, change and delete reminders in the iPhone’s Reminders app; asked the first time you need it.':
    'Laat Sidekick herinneringen toevoegen, lezen, afvinken, wijzigen en verwijderen in de Herinneringen-app van de iPhone; wordt gevraagd de eerste keer dat het nodig is.',
  'Lets Sidekick change a contact’s number, email, name or company and delete a contact, each only after you confirm on a card; asked the first time you need it.':
    'Laat Sidekick het nummer, e-mailadres, de naam of het bedrijf van een contact wijzigen en een contact verwijderen, telkens pas nadat je op een kaart bevestigt; wordt gevraagd de eerste keer dat het nodig is.',
  'Lets Sidekick change the screen brightness when you ask.':
    'Laat Sidekick de schermhelderheid wijzigen als je erom vraagt.',
  'Lets Sidekick find and show your photos when you ask.':
    'Laat Sidekick je foto’s zoeken en tonen als je erom vraagt.',
  'Lets Sidekick find the number or email of a person you name.':
    'Laat Sidekick het nummer of e-mailadres vinden van een persoon die je noemt.',
  'Lets Sidekick read and answer your messages and control music.':
    'Laat Sidekick je berichten lezen en beantwoorden en muziek bedienen.',
  'Lets Sidekick read your calendar and change events after you confirm.':
    'Laat Sidekick je agenda lezen en afspraken wijzigen nadat je bevestigt.',
  'Lets Sidekick say where you are and what is near.':
    'Laat Sidekick zeggen waar je bent en wat er in de buurt is.',
  'Lets Sidekick see how long each app was open, for screen time.':
    'Laat Sidekick zien hoe lang elke app open was, voor de schermtijd.',
  'Lets Sidekick show reminders and answers that were waiting.':
    'Laat Sidekick herinneringen en antwoorden tonen die op je wachtten.',
  'Lets Sidekick start a call itself, after you confirm on a card.':
    'Laat Sidekick zelf een gesprek starten, nadat je op een kaart bevestigt.',
  'Lets Sidekick switch Do Not Disturb on and off when you ask.':
    'Laat Sidekick ‘Niet storen’ aan- en uitzetten als je erom vraagt.',
  'Listen is on: it keeps what it usually keeps. These captions are not saved unless you tap Keep.':
    'Luisteren staat aan: het bewaart wat het gewoonlijk bewaart. Deze ondertitels worden niet opgeslagen tenzij je op Bewaren tikt.',
  'Listening pauses every day between the start and end times.':
    'Het luisteren pauzeert elke dag tussen de begin- en eindtijd.',
  'Location track, named places and parking, kept on the phone.':
    'Locatiespoor, benoemde plaatsen en parkeerplek, bewaard op de telefoon.',
  'Look things up on Wikipedia and DuckDuckGo (sends only the question).':
    'Dingen opzoeken op Wikipedia en DuckDuckGo (verstuurt alleen de vraag).',
  'Look up contacts': 'Contacten opzoeken',
  'Make Sidekick the assistant this phone opens, in place of the built-in one.':
    'Maak Sidekick de assistent die deze telefoon opent, in plaats van de ingebouwde.',
  'Maps and directions': 'Kaarten en routes',
  'Media & Apple Music (asked the first time)':
    'Media en Apple Music (wordt de eerste keer gevraagd)',
  'Media & Apple Music, for songs in your music library (asked the first time)':
    'Media en Apple Music, voor nummers in je muziekbibliotheek (wordt de eerste keer gevraagd)',
  Messages: 'Berichten',
  'Microphone permission is needed for captions.':
    'Voor ondertitels is microfoontoestemming nodig.',
  'Microphone permission is needed for captions. Android won’t ask again: allow it in the phone’s settings.':
    'Voor ondertitels is microfoontoestemming nodig. Android vraagt het niet opnieuw: sta het toe in de instellingen van de telefoon.',
  'Minutes away before the lock asks again.': 'Minuten weg voordat het slot opnieuw vraagt.',
  'Motion & Fitness for steps (asked the first time)':
    'Beweging en fitness voor stappen (wordt de eerste keer gevraagd)',
  'Music and media': 'Muziek en media',
  'No photo reading on battery below this level.':
    'Geen foto’s lezen op batterij onder dit niveau.',
  'Not possible on iPhone: Apple doesn’t allow it':
    'Niet mogelijk op iPhone: Apple staat het niet toe',
  'Notes of each conversation heard with Listen on.':
    'Notities van elk gesprek dat is gehoord terwijl Luisteren aan stond.',
  'Notes you type for Sidekick to remember.': 'Notities die je typt zodat Sidekick ze onthoudt.',
  'Nothing to subtitle.': 'Niets om te ondertitelen.',
  'Notification access for reading and replying':
    'Toegang tot meldingen om te lezen en te antwoorden',
  'Older memories are deleted automatically.':
    'Oudere herinneringen worden automatisch verwijderd.',
  'Only keep other people’s speech after they agree; Automatic follows the local law.':
    'De spraak van anderen alleen bewaren nadat ze akkoord gaan; Automatisch volgt de lokale wet.',
  'Open Sidekick on screen, then try again.': 'Open Sidekick op het scherm en probeer het opnieuw.',
  'Open Wi-Fi, Bluetooth, data and airplane switches':
    'Schakelaars voor wifi, bluetooth, data en vliegtuigmodus openen',
  'Open apps by name': 'Apps openen op naam',
  'Open apps, torch, each volume, the ringer, Do Not Disturb, brightness, auto-rotate, the screen timeout, and "play X on Spotify".':
    'Opent apps, zaklamp, elk volume, de beltoon, ‘Niet storen’, helderheid, automatisch draaien, de schermtime-out en ‘speel X op Spotify’.',
  'Open apps, torch, each volume, the ringer, Do Not Disturb, brightness, auto-rotate, the screen timeout, and "play X on Spotify". Wi-Fi, Bluetooth, mobile data and airplane mode open their switch: Android doesn’t let apps flip them.':
    'Opent apps, zaklamp, elk volume, de beltoon, ‘Niet storen’, helderheid, automatisch draaien, de schermtime-out en ‘speel X op Spotify’. Wifi, bluetooth, mobiele data en vliegtuigmodus openen hun schakelaar: Android laat apps ze niet omzetten.',
  'Open directions': 'Route openen',
  'Open the common apps by name, the torch and the screen brightness, and "play X on Spotify" or "on YouTube": the app opens at the search, and a song from your music library plays at once. iPhone lets apps change nothing else of the phone or see which apps are installed; asked for another switch, Sidekick says where it is.':
    'Opent veelgebruikte apps op naam, de zaklamp en de schermhelderheid, en ‘speel X op Spotify’ of ‘op YouTube’: de app opent bij de zoekopdracht en een nummer uit je muziekbibliotheek wordt meteen afgespeeld. De iPhone laat apps niets anders aan de telefoon wijzigen of zien welke apps zijn geïnstalleerd; bij een andere schakelaar zegt Sidekick waar die staat.',
  'Order a ride (Uber with the destination set; Bolt, Lyft, FREENOW open ready), navigate with Waze, and search YouTube, Spotify, Amazon, the Play Store, Maps or the web.':
    'Een rit bestellen (Uber met de bestemming ingesteld; Bolt, Lyft, FREENOW openen klaar), navigeren met Waze en zoeken in YouTube, Spotify, Amazon, de Play Store, Maps of het web.',
  'Order a ride (Uber with the destination set; Bolt, Lyft, FREENOW open ready), navigate with Waze, and search YouTube, Spotify, Amazon, the Play Store, Maps or the web. You finish in that app.':
    'Een rit bestellen (Uber met de bestemming ingesteld; Bolt, Lyft, FREENOW openen klaar), navigeren met Waze en zoeken in YouTube, Spotify, Amazon, de Play Store, Maps of het web. Je rondt af in die app.',
  'Order a ride (Uber with the destination set; Lyft opens ready), navigate with Waze, and search YouTube, Spotify, Amazon, Maps or the web.':
    'Een rit bestellen (Uber met de bestemming ingesteld; Lyft opent klaar), navigeren met Waze en zoeken in YouTube, Spotify, Amazon, Maps of het web.',
  'Order a ride (Uber with the destination set; Lyft opens ready), navigate with Waze, and search YouTube, Spotify, Amazon, Maps or the web. You finish in that app.':
    'Een rit bestellen (Uber met de bestemming ingesteld; Lyft opent klaar), navigeren met Waze en zoeken in YouTube, Spotify, Amazon, Maps of het web. Je rondt af in die app.',
  'Other apps': 'Andere apps',
  'Phone controls': 'Telefoonbediening',
  'Phone info': 'Telefooninfo',
  'Phone permission for straight-away calls (asked the first time)':
    'Telefoontoestemming voor directe gesprekken (wordt de eerste keer gevraagd)',
  'Photos you take in Sidekick also go to the phone’s own photos.':
    'Foto’s die je in Sidekick maakt, komen ook in de eigen foto’s van de telefoon.',
  'Physical activity for steps and Usage access for screen time (asked the first time)':
    'Lichamelijke activiteit voor stappen en gebruikstoegang voor schermtijd (wordt de eerste keer gevraagd)',
  'Pick which photos Sidekick may see (the phone’s own picker opens).':
    'Kies welke foto’s Sidekick mag zien (de keuzelijst van de telefoon opent).',
  "Play from your music library, and play, pause, skip and say what's playing in Apple's Music app.":
    'Afspelen uit je muziekbibliotheek, en afspelen, pauzeren, overslaan en zeggen wat er speelt in de Apple Muziek-app.',
  "Play from your music library, and play, pause, skip and say what's playing in Apple's Music app. Other apps can't be controlled on iPhone.":
    'Afspelen uit je muziekbibliotheek, en afspelen, pauzeren, overslaan en zeggen wat er speelt in de Apple Muziek-app. Andere apps kunnen op de iPhone niet worden bediend.',
  'Play songs, albums and podcasts by name': 'Nummers, albums en podcasts afspelen op naam',
  "Play, pause, skip, jump ahead or back, and tell you what's playing.":
    'Afspelen, pauzeren, overslaan, vooruit of terug springen en zeggen wat er speelt.',
  'Propose to-dos, events and reminders from what is said (each waits for approval).':
    'Taken, afspraken en herinneringen voorstellen op basis van wat er gezegd wordt (elk wacht op goedkeuring).',
  'RSS or Atom feeds (https) read for news questions.':
    'RSS- of Atom-feeds (https) worden gelezen voor nieuwsvragen.',
  'Read a message aloud and wait for yes before it sends.':
    'Een bericht hardop voorlezen en wachten op ja voordat het wordt verstuurd.',
  'Read and copy the clipboard': 'Het klembord lezen en kopiëren',
  'Read documents, spreadsheets and PDFs in folders and files you pick.':
    'Documenten, spreadsheets en pdf’s lezen in mappen en bestanden die je kiest.',
  'Read health data when asked': 'Gezondheidsgegevens lezen als erom wordt gevraagd',
  'Read my calendar': 'Mijn agenda lezen',
  'Read new messages as they arrive.': 'Nieuwe berichten lezen zodra ze binnenkomen.',
  'Read new messages when asked': 'Nieuwe berichten lezen als erom wordt gevraagd',
  'Read new photos a little at a time on battery too (off: only while charging).':
    'Nieuwe foto’s ook op batterij beetje bij beetje lezen (uit: alleen tijdens het opladen).',
  'Read notifications when asked': 'Meldingen lezen als erom wordt gevraagd',
  'Read texts and send them directly (when Sidekick is your assistant)':
    'Sms’jes lezen en direct versturen (als Sidekick je assistent is)',
  'Read your notifications to you when you ask.': 'Je meldingen voorlezen als je erom vraagt.',
  'Read your notifications to you when you ask. Nothing is kept unless you turn on the memory source.':
    'Je meldingen voorlezen als je erom vraagt. Er wordt niets bewaard tenzij je de geheugenbron aanzet.',
  'Read, search and draft mail in your own mailbox (IMAP and SMTP); Android only.':
    'Mail lezen, zoeken en opstellen in je eigen mailbox (IMAP en SMTP); alleen Android.',
  'Reads what this phone plays, on the phone; nothing is saved unless you tap Keep. Calls, and apps that block capture (most paid video and music apps), stay silent here. Use split screen to watch while you read.':
    'Leest wat deze telefoon afspeelt, op de telefoon; er wordt niets opgeslagen tenzij je op Bewaren tikt. Gesprekken en apps die opnemen blokkeren (de meeste betaalde video- en muziekapps) blijven hier stil. Gebruik gesplitst scherm om te kijken terwijl je leest.',
  'Recent frames looked at for a question.': 'Recente beelden die voor een vraag zijn bekeken.',
  'Recommended for this phone, or a fixed model.':
    'Aanbevolen voor deze telefoon, of een vast model.',
  Reminder: 'Herinnering',
  'Reply from Sidekick (through the notification)': 'Antwoorden vanuit Sidekick (via de melding)',
  Rides: 'Ritten',
  'Rolling camera video (about 0.5 GB an hour).':
    'Doorlopende camerabeelden (ongeveer 0,5 GB per uur).',
  'Run my automations by name': 'Mijn automatiseringen uitvoeren op naam',
  'Run your own Tasker tasks by name.': 'Voer je eigen Tasker-taken uit op naam.',
  'Run your own shortcuts from the Shortcuts app by name.':
    'Voer je eigen snelkoppelingen uit de Opdrachten-app uit op naam.',
  'Say answers out loud.': 'Antwoorden hardop uitspreken.',
  'Say what is about to be added and wait for yes.':
    'Zeggen wat er gaat worden toegevoegd en wachten op ja.',
  "Say what's playing": 'Zeggen wat er speelt',
  'Screen brightness, rotation and timeout': 'Schermhelderheid, rotatie en time-out',
  'Screen time per app': 'Schermtijd per app',
  'Search and Waze': 'Zoeken en Waze',
  'Send emails from Sidekick': 'E-mails versturen vanuit Sidekick',
  'Send emails you approve from your Gmail account.':
    'Verstuur e-mails die je goedkeurt vanuit je Gmail-account.',
  'Send emails you approve from your Gmail account. Sidekick cannot read your mail.':
    'Verstuur e-mails die je goedkeurt vanuit je Gmail-account. Sidekick kan je mail niet lezen.',
  'Set alarms and timers': 'Wekkers en timers instellen',
  'Set alarms and timers in your Clock app.': 'Stel wekkers en timers in in je Klok-app.',
  'Show what is said on the main screen while listening (display only).':
    'Tonen wat er gezegd wordt op het hoofdscherm tijdens het luisteren (alleen weergave).',
  'Shown here only. Nothing is saved unless you tap Keep.':
    'Alleen hier getoond. Er wordt niets opgeslagen tenzij je op Bewaren tikt.',
  'Sign in with Google': 'Inloggen met Google',
  'Sign in with Google the first time you send':
    'Inloggen met Google de eerste keer dat je verstuurt',
  'Small app fixes on Wi-Fi, without an App Store update.':
    'Kleine app-fixes via wifi, zonder App Store-update.',
  'Small app updates on Wi-Fi; off means the app never contacts Expo.':
    'Kleine app-updates via wifi; uit betekent dat de app nooit contact opneemt met Expo.',
  'Space left free for the phone.': 'Ruimte die vrij blijft voor de telefoon.',
  'Speech Recognition permission is needed for captions.':
    'Voor ondertitels is toestemming voor spraakherkenning nodig.',
  'Speech models are not downloaded yet.': 'De spraakmodellen zijn nog niet gedownload.',
  'Spoken answers, read-back and bigger buttons when driving or walking.':
    'Gesproken antwoorden, terugluisteren en grotere knoppen tijdens het rijden of lopen.',
  'Spoken answers, read-back and bigger buttons.':
    'Gesproken antwoorden, terugluisteren en grotere knoppen.',
  'Start directions in your maps app.': 'Start de route in je kaarten-app.',
  'Steps (from the phone’s step counter)': 'Stappen (van de stappenteller van de telefoon)',
  'Still frames from the camera.': 'Stilstaande beelden van de camera.',
  'Stop reading new photos and files for now.':
    'Het lezen van nieuwe foto’s en bestanden voorlopig stoppen.',
  'Subtitles for playing audio need Android 10 or later.':
    'Ondertitels voor afgespeeld geluid vereisen Android 10 of nieuwer.',
  'Subtitles for what the phone is playing need Android 10 or later. Live captions can show what the microphone hears instead.':
    'Ondertitels voor wat de telefoon afspeelt vereisen Android 10 of nieuwer. Live ondertitels kunnen in plaats daarvan tonen wat de microfoon hoort.',
  'Subtitles: {from} → {to}': 'Ondertitels: {from} → {to}',
  'Subtitles: {name}': 'Ondertitels: {name}',
  'Suggest saving facts about health, beliefs, sexuality, politics or money.':
    'Voorstellen om feiten over gezondheid, overtuigingen, seksualiteit, politiek of geld op te slaan.',
  'Suggest the local language when you are in another country, and get it on Wi-Fi.':
    'De lokale taal voorstellen als je in een ander land bent, en die via wifi ophalen.',
  'Switch lights, heating and other devices through Apple Home (iPhone) or your own Home Assistant box on your Wi-Fi.':
    'Schakel verlichting, verwarming en andere apparaten via Apple Woning (iPhone) of je eigen Home Assistant-box op je wifi.',
  'Sync with Google Tasks': 'Synchroniseren met Google Taken',
  'Tasker, with Preferences → Misc → Allow External Access turned on':
    'Tasker, met Voorkeuren → Overig → Externe toegang toestaan ingeschakeld',
  'Tell me with a notification when a task finishes or needs me while Sidekick is not open.':
    'Laat me met een melding weten wanneer een taak klaar is of mij nodig heeft terwijl Sidekick niet open is.',
  'That address answered, but not as Home Assistant. Check the address in Settings → Connections → Smart home.':
    'Dat adres antwoordde, maar niet als Home Assistant. Controleer het adres in Instellingen → Koppelingen → Slim huis.',
  'The address and access token of your Home Assistant box; entered on the Smart home page.':
    'Het adres en het toegangstoken van je Home Assistant-box; ingevoerd op de Slim huis-pagina.',
  'The language of the app’s text and of answers; Recommended follows the phone.':
    'De taal van de app-teksten en van antwoorden; Aanbevolen volgt de telefoon.',
  'The live camera keeps remembering with the screen off.':
    'De livecamera blijft onthouden met het scherm uit.',
  'The natural voice or the phone’s own voice.':
    'De natuurlijke stem of de eigen stem van de telefoon.',
  'The optional 0.7 GB model for making pictures; its terms are shown first.':
    'Het optionele model van 0,7 GB voor het maken van afbeeldingen; de voorwaarden worden eerst getoond.',
  'The servers, user name and app password of your mailbox; entered on the Mail page.':
    'De servers, de gebruikersnaam en het app-wachtwoord van je mailbox; ingevoerd op de Mail-pagina.',
  'The small pictures that stay after stills are deleted.':
    'De kleine afbeeldingen die blijven nadat stilstaande beelden zijn verwijderd.',
  'The {language} speech model isn’t on this phone yet. Open the interpreter for {language} once to download it, then come back.':
    'Het spraakmodel voor {language} staat nog niet op deze telefoon. Open de tolk voor {language} één keer om het te downloaden en kom dan terug.',
  'Things Sidekick does by itself; pause, resume or delete one by name.':
    'Dingen die Sidekick zelf doet; pauzeer, hervat of verwijder er een op naam.',
  'Time each chip again on the next question and use the fastest.':
    'Meet elke chip opnieuw bij de volgende vraag en gebruik de snelste.',
  'To-do': 'Taak',
  Torch: 'Zaklamp',
  'Use memories but save nothing until you leave it (or restart).':
    'Herinneringen gebruiken maar niets opslaan totdat je het verlaat (of opnieuw start).',
  'Volume and ringer': 'Volume en beltoon',
  'What you say to start a question.': 'Wat je zegt om een vraag te beginnen.',
  'WhatsApp, Messages, Telegram, Signal: read new messages, reply from the chat, start new conversations.':
    'WhatsApp, Berichten, Telegram, Signal: nieuwe berichten lezen, antwoorden vanuit de chat, nieuwe gesprekken beginnen.',
  'When listening pauses (24-hour time).': 'Wanneer het luisteren pauzeert (24-uursnotatie).',
  'When listening starts again (24-hour time).':
    'Wanneer het luisteren weer begint (24-uursnotatie).',
  'Where new notes are kept: in Sidekick, or handed to a notes app on your phone.':
    'Waar nieuwe notities worden bewaard: in Sidekick of doorgegeven aan een notitie-app op je telefoon.',
  'Where new reminders and to-dos are kept: Sidekick’s own list, or the iPhone’s Reminders app.':
    'Waar nieuwe herinneringen en taken worden bewaard: Sidekicks eigen lijst of de Herinneringen-app van de iPhone.',
  'Where the phone was while Sidekick was open, kept on the phone.':
    'Waar de telefoon was terwijl Sidekick open was, bewaard op de telefoon.',
  'Which side of the phone films.': 'Welke kant van de telefoon filmt.',
  'Who called and missed calls (when Sidekick is your assistant)':
    'Wie er belde en gemiste oproepen (als Sidekick je assistent is)',
  'With other people: nothing around you is transcribed or kept.':
    'Met andere mensen: niets om je heen wordt getranscribeerd of bewaard.',
  'Write new messages (opens the app ready to send)':
    'Nieuwe berichten schrijven (opent de app klaar om te versturen)',
  'Write what each stored frame shows while idle, so later questions work.':
    'Tijdens inactiviteit opschrijven wat elk opgeslagen beeld toont, zodat latere vragen werken.',
  'Your Home Assistant box refused that.': 'Je Home Assistant-box weigerde dat.',
  'Your Home Assistant box refused the access token. Make a new long-lived access token there and enter it in Settings → Connections → Smart home.':
    'Je Home Assistant-box weigerde het toegangstoken. Maak daar een nieuw langlevend toegangstoken en voer het in bij Instellingen → Koppelingen → Slim huis.',
  'Your automations': 'Je automatiseringen',
  today: 'vandaag',
  tomorrow: 'morgen',
  yesterday: 'gisteren',
  'Search the web': 'Zoeken op het web',
  'Ask Sidekick about this page': 'Vraag Sidekick over deze pagina',
  'Tap a result and I will read it for you.': 'Tik op een resultaat en ik lees het voor je.',
  'Reading this page for your question…': 'Ik lees deze pagina voor je vraag…',
  'This page asks for a check. You can complete it here yourself, or close this window and carry on without the web answer.':
    'Deze pagina vraagt om een controle. Je kunt die hier zelf uitvoeren, of dit venster sluiten en verdergaan zonder het antwoord van het web.',
  'This page asks for a check. Go back and open another result.':
    'Deze pagina vraagt om een controle. Ga terug en open een ander resultaat.',
  'Your question about this page': 'Je vraag over deze pagina',
  'Sidekick reads a page only when you tap this, on your phone.':
    'Sidekick leest een pagina alleen als je hierop tikt, op je telefoon.',
  'There is nothing to open.': 'Er is niets te openen.',
  'There is nothing to read on this page. Open another page.':
    'Er is niets te lezen op deze pagina. Open een andere pagina.',
  'I could not read this page. Try again, or open another.':
    'Ik kon deze pagina niet lezen. Probeer het opnieuw of open een andere.',
  Back: 'Terug',
  Forward: 'Vooruit',
  Reload: 'Opnieuw laden',
  Loading: 'Laden',
  'Open in your browser': 'Openen in je browser',
  'Working hours': 'Werktijden',
  'Working hours start': 'Begin van werktijden',
  'Working hours end': 'Einde van werktijden',
  'Free time in your calendar is looked for within these hours on weekdays.':
    'Vrije tijd in je agenda wordt op werkdagen binnen deze tijden gezocht.',
  'When your working day starts (24-hour time).': 'Wanneer je werkdag begint (24-uursnotatie).',
  'When your working day ends (24-hour time).': 'Wanneer je werkdag eindigt (24-uursnotatie).',
  'Call from {name}': 'Oproep van {name}',
  'Someone is calling': 'Er belt iemand',
  'Say who’s calling': 'Zeggen wie er belt',
  'Says the caller’s name aloud when the phone rings, never during another call.':
    'Zegt de naam van de beller hardop als de telefoon gaat, nooit tijdens een ander gesprek.',
  'Picture credit: {credit}. Opens its page': 'Afbeeldingsbron: {credit}. Opent de pagina',
  'Picture: {title}': 'Afbeelding: {title}',
  'Pictures in answers': 'Afbeeldingen bij antwoorden',
  'Show the picture of the Wikipedia article an answer used, with its author and licence (Online lookup on; off saves data).':
    'Toont de afbeelding van het Wikipedia-artikel dat een antwoord gebruikte, met maker en licentie (online zoeken aan; uit bespaart data).',
  'The live camera is off, so I can’t see anything right now. Tap the camera button to take a photo, or switch Seeing on in Context (top right), then ask again.':
    'De live camera staat uit, dus ik kan nu niets zien. Tik op de cameraknop om een foto te maken, of zet ‘Zien’ aan onder ‘Context’ (rechtsboven) en vraag het dan opnieuw.',
  'Switch Seeing on in Context (top right) to turn the camera on.':
    'Zet ‘Zien’ aan onder ‘Context’ (rechtsboven) om de camera aan te zetten.',
  'Switch Seeing on in Context (top right) so I can see.':
    'Zet ‘Zien’ aan onder ‘Context’ (rechtsboven) zodat ik iets kan zien.',
  'On iPhone the live camera works while Sidekick is open: switch Seeing on in Context (top right), then ask what it sees or ask it to watch for something. iPhone apps can’t film in the background, so nothing is recorded while it is closed and there is no video; what the camera saw while open is kept as pictures in your memory (not while Off the record). A photo you take is kept if Remember photos is on.':
    'Op de iPhone werkt de live camera zolang Sidekick open is: zet ‘Zien’ aan onder ‘Context’ (rechtsboven) en vraag dan wat hij ziet of laat hem op iets letten. iPhone-apps kunnen niet op de achtergrond filmen, dus er wordt niets opgenomen zolang de app dicht is en er is geen video; wat de camera zag terwijl de app open was, blijft als afbeeldingen in je geheugen (niet bij ‘Vertrouwelijk’). Een foto die je maakt, wordt bewaard als ‘Foto’s onthouden’ aanstaat.',
  'This iPhone has too little memory to watch with the camera while I answer. Ask what I see instead, with Seeing on in Context.':
    'Deze iPhone heeft te weinig geheugen om met de camera op iets te letten terwijl ik antwoord. Vraag in plaats daarvan wat ik zie, met ‘Zien’ aan onder ‘Context’.',
  'I won’t help find where a private person lives, or other private details about someone. I haven’t searched for it.':
    'Ik help niet om uit te zoeken waar een privépersoon woont, of om andere privégegevens van iemand te vinden. Ik heb er niet naar gezocht.',
  'I couldn’t check that search, so I haven’t sent it. Please ask again.':
    'Ik kon die zoekopdracht niet controleren en heb hem daarom niet verstuurd. Vraag het nog eens.',
  'That isn’t saved on this phone, and it isn’t something the web would have, so I haven’t searched for it.':
    'Dat is niet opgeslagen op deze telefoon en het staat ook niet op internet, dus ik heb er niet naar gezocht.',
  'Saved on this phone: “{note}”': 'Opgeslagen op deze telefoon: “{note}”',
  'I won’t search for that.': 'Daar zoek ik niet naar.',
  'For well-known people, I could answer with the Wikipedia download in Settings → Offline knowledge.':
    'Over bekende mensen zou ik kunnen antwoorden met de Wikipedia-download in Instellingen → Offline kennis.',
  '{name} is in your contacts, with no address saved.':
    '{name} staat in je contacten, maar zonder opgeslagen adres.',
  'It won’t go back by itself at {time}. Switch it back yourself, or ask me for a reminder.':
    'Dit gaat om {time} niet vanzelf terug. Zet het zelf terug of vraag me om een herinnering.',
  'Your phone hides what some notifications say from me ({apps}). Open the app to read them.':
    'Je telefoon verbergt voor mij wat er in sommige meldingen staat ({apps}). Open de app om ze te lezen.',
  'every day': 'elke dag',
  'Monday to Friday': 'maandag tot en met vrijdag',
  'every month': 'elke maand',
  'every year': 'elk jaar',
  'every month on day {n}': 'elke maand op dag {n}',
  'every week: {day}': 'elke week: {day}',
  'first {when}': 'eerste keer {when}',
  'Sends {when}': 'Wordt verzonden: {when}',
  'Set up this routine?': 'Deze routine instellen?',
  'until {when}': 'tot en met {when}',
  '(or its last day)': '(of de laatste dag)',
  'no day or time, so I won’t remind you': 'geen dag of tijd, dus ik herinner je er niet aan',
  'This version of Sidekick can’t see your call history.':
    'Deze versie van Sidekick kan je belgeschiedenis niet zien.',
  'With notification access, under Settings → Connections → Notifications, I can read out missed-call notifications. Your Phone app has the full list.':
    'Met toegang tot meldingen (Instellingen → Verbindingen → Meldingen) kan ik meldingen van gemiste oproepen voorlezen. De volledige lijst staat in je Telefoon-app.',
  'I see no notification from your phone app that answers this. Your Phone app has the full list.':
    'Ik zie geen melding van je telefoonapp die dit beantwoordt. De volledige lijst staat in je Telefoon-app.',
  'Your phone app’s notifications show:': 'De meldingen van je telefoonapp tonen:',
  'This version of Sidekick can’t see your call history, so I can’t tell who rang last. Tell me who to call.':
    'Deze versie van Sidekick kan je belgeschiedenis niet zien, dus ik weet niet wie het laatst belde. Zeg me wie ik moet bellen.',
  'Sidekick can get things wrong. Check anything important.':
    'Sidekick kan zich vergissen. Controleer alles wat belangrijk is.',
};

export default table;
