/** German. English text → its translation; see ../index.ts. Kept in the order of the English text. */
const table: Record<string, string> = {
  'Here is the picture.': 'Hier ist das Bild.',
  'No alarm is set.': 'Es ist kein Wecker gestellt.',
  'The download has stalled. Sidekick keeps trying.':
    'Der Download steht still. Sidekick versucht es weiter.',
  'To set one, say the time.': 'Nenne eine Uhrzeit, um einen zu stellen.',
  'I didn’t do that: nothing was set, sent or changed. Try saying it another way.':
    'Das habe ich nicht getan: Es wurde nichts eingestellt, gesendet oder geändert. Versuch es mit anderen Worten.',
  'Nothing was set, sent or changed.': 'Es wurde nichts eingestellt, gesendet oder geändert.',
  'About the answer before:': 'Zur Antwort davor:',
  'Correction: your camera’s memory has pictures, and I didn’t look at them for this answer. Ask what the camera saw and I will.':
    'Korrektur: Im Kameraspeicher gibt es Bilder, und ich habe sie für diese Antwort nicht angesehen. Frag, was die Kamera gesehen hat, dann schaue ich nach.',
  'Correction: I didn’t do that. Nothing was set, sent or changed.':
    'Korrektur: Das habe ich nicht getan. Es wurde nichts eingestellt, gesendet oder geändert.',
  '1. Here, send a backup straight to the new phone with Quick Share, AirDrop or a cable. Sidekick uploads nothing; the file only goes online if you pick an online app.':
    '1. Sende hier ein Backup direkt an das neue Handy, mit Quick Share, AirDrop oder einem Kabel. Sidekick lädt nichts hoch; die Datei geht nur online, wenn du eine Online-App wählst.',
  '2. On the new phone, install Sidekick and finish its set-up.':
    '2. Installiere Sidekick auf dem neuen Handy und schließe die Einrichtung ab.',
  '3. There, save the received file to Files, use “Restore from a file” below, and type your passphrase. It works between Android and iPhone.':
    '3. Speichere dort die empfangene Datei in „Dateien“, nutze unten „Aus einer Datei wiederherstellen“ und gib deine Passphrase ein. Das geht zwischen Android und iPhone.',
  '3. There, share the received file to Sidekick, or use “Restore from a file” below, and type your passphrase. It works between Android and iPhone.':
    '3. Teile dort die empfangene Datei mit Sidekick oder nutze unten „Aus einer Datei wiederherstellen“ und gib deine Passphrase ein. Das geht zwischen Android und iPhone.',
  'A backup is one encrypted file with your chat, memories, people and their voices, facts, notes, reminders, routines, settings, photos and audio. Messages waiting to send are in it too: after a restore each one is a draft, sent only if you tap Send. It needs no account.':
    'Ein Backup ist eine verschlüsselte Datei mit deinem Chat, Erinnerungen, Personen und ihren Stimmen, Fakten, Notizen, Terminerinnerungen, Routinen, Einstellungen, Fotos und Audio. Nachrichten, die noch gesendet werden sollen, sind auch darin: Nach dem Wiederherstellen ist jede ein Entwurf und wird nur gesendet, wenn du auf Senden tippst. Es braucht kein Konto.',
  'The export is not encrypted. Voiceprints, passwords, keys and sign-ins are not in it.':
    'Der Export ist nicht verschlüsselt. Stimmabdrücke, Passwörter, Schlüssel und Anmeldungen sind nicht enthalten.',
  'Google Drive backup waits until you set a passphrase. Nothing is uploaded without one.':
    'Das Google-Drive-Backup wartet, bis du eine Passphrase festlegst. Ohne sie wird nichts hochgeladen.',
  'Delete the older backups that are not encrypted?':
    'Die älteren, nicht verschlüsselten Backups löschen?',
  'They are deleted from your Google Drive for good. The app can’t restore them; on a computer they can still be opened and read.':
    'Sie werden endgültig aus deinem Google Drive gelöscht. Die App kann sie nicht wiederherstellen; am Computer lassen sie sich noch öffnen und lesen.',
  'Deleted from Google Drive.': 'Aus Google Drive gelöscht.',
  'Not all of them could be deleted. Try again, or delete them in Drive.':
    'Nicht alle konnten gelöscht werden. Versuche es noch einmal oder lösche sie in Drive.',
  'A backup needs a passphrase: only encrypted backups go to Google Drive. Until you set one, nothing is uploaded.':
    'Ein Backup braucht eine Passphrase: Nur verschlüsselte Backups gehen zu Google Drive. Bis du eine festlegst, wird nichts hochgeladen.',
  'Write the passphrase down. If you forget it, nobody can recover it and the backups can’t be opened.':
    'Schreib die Passphrase auf. Wenn du sie vergisst, kann niemand sie wiederherstellen und die Backups lassen sich nicht öffnen.',
  'Set a passphrase': 'Passphrase festlegen',
  'Backups from before are still in your Google Drive, not encrypted. They stay there unless you delete them.':
    'Frühere Backups liegen noch unverschlüsselt in deinem Google Drive. Sie bleiben dort, wenn du sie nicht löschst.',
  'Delete the older backups': 'Ältere Backups löschen',
  'An encrypted backup of everything, to your Google Drive.':
    'Ein verschlüsseltes Backup von allem auf dein Google Drive.',
  'Save an encrypted backup to your Google Drive, under a passphrase you choose. Sidekick can only see the backup files it made.':
    'Ein verschlüsseltes Backup in deinem Google Drive speichern, mit einer Passphrase, die du wählst. Sidekick sieht nur die Sicherungsdateien, die es selbst erstellt hat.',
  'Save an encrypted backup to your Google Drive, under a passphrase you choose.':
    'Ein verschlüsseltes Backup in deinem Google Drive speichern, mit einer Passphrase, die du wählst.',
  'This was waiting to send when your backup was made. It has not been sent.':
    'Diese Nachricht sollte noch gesendet werden, als dein Backup erstellt wurde. Sie wurde nicht gesendet.',
  'A passphrase is set. It is kept in this phone’s secure keystore so backups can be made without typing it; a restore always asks for it.':
    'Eine Passphrase ist festgelegt. Sie liegt im sicheren Schlüsselspeicher dieses Handys, damit Backups ohne Eintippen möglich sind; beim Wiederherstellen wird immer danach gefragt.',
  'AI model': 'KI-Modell',
  About: 'Info',
  'About Sidekick': 'Über Sidekick',
  'About them': 'Über die Person',
  'About you': 'Über dich',
  'Add a routine': 'Routine hinzufügen',
  'Adding calendar events': 'Kalendertermine hinzufügen',
  Advanced: 'Erweitert',
  'Alarms and timers: Set alarms and timers': 'Wecker und Timer: Wecker und Timer stellen',
  'Also save photos I take to the phone’s gallery':
    'Aufgenommene Fotos auch in der Galerie des Handys speichern',
  'Always allow for this': 'Immer für dieses erlauben',
  'Always allowed': 'Immer erlaubt',
  'Read without a card each time. Remove one to be asked again.':
    'Wird ohne Karte gelesen. Entferne einen Eintrag, um wieder gefragt zu werden.',
  'Ask again before reading {source}': 'Wieder fragen, bevor {source} gelesen wird',
  'Always keep free for the phone': 'Immer für das Handy frei lassen',
  'Answer calls by voice': 'Anrufe per Sprache annehmen',
  'App lock': 'App-Sperre',
  'App lock asks again': 'App-Sperre fragt erneut',
  'Apps Sidekick can use': 'Apps, die Sidekick nutzen kann',
  'Ask Sidekick': 'Sidekick fragen',
  'Ask about it': 'Dazu fragen',
  'Ask about “{subject}”': 'Zu „{subject}“ fragen',
  'Asked of them': 'Was sie gefragt wurden',
  Assistant: 'Assistent',
  'At least {count} characters; several words are best. Write it down: without it a backup can’t be opened, and nobody can reset it.':
    'Mindestens {count} Zeichen; mehrere Wörter sind am besten. Schreib sie auf: Ohne sie lässt sich ein Backup nicht öffnen, und niemand kann sie zurücksetzen.',
  'Attach a file': 'Datei anhängen',
  'Auto-pause': 'Automatische Pause',
  'Back up': 'Sichern',
  'Back up to Google Drive now': 'Jetzt in Google Drive sichern',
  Backup: 'Backup',
  'Backup and restore': 'Backup und Wiederherstellung',
  'Better models': 'Bessere Modelle',
  Calendar: 'Kalender',
  'Calendar permission': 'Kalender-Berechtigung',
  'Calendar: Add and change events': 'Kalender: Termine hinzufügen und ändern',
  'Calendar: Read my calendar': 'Kalender: Meinen Kalender lesen',
  Camera: 'Kamera',
  'Camera & audio': 'Kamera & Audio',
  'Camera memory': 'Kamera-Gedächtnis',
  Cancel: 'Abbrechen',
  'Change passphrase': 'Passphrase ändern',
  'Choose a folder for the backup…': 'Wähle einen Ordner für das Backup…',
  'Choose a model': 'Modell wählen',
  'Choose the backup file…': 'Wähle die Backup-Datei…',
  'Choose which photos': 'Fotos auswählen',
  'Close camera': 'Kamera schließen',
  'Close the answer': 'Antwort schließen',
  'Collecting your data…': 'Deine Daten werden gesammelt…',
  Connection: 'Verbindung',
  Connections: 'Verbindungen',
  'Consent mode': 'Einwilligungsmodus',
  Contacts: 'Kontakte',
  'Contacts permission': 'Kontakte-Berechtigung',
  'Contacts: Answer about birthdays': 'Kontakte: Fragen zu Geburtstagen beantworten',
  'Contacts: Save, change and delete contacts (you confirm each one)':
    'Kontakte: Kontakte speichern, ändern und löschen (du bestätigst jeden)',
  'Contacts: Look up contacts': 'Kontakte: Kontakte nachschlagen',
  'Conversation notes': 'Gesprächsnotizen',
  'Delete everything': 'Alles löschen',
  'Delete location history': 'Standortverlauf löschen',
  'Delete one source': 'Eine Quelle löschen',
  'Delete the last hour': 'Die letzte Stunde löschen',
  'Delete the picture model': 'Bildmodell löschen',
  'Delete today': 'Heute löschen',
  'Describe camera frames': 'Kamerabilder beschreiben',
  'Do Not Disturb access': 'Zugriff auf „Nicht stören“',
  Download: 'Herunterladen',
  'Download the picture model': 'Bildmodell herunterladen',
  Downloaded: 'Heruntergeladen',
  'Downloading from Google Drive…': 'Wird aus Google Drive geladen…',
  Downloads: 'Downloads',
  'Draft text': 'Entwurfstext',
  'Draw pictures on this phone.': 'Bilder auf diesem Handy zeichnen.',
  'Driving and walking mode': 'Fahr- und Gehmodus',
  'Email (Gmail): Send emails from Sidekick': 'E-Mail (Gmail): E-Mails aus Sidekick senden',
  'Encrypting… keep Sidekick open.': 'Wird verschlüsselt… Lass Sidekick geöffnet.',
  'Exact reminder and routine times': 'Genaue Zeiten für Erinnerungen und Routinen',
  'Export everything': 'Alles exportieren',
  Feedback: 'Feedback',
  'Folders and files': 'Ordner und Dateien',
  Forecast: 'Vorhersage',
  'Forget my voice': 'Meine Stimme vergessen',
  'Forget passphrase on this phone': 'Passphrase auf diesem Handy vergessen',
  'Frames per question': 'Bilder pro Frage',
  'Frames per second': 'Bilder pro Sekunde',
  'Get quick fixes': 'Schnelle Korrekturen erhalten',
  'Google Drive backup': 'Google-Drive-Backup',
  'Google Drive backup: Back up to Google Drive': 'Google-Drive-Backup: In Google Drive sichern',
  'Google Tasks: Sync with Google Tasks': 'Google Tasks: Mit Google Tasks abgleichen',
  'Got it': 'Verstanden',
  'Hands-free': 'Freihändig',
  'Health: Read health data when asked': 'Gesundheit: Gesundheitsdaten auf Nachfrage lesen',
  'Home-screen widget': 'Startbildschirm-Widget',
  'How Sidekick talks, listens and answers.': 'Wie Sidekick spricht, zuhört und antwortet.',
  'Image detail': 'Bilddetail',
  'Inputs and outputs': 'Ein- und Ausgaben',
  'Instructions only': 'Nur Anweisungen',
  'Interpreter languages': 'Dolmetscher-Sprachen',
  Keep: 'Aufbewahren',
  'Keep camera stills for': 'Kamera-Standbilder aufbewahren für',
  'Keep conversation audio for': 'Gesprächsaudio aufbewahren für',
  'Low-power camera': 'Stromsparende Kamera',
  'Keep filming when the phone is locked': 'Weiterfilmen, wenn das Handy gesperrt ist',
  'Keep memories for': 'Erinnerungen aufbewahren für',
  'Keep periods': 'Aufbewahrungszeiten',
  'Keep video for': 'Video aufbewahren für',
  Language: 'Sprache',
  Languages: 'Sprachen',
  'Offline knowledge': 'Offline-Wissen',
  'Wikipedia, travel guides, a dictionary and places on this phone, for answers without internet.':
    'Wikipedia, Reiseführer, ein Wörterbuch und Orte auf diesem Handy, für Antworten ohne Internet.',
  'Language packs': 'Sprachpakete',
  'Language packs when travelling': 'Sprachpakete auf Reisen',
  'Languages Sidekick can speak and hear without internet.':
    'Sprachen, die Sidekick ohne Internet sprechen und verstehen kann.',
  'Languages your iPhone can speak and hear without internet.':
    'Sprachen, die dein iPhone ohne Internet sprechen und verstehen kann.',
  'When you travel': 'Wenn du reist',
  'Large downloads on mobile data': 'Große Downloads über mobile Daten',
  Licences: 'Lizenzen',
  'Live camera on. Tap to stop.': 'Live-Kamera an. Zum Stoppen tippen.',
  'Live conversation notes': 'Live-Gesprächsnotizen',
  Location: 'Standort',
  'Looking in Google Drive…': 'Suche in Google Drive…',
  'Lowest battery for reading': 'Niedrigster Akkustand zum Lesen',
  'Make pictures': 'Bilder erstellen',
  'Maps and directions: Open directions': 'Karten und Routen: Route öffnen',
  'Measure the AI chip again': 'KI-Chip neu messen',
  Memory: 'Gedächtnis',
  'Messages: Read new messages when asked': 'Nachrichten: Neue Nachrichten auf Nachfrage vorlesen',
  'Messages: Read texts and send them directly (when Sidekick is your assistant)':
    'Nachrichten: SMS lesen und direkt senden (wenn Sidekick dein Assistent ist)',
  'Messages: Reply from Sidekick (through the notification)':
    'Nachrichten: Aus Sidekick antworten (über die Benachrichtigung)',
  'Messages: Write new messages (opens the app ready to send)':
    'Nachrichten: Neue Nachrichten schreiben (öffnet die App sendebereit)',
  Microphone: 'Mikrofon',
  Model: 'Modell',
  'Modify system settings': 'Systemeinstellungen ändern',
  'Move to a new phone': 'Auf ein neues Handy umziehen',
  'Music and media: Control playback': 'Musik und Medien: Wiedergabe steuern',
  "Music and media: Say what's playing": 'Musik und Medien: Sagen, was läuft',
  'Mute this answer': 'Diese Antwort stummschalten',
  Name: 'Name',
  'News feeds': 'Nachrichten-Feeds',
  'Next version': 'Nächste Version',
  'No encrypted backups in Google Drive yet. Backups made before a passphrase was set can’t be restored in the app.':
    'Noch keine verschlüsselten Backups in Google Drive. Backups aus der Zeit vor der Passphrase lassen sich in der App nicht wiederherstellen.',
  'Not in it: the AI models (they download again), video, sign-ins, the location history and the places you named (a memory still says where it was made), and the folders you picked for Phone search (pick them again after a restore).':
    'Nicht enthalten: die KI-Modelle (sie werden neu geladen), Video, Anmeldungen, der Standortverlauf und die von dir benannten Orte (eine Erinnerung nennt weiterhin, wo sie entstand) sowie die für die Handysuche gewählten Ordner (wähle sie nach dem Wiederherstellen neu).',
  'Not now': 'Nicht jetzt',
  'Not on iPhone yet.': 'Noch nicht auf dem iPhone.',
  Note: 'Notiz',
  Notes: 'Notizen',
  'Notes and recaps': 'Notizen und Rückblicke',
  'Notification access': 'Benachrichtigungszugriff',
  Notifications: 'Benachrichtigungen',
  'Notifications: Read notifications when asked':
    'Benachrichtigungen: Benachrichtigungen auf Nachfrage vorlesen',
  'Off the record': 'Vertraulich',
  'On this phone': 'Auf diesem Handy',
  'Online lookup': 'Online-Suche',
  'Open chat': 'Chat öffnen',
  'Opening and checking the backup…': 'Backup wird geöffnet und geprüft…',
  'Other apps: Rides': 'Andere Apps: Fahrten',
  'Other apps: Search and Waze': 'Andere Apps: Suche und Waze',
  Passphrase: 'Passphrase',
  'Passphrase again': 'Passphrase wiederholen',
  'Passphrase of this backup': 'Passphrase dieses Backups',
  'Passphrase set. Write it down somewhere safe.':
    'Passphrase festgelegt. Schreib sie an einem sicheren Ort auf.',
  'Pause reading': 'Lesen pausieren',
  People: 'Personen',
  'Permission to change contacts': 'Berechtigung zum Ändern von Kontakten',
  Person: 'Person',
  'Phone assistant': 'Handy-Assistent',
  'Phone calls: Call straight away (no dialler step)': 'Anrufe: Sofort anrufen (ohne Wähltastatur)',
  'Phone calls: Who called and missed calls (when Sidekick is your assistant)':
    'Anrufe: Wer angerufen hat und verpasste Anrufe (wenn Sidekick dein Assistent ist)',
  'Phone camera': 'Handykamera',
  'Phone controls: Do Not Disturb': 'Handysteuerung: Nicht stören',
  'Phone controls: Open Wi-Fi, Bluetooth, data and airplane switches':
    'Handysteuerung: Schalter für WLAN, Bluetooth, Daten und Flugmodus öffnen',
  'Phone controls: Open apps by name': 'Handysteuerung: Apps nach Namen öffnen',
  'Phone controls: Play songs, albums and podcasts by name':
    'Handysteuerung: Titel, Alben und Podcasts nach Namen abspielen',
  'Phone controls: Screen brightness, rotation and timeout':
    'Handysteuerung: Bildschirmhelligkeit, Drehung und Zeitlimit',
  'Phone controls: Torch': 'Handysteuerung: Taschenlampe',
  'Phone controls: Volume and ringer': 'Handysteuerung: Lautstärke und Klingelton',
  'Phone features': 'Handyfunktionen',
  'Phone info: Battery, storage and phone status': 'Handy-Infos: Akku, Speicher und Handystatus',
  'Phone info: Find my phone (rings for 30 s)': 'Handy-Infos: Mein Handy finden (klingelt 30 s)',
  'Phone info: Read and copy the clipboard': 'Handy-Infos: Zwischenablage lesen und kopieren',
  'Phone info: Screen time per app': 'Handy-Infos: Bildschirmzeit pro App',
  'Phone info: Steps (from the phone’s step counter)':
    'Handy-Infos: Schritte (vom Schrittzähler des Handys)',
  'Phone search': 'Handysuche',
  Photo: 'Foto',
  'Photo folders': 'Fotoordner',
  Photos: 'Fotos',
  'Photos you ask about.': 'Fotos, zu denen du fragst.',
  'Photos, folders and files Sidekick may search.':
    'Fotos, Ordner und Dateien, die Sidekick durchsuchen darf.',
  'Pick a part': 'Ausschnitt wählen',
  'Picked files': 'Gewählte Dateien',
  'Picked folders': 'Gewählte Ordner',
  'Places where listening pauses': 'Orte, an denen das Zuhören pausiert',
  'Previous version': 'Vorherige Version',
  Privacy: 'Datenschutz',
  'Privacy policy': 'Datenschutzerklärung',
  'Quick Settings tile': 'Schnelleinstellungs-Kachel',
  'Quick ways to ask': 'Schnelle Wege zu fragen',
  'Quiet hours': 'Ruhezeiten',
  'Quiet hours end': 'Ende der Ruhezeiten',
  'Quiet hours start': 'Beginn der Ruhezeiten',
  'Read aloud': 'Vorlesen',
  'Read back before sending': 'Vor dem Senden vorlesen',
  'Read new messages aloud': 'Neue Nachrichten vorlesen',
  'Read photos on battery': 'Fotos im Akkubetrieb lesen',
  Reading: 'Lesen',
  'Recent conversations': 'Letzte Gespräche',
  Recommended: 'Empfohlen',
  'Remember conversations': 'Gespräche merken',
  'Remember photos': 'Fotos merken',
  'Remember where I was': 'Merken, wo ich war',
  Reminders: 'Erinnerungen',
  'Reminders permission': 'Erinnerungen-Berechtigung',
  'Remove screenshot': 'Screenshot entfernen',
  'Remove the photo index': 'Fotoindex entfernen',
  'Replace in the app': 'In der App ersetzen',
  'Replace what is on this phone?': 'Ersetzen, was auf diesem Handy ist?',
  Reset: 'Zurücksetzen',
  Restore: 'Wiederherstellen',
  'Restore from Google Drive': 'Aus Google Drive wiederherstellen',
  'Restore from a file': 'Aus einer Datei wiederherstellen',
  'Restore this backup': 'Dieses Backup wiederherstellen',
  'Restored {rows} items and {files} files. Restarting Sidekick…':
    '{rows} Einträge und {files} Dateien wiederhergestellt. Sidekick startet neu…',
  'Restored {rows} items and 1 file. Restarting Sidekick…':
    '{rows} Einträge und 1 Datei wiederhergestellt. Sidekick startet neu…',
  'Restored. Close Sidekick and open it again to see your data.':
    'Wiederhergestellt. Schließe Sidekick und öffne es erneut, um deine Daten zu sehen.',
  'Restoring replaces the chat, memories, people, notes, reminders and settings Sidekick holds on this phone with the backup. This can’t be undone.':
    'Das Wiederherstellen ersetzt Chat, Erinnerungen, Personen, Notizen, Terminerinnerungen und Einstellungen, die Sidekick auf diesem Handy hat, durch das Backup. Das lässt sich nicht rückgängig machen.',
  'Restoring replaces what Sidekick holds on this phone with the backup, then restarts Sidekick. Backups from an older version of the app can be restored.':
    'Das Wiederherstellen ersetzt, was Sidekick auf diesem Handy hat, durch das Backup und startet Sidekick dann neu. Backups aus einer älteren App-Version lassen sich wiederherstellen.',
  'Restoring…': 'Wird wiederhergestellt…',
  Retry: 'Wiederholen',
  Routines: 'Routinen',
  Save: 'Speichern',
  'Save a backup file': 'Backup-Datei speichern',
  'Save sheet': 'Tabelle speichern',
  Saved: 'Gespeichert',
  'Screenshot. Drag a box over the part to ask about.':
    'Screenshot. Ziehe einen Rahmen um den Teil, zu dem du fragen willst.',
  'Scroll to the latest message': 'Zur neuesten Nachricht scrollen',
  'Search folders I choose': 'Von mir gewählte Ordner durchsuchen',
  'Search my photos': 'Meine Fotos durchsuchen',
  Send: 'Senden',
  'Send a backup to another phone': 'Backup an ein anderes Handy senden',
  Sending: 'Senden',
  'Set a passphrase first.': 'Lege zuerst eine Passphrase fest.',
  'Set passphrase': 'Passphrase festlegen',
  Settings: 'Einstellungen',
  Share: 'Teilen',
  'Show conversation': 'Gespräch anzeigen',
  Sidekick: 'Sidekick',
  'Smart home': 'Smart Home',
  'Smart home connection': 'Smart-Home-Verbindung',
  Mail: 'Mail',
  'Mail connection': 'E-Mail-Verbindung',
  Sound: 'Ton',
  'Speak answers': 'Antworten sprechen',
  'Speech speed': 'Sprechtempo',
  Speed: 'Tempo',
  'Speed test': 'Geschwindigkeitstest',
  Stop: 'Stopp',
  'Stop asking about this': 'Nicht mehr dazu fragen',
  'Stop dictating': 'Diktat beenden',
  'Stop listening by itself when I pause': 'Zuhören von selbst beenden, wenn ich pausiere',
  'Spoken answers off. Tap to turn on.': 'Gesprochene Antworten aus. Tippen zum Einschalten.',
  'Spoken answers on. Tap to mute.': 'Gesprochene Antworten an. Tippen zum Stummschalten.',
  'Stop speaking and mute answers': 'Sprechen stoppen und Antworten stummschalten',
  'Show the whole answer': 'Ganze Antwort zeigen',
  'Stop reading aloud': 'Vorlesen beenden',
  Storage: 'Speicher',
  'Suggest follow-ups': 'Folgefragen vorschlagen',
  'Suggest private facts': 'Private Fakten vorschlagen',
  'Take photo': 'Foto aufnehmen',
  'Technical options most people never need.': 'Technische Optionen, die die meisten nie brauchen.',
  Terms: 'Nutzungsbedingungen',
  'That passphrase doesn’t open this backup. Check it and try again.':
    'Diese Passphrase öffnet das Backup nicht. Prüfe sie und versuche es erneut.',
  'The backup file is damaged or incomplete. Nothing was changed.':
    'Die Backup-Datei ist beschädigt oder unvollständig. Nichts wurde geändert.',
  'The passphrase was removed from this phone. Earlier backups still need it.':
    'Die Passphrase wurde von diesem Handy entfernt. Frühere Backups brauchen sie weiterhin.',
  'The phone couldn’t read or write the file. Nothing was changed.':
    'Das Handy konnte die Datei nicht lesen oder schreiben. Nichts wurde geändert.',
  'The phone’s apps Sidekick can use for you.':
    'Die Apps des Handys, die Sidekick für dich nutzen kann.',
  'The two don’t match yet.': 'Die beiden stimmen noch nicht überein.',
  'There is not enough free storage on the phone for this.':
    'Dafür ist nicht genug Speicher auf dem Handy frei.',
  'Things Sidekick does by itself.': 'Was Sidekick von selbst tut.',
  'This backup was made by a newer Sidekick. Update the app, then restore.':
    'Dieses Backup stammt von einer neueren Sidekick-Version. Aktualisiere die App und stelle dann wieder her.',
  'This file is not a Sidekick backup.': 'Diese Datei ist kein Sidekick-Backup.',
  'This version of the app can’t do backups yet. Update Sidekick from the store.':
    'Diese App-Version kann noch keine Backups. Aktualisiere Sidekick im Store.',
  Timeline: 'Zeitleiste',
  'Try again': 'Erneut versuchen',
  'Understand other languages around me': 'Andere Sprachen um mich herum verstehen',
  'Usage access': 'Zugriff auf Nutzungsdaten',
  'Use this part': 'Diesen Teil verwenden',
  'Version, what’s new, privacy policy and feedback.':
    'Version, Neuigkeiten, Datenschutzerklärung und Feedback.',
  'Vibrate on send and listen': 'Vibrieren beim Senden und Zuhören',
  Voice: 'Stimme',
  'Voice for answers': 'Stimme für Antworten',
  'Voice typing keyboard': 'Tastatur für Spracheingabe',
  'Wake word': 'Aktivierungswort',
  'What Sidekick did': 'Was Sidekick getan hat',
  'What Sidekick remembers about you.': 'Was Sidekick über dich weiß.',
  'What is kept, what goes online, and deleting.':
    'Was aufbewahrt wird, was online geht, und Löschen.',
  'What the camera and microphone remember.': 'Was Kamera und Mikrofon sich merken.',
  'What this phone can and can’t do.': 'Was dieses Handy kann und nicht kann.',
  'What uses space and how long things are kept.':
    'Was Platz braucht und wie lange Dinge aufbewahrt werden.',
  'What was said': 'Was gesagt wurde',
  "What's new": 'Neuigkeiten',
  'Where notes go': 'Wohin Notizen gehen',
  'Where reminders go': 'Wohin Erinnerungen gehen',
  'You choose the folder. Keep the file somewhere other than this phone.':
    'Du wählst den Ordner. Bewahre die Datei nicht nur auf diesem Handy auf.',
  'Your automations: Run my automations by name':
    'Deine Automationen: Meine Automationen nach Namen starten',
  'Your data': 'Deine Daten',
  'Your data sources': 'Deine Datenquellen',
  'Your own search server': 'Eigener Suchserver',
  'Ask before using other apps': 'Vor der Nutzung anderer Apps fragen',
  'Keep small pictures for': 'Kleine Bilder behalten für',
  'Location permission': 'Standortberechtigung',
  'Notifications permission': 'Benachrichtigungsberechtigung',
  'Permission to start calls': 'Berechtigung für Anrufe',
  'Photos permission': 'Fotoberechtigung',
  'Apps Sidekick may read': 'Apps, die Sidekick lesen darf',
  'Stop filming': 'Aufnahme beenden',
  'Delete a stretch of time': 'Einen Zeitraum löschen',
  '{n} s': '{n} s',
  '{n} min': '{n} Min.',
  'About {time}': 'Etwa {time}',
  'Finding it on your phone': 'Wird auf dem Telefon gesucht',
  Writing: 'Wird geschrieben',
  'Looking it up': 'Wird nachgeschlagen',
  'Working it out': 'Wird berechnet',
  'Setting it up': 'Wird eingerichtet',
  'Working on it': 'In Arbeit',
  'Waiting for its turn': 'Wartet, bis es dran ist',
  'Needs you': 'Braucht dich',
  'Done in {time}': 'Fertig in {time}',
  'Stopped when the app closed': 'Beim Schließen der App gestoppt',
  'Could not finish': 'Konnte nicht abgeschlossen werden',
  Stopped: 'Gestoppt',
  'A step did not work': 'Ein Schritt hat nicht funktioniert',
  'Switching to your chat…': 'Wechsle zu deinem Chat …',
  'Finishing a task step, then answering…': 'Ein Aufgabenschritt wird beendet, dann antworte ich …',
  'Run again': 'Noch einmal ausführen',
  Done: 'Erledigt',
  Failed: 'Fehlgeschlagen',
  Running: 'Läuft',
  Tasks: 'Aufgaben',
  'Nothing running. Ask for something with several steps and it runs here.':
    'Nichts läuft. Bitte um etwas mit mehreren Schritten, dann läuft es hier.',
  'Notify me about tasks': 'Mich über Aufgaben benachrichtigen',
  'Tasks, {n} open': 'Aufgaben, {n} offen',
  'Draft ready': 'Entwurf bereit',
  'Could be downloaded': 'Könnte heruntergeladen werden',
  'Voice chat': 'Sprachchat',
  'Stop voice chat': 'Sprachchat beenden',
  'Voice chat: listening': 'Sprachchat: ich höre zu',
  Mute: 'Stumm',
  Unmute: 'Laut',
  'Voice chat: muted': 'Sprachchat: stumm',
  'Voice chat: speaking': 'Sprachchat: ich spreche',
  'Voice chat: thinking': 'Sprachchat: ich denke nach',
  'Talk back and forth: I listen, answer out loud and listen again':
    'Hin und her sprechen: Ich höre zu, antworte laut und höre wieder zu',
  'Opens the camera full screen to take one photo': 'Öffnet die Kamera im Vollbild für ein Foto',
  Context: 'Kontext',
  'Context: hearing on, seeing off': 'Kontext: Hören an, Sehen aus',
  'Context: hearing off, seeing on': 'Kontext: Hören aus, Sehen an',
  'Context: hearing on, seeing on': 'Kontext: Hören an, Sehen an',
  'Context: hearing off, seeing off': 'Kontext: Hören aus, Sehen aus',
  'Context: seeing on': 'Kontext: Sehen an',
  'Context: seeing off': 'Kontext: Sehen aus',
  'Context is how Sidekick understands what is going on around you.':
    'Kontext ist, wie Sidekick versteht, was um dich herum passiert.',
  Hearing: 'Hören',
  'Listens for your wake word and remembers what is said around you.':
    'Hört auf dein Aktivierungswort und merkt sich, was um dich herum gesagt wird.',
  Seeing: 'Sehen',
  'Looks through the camera and remembers what it sees.':
    'Schaut durch die Kamera und merkt sich, was sie sieht.',
  'All of it stays on this phone. Nothing is uploaded.':
    'Alles bleibt auf diesem Handy. Nichts wird hochgeladen.',
  'Seeing is on: I keep looking through the camera and remember what I see, until you switch it off in Context. The camera at the bottom takes just one photo.':
    'Sehen ist an: Ich schaue weiter durch die Kamera und merke mir, was ich sehe, bis du es unter Kontext ausschaltest. Die Kamera unten macht nur ein Foto.',
  More: 'Mehr',
  'Live captions': 'Live-Untertitel',
  'What Sidekick remembers: you, people, notes, timeline.':
    'Woran sich Sidekick erinnert: du, Personen, Notizen, Verlauf.',
  'Subtitles of speech or phone sound on screen, right now. Not saved like Context.':
    'Untertitel für Sprache oder Handy-Ton auf dem Bildschirm, jetzt gerade. Wird nicht wie Kontext gespeichert.',
  'Nothing in this chat is saved while it is on':
    'Solange es an ist, wird nichts in diesem Chat gespeichert',
  'A recording is still being saved': 'Eine Aufnahme wird noch gespeichert',
  'Ask off the record': 'Ohne Aufzeichnung fragen',
  Close: 'Schließen',
  'Go offline': 'Offline gehen',
  'Handing this to a task, about {time}.': 'Ich gebe das an eine Aufgabe ab, etwa {time}.',
  Leave: 'Verlassen',
  'Leave off the record?': 'Ohne Aufzeichnung beenden?',
  'Leave voice chat?': 'Sprachchat beenden?',
  'Off the record · {time}': 'Ohne Aufzeichnung · {time}',
  'Off the record. Nothing here is saved.': 'Ohne Aufzeichnung. Hier wird nichts gespeichert.',
  'Off the record: not saved, and gone when you leave':
    'Ohne Aufzeichnung: nichts wird gespeichert, alles ist weg, wenn du gehst',
  'Online tasks are still running. Go offline and stop them?':
    'Online-Aufgaben laufen noch. Offline gehen und sie stoppen?',
  'Opens the photos full screen': 'Öffnet die Fotos im Vollbild',
  'Opens the task': 'Öffnet die Aufgabe',
  'Photo {n} of {total}': 'Foto {n} von {total}',
  'Something is still running here. Leaving ends this chat and nothing from it is kept.':
    'Hier läuft noch etwas. Beim Verlassen endet dieser Chat und nichts daraus wird behalten.',
  Task: 'Aufgabe',
  'Task: {name}': 'Aufgabe: {name}',
  'The answer being given will stop.': 'Die laufende Antwort wird gestoppt.',
  'Turn off': 'Ausschalten',
  'Turning Context off now can cut it short. Turn it off anyway?':
    'Wenn du Kontext jetzt ausschaltest, kann das die Aufnahme abschneiden. Trotzdem ausschalten?',
  '{n} photos': '{n} Fotos',
  'Delete this moment': 'Diesen Moment löschen',
  'Not this one': 'Nicht dieses',
  Brightness: 'Helligkeit',
  'Choose from the gallery': 'Aus der Galerie wählen',
  'Flash off': 'Blitz aus',
  'Flash on': 'Blitz an',
  'Flash when it is dark': 'Blitz bei Dunkelheit',
  'Grid lines': 'Rasterlinien',
  Light: 'Licht',
  'Photo mode': 'Fotomodus',
  'Recording {time}': 'Aufnahme {time}',
  Retake: 'Neu aufnehmen',
  'Self-timer off': 'Selbstauslöser aus',
  'Self-timer {n} seconds': 'Selbstauslöser {n} Sekunden',
  'Start filming': 'Videoaufnahme starten',
  'Telephoto camera': 'Teleobjektiv',
  'The photo waits for you to use it or retake it. Hold to save it to memory with a voice note instead.':
    'Das Foto wartet darauf, verwendet oder neu aufgenommen zu werden. Gedrückt halten, um es mit einer Sprachnotiz im Gedächtnis zu speichern.',
  'The photo you took': 'Das aufgenommene Foto',
  'Use photo': 'Foto verwenden',
  'Use the back camera': 'Rückkamera verwenden',
  'Use the front camera': 'Frontkamera verwenden',
  Video: 'Video',
  'Video mode': 'Videomodus',
  'Wide camera': 'Weitwinkelkamera',
  'Zoom {zoom}': 'Zoom {zoom}',
  'Drag a box over the part you want to ask about.':
    'Ziehe ein Rechteck über den Teil, zu dem du fragen möchtest.',
  'Let Sidekick read the text on your screen?':
    'Soll Sidekick den Text auf deinem Bildschirm lesen?',
  'Sidekick uses Android’s Accessibility service to read the text shown on your screen, including text from other apps, such as messages, web pages and emails, when you ask it a question like “what’s on my screen?” or “summarise this”. It does this only when you ask. It does not tap, type or change anything in other apps, and it does not take screenshots with this service.':
    'Sidekick nutzt den Bedienungshilfen-Dienst von Android, um den Text auf deinem Bildschirm zu lesen, auch aus anderen Apps, etwa Nachrichten, Webseiten und E-Mails, wenn du eine Frage stellst wie „Was ist auf meinem Bildschirm?“ oder „Fasse das zusammen“. Das geschieht nur, wenn du fragst. Sidekick tippt, schreibt oder ändert dabei nichts in anderen Apps und macht mit diesem Dienst keine Screenshots.',
  'The text is read and answered on your phone by Sidekick’s on-device model. It is not sent to us or to anyone else, and Sidekick has no servers. It is kept only until you close the answer (up to 2 hours for “recent screens”; you can clear it any time). Some apps hide their text from every app that is not a screen reader; Sidekick will not see that. You can exclude apps in Settings, and switch this off any time in Android’s Accessibility settings.':
    'Der Text wird auf deinem Handy vom Modell von Sidekick gelesen und beantwortet. Er wird weder an uns noch an andere gesendet, und Sidekick hat keine Server. Er wird nur behalten, bis du die Antwort schließt (bis zu 2 Stunden für „letzte Bildschirme“; du kannst ihn jederzeit löschen). Manche Apps verbergen ihren Text vor allen Apps außer Screenreadern; das sieht Sidekick nicht. Du kannst Apps in den Einstellungen ausschließen und den Dienst jederzeit in den Bedienungshilfen von Android ausschalten.',
  'This is not an accessibility tool. Android will warn that the service can “see what’s on your screen”. That is correct: it can see it, and this is the only way Sidekick uses that access.':
    'Das ist kein Bedienungshilfe-Werkzeug. Android warnt, dass der Dienst sehen kann, „was auf deinem Bildschirm ist“. Das stimmt: Er kann es sehen, und Sidekick nutzt diesen Zugriff nur so, wie hier beschrieben.',
  'Agree and continue': 'Zustimmen und weiter',
  'Let Sidekick remember what you see on screen?':
    'Soll Sidekick sich merken, was du auf dem Bildschirm siehst?',
  'Sidekick can also remember the text you see in apps, so you can search it later (“what did Sam say about the book?”). While this is on, it reads the text of each screen you look at, not only when you ask. It keeps it on this phone, encrypted, for 7 days (you choose), skips password fields and the apps you exclude, and deletes it when you tell it to.':
    'Sidekick kann sich auch den Text merken, den du in Apps siehst, damit du später danach suchen kannst („Was hat Sam über das Buch gesagt?“). Solange das an ist, liest es den Text jedes Bildschirms, den du ansiehst, nicht nur, wenn du fragst. Er bleibt verschlüsselt auf diesem Handy, 7 Tage lang (du kannst das ändern), Passwortfelder und ausgeschlossene Apps werden übersprungen, und du kannst alles jederzeit löschen.',
  'It is not included in backups or in Export everything unless you turn that on. Nothing is sent anywhere. This is off until you agree below.':
    'Er ist nicht in Backups und nicht in „Alles exportieren“ enthalten, solange du das nicht einschaltest. Nichts wird irgendwohin gesendet. Das bleibt aus, bis du unten zustimmst.',
  'Turn it on in Android': 'In Android einschalten',
  'Android opens its Accessibility settings. Find Sidekick (under Downloaded apps or Installed apps), turn it on and confirm. Android will warn you; that is the warning explained on the last screen.':
    'Android öffnet seine Bedienungshilfen. Suche Sidekick (unter „Heruntergeladene Apps“ oder „Installierte Apps“), schalte es ein und bestätige. Android warnt dich; das ist die Warnung, die auf dem letzten Bildschirm erklärt wurde.',
  'Open Android settings': 'Android-Einstellungen öffnen',
  'Reading {n} of {m}': 'Lese {n} von {m}',
  'Back a bit': 'Ein Stück zurück',
  'Resume reading aloud': 'Vorlesen fortsetzen',
  'Pause reading aloud': 'Vorlesen pausieren',
  'Skip ahead': 'Weiter springen',
  'Remember this': 'Merken',
  Erase: 'Entfernen',
  'There is no photo to erase from. Ask Sidekick about a photo, then tap “Brush over it”.':
    'Es ist kein Foto zum Bearbeiten geöffnet. Frag Sidekick zu einem Foto und tippe dann auf „Darüber malen“.',
  '1 day': '1 Tag',
  '1 download takes about {size} on this phone. {free} is free.':
    '1 Download belegt etwa {size} auf diesem Handy. {free} sind frei.',
  '1 memory': '1 Erinnerung',
  '1 screen kept.': '1 Bildschirm gespeichert.',
  'A note needs some words.': 'Eine Notiz braucht ein paar Worte.',
  'A one-time download of {size}; you can leave the app while it runs.':
    'Einmaliger Download von {size}; du kannst die App währenddessen verlassen.',
  'About 1 minute left': 'Noch etwa 1 Minute',
  'About {h} h {m} min left': 'Noch etwa {h} Std. {m} Min.',
  'About {n} minutes left': 'Noch etwa {n} Minuten',
  'Action items are offered as follow-ups in Memory › To-dos; nothing is used until you approve it.':
    'Aufgaben werden als Folgeaktionen unter Gedächtnis › Aufgaben vorgeschlagen; nichts wird verwendet, bevor du es freigibst.',
  Add: 'Hinzufügen',
  'Add Documents': 'Dokumente hinzufügen',
  'Add Quick Settings tile': 'Kachel für Schnelleinstellungen hinzufügen',
  'Add a time for this reminder first.': 'Gib zuerst eine Uhrzeit für diese Erinnerung an.',
  'Add an app (package name)': 'App hinzufügen (Paketname)',
  'Add another folder': 'Weiteren Ordner hinzufügen',
  'Add another photo folder': 'Weiteren Fotoordner hinzufügen',
  'Add camera photos': 'Kamerafotos hinzufügen',
  'Add feed': 'Feed hinzufügen',
  'Add files': 'Dateien hinzufügen',
  'Add files from Downloads': 'Dateien aus Downloads hinzufügen',
  'Add home-screen widget': 'Widget für den Startbildschirm hinzufügen',
  'Add one in Settings › Accessibility › Spoken Content › Voices.':
    'Füge eine unter Einstellungen › Bedienungshilfen › Gesprochene Inhalte › Stimmen hinzu.',
  'Add screenshots': 'Screenshots hinzufügen',
  'Address of your Home Assistant box': 'Adresse deiner Home-Assistant-Box',
  'Adds this routine': 'Fügt diese Routine hinzu',
  'Agree and download ({size} GB)': 'Zustimmen und herunterladen ({size} GB)',
  'Agreed to notes: what they say is remembered.':
    'Mit Notizen einverstanden: Was die Person sagt, wird gemerkt.',
  Allow: 'Erlauben',
  'Allow exact reminder times': 'Genaue Erinnerungszeiten erlauben',
  'Allow location': 'Standort erlauben',
  'Allow only some photos': 'Nur einige Fotos erlauben',
  'Allow the rest': 'Den Rest erlauben',
  'Allow ticked': 'Angekreuzte erlauben',
  'Allow {name}': '{name} erlauben',
  'Allow “Sidekick memory” in the phone’s settings':
    '„Sidekick-Gedächtnis“ in den Handy-Einstellungen erlauben',
  Allowed: 'Erlaubt',
  'An assistant that sees and hears what you do, remembers it, and answers questions about it.':
    'Ein Assistent, der sieht und hört, was du tust, es sich merkt und Fragen dazu beantwortet.',
  'An assistant you ask by voice or text. Show it a photo or tell it something, and it remembers and answers questions about it.':
    'Ein Assistent, den du per Sprache oder Text fragst. Zeig ihm ein Foto oder erzähl ihm etwas, und er merkt es sich und beantwortet Fragen dazu.',
  'Anything to remember about {name}': 'Etwas, das man sich über {name} merken sollte',
  'Apple Home is blocked for Sidekick: allow it under Settings → Privacy & Security → HomeKit.':
    'Apple Home ist für Sidekick blockiert: Erlaube es unter Einstellungen → Datenschutz & Sicherheit → HomeKit.',
  'Apple Home: the first time you ask, iPhone asks whether Sidekick may use your home. Commands go from this iPhone to your accessories through Apple Home and nowhere else.':
    'Apple Home: Beim ersten Mal fragt das iPhone, ob Sidekick dein Zuhause nutzen darf. Befehle gehen von diesem iPhone über Apple Home an deine Geräte und nirgendwohin sonst.',
  Approve: 'Freigeben',
  'Apps that are never read': 'Apps, die nie gelesen werden',
  'Ask Sidekick to draw something and it makes the picture on this phone.':
    'Bitte Sidekick, etwas zu zeichnen, und es erstellt das Bild auf diesem Handy.',
  'Ask about this': 'Dazu fragen',
  'Ask about, summarise or translate what is on your screen, from the tile, widget or voice':
    'Zum Bildschirminhalt fragen, ihn zusammenfassen oder übersetzen – per Kachel, Widget oder Sprache',
  'Ask “what’s on my screen?”, “summarise this” or “translate this”, pull out dates, addresses and tracking numbers, have a reply drafted, or hear a page read aloud, from the Read my screen tile, the widget or by voice, without making Sidekick your phone’s assistant. It only reads: it never taps, types or changes anything in other apps, takes no screenshots, and nothing leaves your phone.':
    'Frag „Was ist auf meinem Bildschirm?“, „Fass das zusammen“ oder „Übersetze das“, lass Daten, Adressen und Sendungsnummern herausziehen, eine Antwort entwerfen oder dir eine Seite vorlesen – über die Kachel „Bildschirm lesen“, das Widget oder per Sprache, ohne Sidekick zum Assistenten deines Handys zu machen. Es liest nur: Es tippt, schreibt oder ändert nie etwas in anderen Apps, macht keine Screenshots, und nichts verlässt dein Handy.',
  'Audio no longer kept': 'Audio nicht mehr gespeichert',
  Available: 'Verfügbar',
  'Back 5 seconds': '5 Sekunden zurück',
  'Back to moment': 'Zurück zum Moment',
  'Back up now': 'Jetzt sichern',
  'Backed up to Google Drive.': 'In Google Drive gesichert.',
  'Backing up…': 'Wird gesichert …',
  'Backup failed; see the chat.': 'Backup fehlgeschlagen; siehe Chat.',
  'Being tracked': 'Wird verfolgt',
  'Brush over what to remove, a little wider than it, then tap Erase.':
    'Male über das, was entfernt werden soll, etwas breiter als es selbst, und tippe dann auf Entfernen.',
  'By downloading you agree to the terms below.':
    'Mit dem Download stimmst du den untenstehenden Bedingungen zu.',
  'Calendar permission was not given.': 'Die Kalenderberechtigung wurde nicht erteilt.',
  'Captions could not start.': 'Die Untertitel konnten nicht gestartet werden.',
  'Checking…': 'Wird geprüft …',
  'Choose a folder for the export…': 'Wähle einen Ordner für den Export …',
  'Choose a screenshot': 'Screenshot auswählen',
  'Choose in the screen that opened, then come back.':
    'Wähle im geöffneten Bildschirm und komm dann zurück.',
  'Close captions': 'Untertitel schließen',
  'Close this tip': 'Diesen Tipp schließen',
  'Connected. Smart home is on.': 'Verbunden. Smart Home ist an.',
  'Contacts permission was not given.': 'Die Kontakteberechtigung wurde nicht erteilt.',
  'Contrast: high': 'Kontrast: hoch',
  'Contrast: normal': 'Kontrast: normal',
  'Couldn’t keep that.': 'Das konnte nicht gespeichert werden.',
  'Couldn’t open settings.': 'Die Einstellungen konnten nicht geöffnet werden.',
  'Couldn’t open the calendar.': 'Der Kalender konnte nicht geöffnet werden.',
  'Couldn’t open the photo.': 'Das Foto konnte nicht geöffnet werden.',
  'Couldn’t open the picker.': 'Die Auswahl konnte nicht geöffnet werden.',
  'Couldn’t read that time': 'Diese Zeit konnte nicht gelesen werden',
  Delete: 'Löschen',
  'Delete all': 'Alle löschen',
  'Delete all screen memories': 'Alle Bildschirmerinnerungen löschen',
  'Delete all screen memories?': 'Alle Bildschirmerinnerungen löschen?',
  'Delete memory': 'Erinnerung löschen',
  'Delete this note': 'Diese Notiz löschen',
  'Delete this place?': 'Diesen Ort löschen?',
  'Delete this row': 'Diese Zeile löschen',
  'Delete {name}': '{name} löschen',
  'Delete {name} and everything they said': '{name} und alles, was die Person gesagt hat, löschen',
  'Delete {name}?': '{name} löschen?',
  Dismiss: 'Verwerfen',
  'Done speaking': 'Fertig gesprochen',
  'Done: if it isn’t right, undo or brush a bit wider.':
    'Fertig: Wenn es nicht passt, mach es rückgängig oder male etwas breiter.',
  'Download now': 'Jetzt herunterladen',
  'Download progress': 'Download-Fortschritt',
  'Download {size} now on mobile data, or wait for Wi-Fi?':
    '{size} jetzt über mobile Daten laden oder auf WLAN warten?',
  'Downloading the picture model': 'Bildmodell wird heruntergeladen',
  'Downloading {name}': '{name} wird heruntergeladen',
  'Due {when}': 'Fällig {when}',
  'Each chip is timed on your next question.':
    'Jeder Chip wird bei deiner nächsten Frage gemessen.',
  Edit: 'Bearbeiten',
  Email: 'E-Mail',
  'English ⇄ {name}': 'Englisch ⇄ {name}',
  'Erase more': 'Mehr löschen',
  'Every weekday at 8am brief me': 'Jeden Werktag um 8 Uhr gib mir eine Übersicht',
  'Everything Sidekick did for you, newest first. Nothing is kept here while you are off the record.':
    'Alles, was Sidekick für dich getan hat, das Neueste zuerst. Solange du „vertraulich“ bist, wird hier nichts gespeichert.',
  'Everything works with no internet, even in airplane mode. Only web search goes online, and only if you turn it on.':
    'Alles funktioniert ohne Internet, sogar im Flugmodus. Nur die Websuche geht online, und nur, wenn du sie einschaltest.',
  'Export everything first': 'Zuerst alles exportieren',
  '1 file could not be read and is not in it.':
    '1 Datei konnte nicht gelesen werden und fehlt darin.',
  '{n} files could not be read and are not in it.':
    '{n} Dateien konnten nicht gelesen werden und fehlen darin.',
  'Export stopped. Nothing was saved.': 'Export angehalten. Es wurde nichts gespeichert.',
  'There is not enough free storage for the export, so nothing was saved. Free some space or pick another folder, then try again.':
    'Für den Export ist nicht genug Speicher frei, deshalb wurde nichts gespeichert. Gib Speicher frei oder wähle einen anderen Ordner und versuche es noch einmal.',
  'The export could not be written, so nothing was saved. Try again, or pick another folder.':
    'Der Export konnte nicht geschrieben werden, deshalb wurde nichts gespeichert. Versuche es noch einmal oder wähle einen anderen Ordner.',
  'Stopping the export…': 'Export wird angehalten…',
  'Exporting: {done} of {total} files.': 'Export: {done} von {total} Dateien.',
  'Keep Sidekick open until it is done: in the background the phone may pause or end the export.':
    'Lass Sidekick geöffnet, bis er fertig ist: Im Hintergrund kann das Telefon den Export anhalten oder beenden.',
  'Stop the export': 'Export anhalten',
  'The last export was cut off because Sidekick was closed. Export again. If its folder has a file that ends in “.part”, delete that file.':
    'Der letzte Export wurde abgebrochen, weil Sidekick geschlossen wurde. Exportiere noch einmal. Liegt im Ordner eine Datei, die auf „.part“ endet, lösche sie.',
  'Stopped. Nothing was changed.': 'Angehalten. Es wurde nichts geändert.',
  'Saving the backup in the folder…': 'Backup wird im Ordner gespeichert…',
  'Exported {n} files to “{folder}”.': '{n} Dateien nach „{folder}“ exportiert.',
  'Exported 1 file to “{folder}”.': '1 Datei nach „{folder}“ exportiert.',
  'Filling it in…': 'Wird aufgefüllt …',
  'Find Sidekick under Downloaded apps or Installed apps and switch it on. If the switch is greyed out because Sidekick was installed from a file, open Sidekick’s App info, tap the three dots and choose Allow restricted settings, then try again.':
    'Suche Sidekick unter „Heruntergeladene Apps“ oder „Installierte Apps“ und schalte es ein. Ist der Schalter ausgegraut, weil Sidekick aus einer Datei installiert wurde, öffne die App-Info von Sidekick, tippe auf die drei Punkte, wähle „Eingeschränkte Einstellungen zulassen“ und versuche es erneut.',
  'Follow-ups': 'Folgeaktionen',
  'Forward 5 seconds': '5 Sekunden vor',
  'Full screen': 'Vollbild',
  'Get voice': 'Stimme holen',
  'Getting Sidekick ready': 'Sidekick wird vorbereitet',
  'Getting {name} speech ({mb} MB)': 'Sprache {name} wird geladen ({mb} MB)',
  'Has not agreed to notes. With consent mode on, what they say is not kept.':
    'Hat Notizen nicht zugestimmt. Bei aktivem Einwilligungsmodus wird nicht gespeichert, was die Person sagt.',
  Hide: 'Ausblenden',
  'High contrast, off': 'Hoher Kontrast, aus',
  'High contrast, on': 'Hoher Kontrast, an',
  'How Sidekick works': 'So funktioniert Sidekick',
  'If one of these is a person, rename them and they go back in the list.':
    'Ist eine davon eine Person, benenne sie um, dann kommt sie zurück in die Liste.',
  'Include in backups and Export everything': 'In Backups und „Alles exportieren“ einbeziehen',
  'Is this {name}?': 'Ist das {name}?',
  'It is switched on.': 'Sie ist eingeschaltet.',
  "It's a small AI that runs on your phone, so it isn't an expert on deep specifics and can get things wrong. Check anything important.":
    'Es ist eine kleine KI, die auf deinem Handy läuft. Bei tiefen Details ist sie kein Experte und kann sich irren. Prüfe alles Wichtige nach.',
  'Its limits': 'Ihre Grenzen',
  'Just freed {size} of old media.': 'Gerade {size} an alten Medien freigegeben.',
  'Keep less so it fits': 'Weniger behalten, damit es passt',
  'Keep screen memories for': 'Bildschirmerinnerungen behalten für',
  'Keep these captions as a note': 'Diese Untertitel als Notiz behalten',
  'Kept in Notes': 'In Notizen gespeichert',
  'Kept in Sidekick since {when}; edit it, delete it or send it to a notes app.':
    'In Sidekick gespeichert seit {when}; bearbeite sie, lösche sie oder sende sie an eine Notiz-App.',
  'Keyboard settings': 'Tastatureinstellungen',
  Kind: 'Art',
  'Language packs use {size} on this phone. {free} free.':
    'Sprachpakete belegen {size} auf diesem Handy. {free} frei.',
  'Larger text': 'Größerer Text',
  'Last backup: {when}.': 'Letztes Backup: {when}.',
  'Last heard {when}.': 'Zuletzt gehört {when}.',
  'Less than a minute left': 'Weniger als eine Minute übrig',
  'Listening back…': 'Hört die Übersetzung …',
  'Listening…': 'Hört zu …',
  'Load more': 'Mehr laden',
  'Location isn’t allowed for Sidekick yet.': 'Der Standort ist für Sidekick noch nicht erlaubt.',
  'Location unknown. Allow location for Sidekick, start listening, then try again.':
    'Standort unbekannt. Erlaube Sidekick den Standort, starte das Zuhören und versuche es erneut.',
  'Long-lived access token': 'Langlebiges Zugriffstoken',
  'Long-press the home screen, tap Widgets and pick Sidekick.':
    'Halte den Startbildschirm gedrückt, tippe auf Widgets und wähle Sidekick.',
  'Make Sidekick the phone’s assistant': 'Sidekick zum Assistenten des Handys machen',
  'Make the token in Home Assistant: your profile, Security, Long-lived access tokens. The address and token are kept in this phone’s secure keystore and are not in exports or backups.':
    'Erstelle das Token in Home Assistant: dein Profil, Sicherheit, Langlebige Zugriffstoken. Adresse und Token werden im sicheren Schlüsselspeicher dieses Handys gehalten und sind nicht in Exporten oder Backups enthalten.',
  'Memories ({n})': 'Erinnerungen ({n})',
  'Messages and notifications': 'Nachrichten und Benachrichtigungen',
  'Music and video': 'Musik und Video',
  'Name, e.g. Work': 'Name, z. B. Arbeit',
  'Named automatically (they said their name).':
    'Automatisch benannt (die Person hat ihren Namen gesagt).',
  'Needs a full https:// address.': 'Braucht eine vollständige https://-Adresse.',
  'Needs a full https:// address; not used.':
    'Braucht eine vollständige https://-Adresse; wird nicht verwendet.',
  'Needs: {needs}': 'Benötigt: {needs}',
  'Never read, and never remembered. Starts with password managers, banks and payment, and health apps; remove any you want, add more by package name.':
    'Wird nie gelesen und nie gemerkt. Zu Beginn: Passwort-Manager, Banking- und Zahlungs-Apps sowie Gesundheits-Apps; entferne beliebige oder füge weitere per Paketname hinzu.',
  'New name for {name}': 'Neuer Name für {name}',
  'New note': 'Neue Notiz',
  'New routine': 'Neue Routine',
  'News feed address': 'Adresse des Nachrichten-Feeds',
  No: 'Nein',
  'No account, no cloud. Nothing you say, show or type is sent to anyone.':
    'Kein Konto, keine Cloud. Nichts, was du sagst, zeigst oder tippst, wird an jemanden gesendet.',
  'No apps yet.': 'Noch keine Apps.',
  'No facts saved yet.': 'Noch keine Fakten gespeichert.',
  'No follow-ups yet.': 'Noch keine Folgeaktionen.',
  'No notes with those words.': 'Keine Notizen mit diesen Wörtern.',
  'No notes yet.': 'Noch keine Notizen.',
  'No saved photos yet. Photos you ask about are kept here.':
    'Noch keine gespeicherten Fotos. Fotos, zu denen du fragst, werden hier aufbewahrt.',
  'No time': 'Keine Uhrzeit',
  'No voices yet. They appear as Sidekick hears people.':
    'Noch keine Stimmen. Sie erscheinen, sobald Sidekick Personen hört.',
  'None yet.': 'Noch keine.',
  'Not allowed. The phone will not ask again: open its settings to allow it.':
    'Nicht erlaubt. Das Handy fragt nicht noch einmal: Öffne die Einstellungen, um es zu erlauben.',
  'Not allowed. You can allow it later in Settings → Connections, or when you ask for it.':
    'Nicht erlaubt. Du kannst es später unter Einstellungen → Verbindungen erlauben oder wenn du danach fragst.',
  'Not available in this version of Sidekick.': 'In dieser Version von Sidekick nicht verfügbar.',
  'Not available on this phone': 'Auf diesem Handy nicht verfügbar',
  'Not backed up yet.': 'Noch nicht gesichert.',
  'Not found.': 'Nicht gefunden.',
  'Not tracked yet': 'Noch nicht verfolgt',
  'Notes you write here or ask Sidekick to keep.':
    'Notizen, die du hier schreibst oder Sidekick aufbewahren lässt.',
  'Nothing kept yet. Share something to Sidekick from any app, or use a button above.':
    'Noch nichts gespeichert. Teile etwas aus einer beliebigen App mit Sidekick oder nutze oben eine Schaltfläche.',
  'Nothing kept.': 'Nichts gespeichert.',
  'Nothing remembered yet.': 'Noch nichts gemerkt.',
  'Nothing remembered yet. What Sidekick sees, hears or is told to remember shows up here, by day.':
    'Noch nichts gemerkt. Was Sidekick sieht, hört oder sich merken soll, erscheint hier, nach Tagen geordnet.',
  'Nothing to allow: it opens your email app.': 'Nichts zu erlauben: Es öffnet deine E-Mail-App.',
  'Nothing to allow: it opens your music app.': 'Nichts zu erlauben: Es öffnet deine Musik-App.',
  'Nothing to allow: the phone starts the call after you confirm.':
    'Nichts zu erlauben: Das Handy startet den Anruf, nachdem du bestätigt hast.',
  'Nothing yet. Ask Sidekick to add an event or set an alarm and it shows here.':
    'Noch nichts. Bitte Sidekick, einen Termin anzulegen oder einen Wecker zu stellen, dann erscheint es hier.',
  'Nothing yet. When you say e.g. “{name}, can you send the report by Friday?” it shows here.':
    'Noch nichts. Wenn du z. B. sagst „{name}, kannst du den Bericht bis Freitag schicken?“, erscheint es hier.',
  'Notifications are off for Sidekick, so results show only in the chat.':
    'Benachrichtigungen sind für Sidekick aus, daher erscheinen Ergebnisse nur im Chat.',
  'Notifications are off for Sidekick, so this reminder will not alert you.':
    'Benachrichtigungen sind für Sidekick aus, daher meldet sich diese Erinnerung nicht bei dir.',
  OK: 'OK',
  'Off by default, with its own agreement. When on, Sidekick keeps the text of what you look at, encrypted on this phone, so you can ask “what was that article I read about …?” or “what was that number?”. Passwords, codes and card numbers are never kept.':
    'Standardmäßig aus, mit eigener Zustimmung. Wenn an, speichert Sidekick den Text dessen, was du ansiehst, verschlüsselt auf diesem Handy, damit du fragen kannst „Welcher Artikel über … war das?“ oder „Wie war diese Nummer?“. Passwörter, Codes und Kartennummern werden nie gespeichert.',
  'Off the record: shown here only, and can’t be kept.':
    'Vertraulich: nur hier angezeigt und kann nicht gespeichert werden.',
  'Off. Nothing is read.': 'Aus. Es wird nichts gelesen.',
  'Off: screen memories stay on this phone only. On: they go into Drive backups and exports like everything else.':
    'Aus: Bildschirmerinnerungen bleiben nur auf diesem Handy. An: Sie kommen wie alles andere in Drive-Backups und Exporte.',
  'Off: turn on “Back up to Google Drive” in Connections.':
    'Aus: Schalte „In Google Drive sichern“ unter Verbindungen ein.',
  'Offline knowledge uses {size} on this phone. {free} free.':
    'Offline-Wissen belegt {size} auf diesem Handy. {free} frei.',
  'Offline packs are not on the iPhone yet.': 'Offline-Pakete gibt es auf dem iPhone noch nicht.',
  'On iPhone the speakers can’t be told apart, and captions stop when you leave this screen.':
    'Auf dem iPhone lassen sich Sprecher nicht unterscheiden, und die Untertitel enden, wenn du diesen Bildschirm verlässt.',
  'On iPhone: {list}': 'Auf dem iPhone: {list}',
  'On. Sidekick reads the text on your screen only when you ask.':
    'An. Sidekick liest den Text auf deinem Bildschirm nur, wenn du fragst.',
  'Only kept facts are used in answers.': 'Nur gespeicherte Fakten werden in Antworten verwendet.',
  Open: 'Öffnen',
  'Open Android’s Accessibility settings': 'Android-Bedienungshilfen öffnen',
  'Open full screen': 'Im Vollbild öffnen',
  'Open in {app}': 'In {app} öffnen',
  'Open notes': 'Notizen öffnen',
  'Open phone settings': 'Handy-Einstellungen öffnen',
  'Open settings': 'Einstellungen öffnen',
  'Open storage settings': 'Speichereinstellungen öffnen',
  'Opens a draft in your email app, with only the app version and phone model added.':
    'Öffnet einen Entwurf in deiner E-Mail-App, nur mit App-Version und Handy-Modell ergänzt.',
  'Opens it in its app': 'Öffnet es in der zugehörigen App',
  'Opens the choices': 'Öffnet die Auswahl',
  'Optional files that let Sidekick look things up without the internet, and quickly with it. Nothing is downloaded until you tap Download. They are used only on this phone.':
    'Optionale Dateien, mit denen Sidekick Dinge ohne Internet nachschlagen kann, und mit Internet schneller. Nichts wird heruntergeladen, bis du auf „Herunterladen“ tippst. Sie werden nur auf diesem Handy verwendet.',
  'Otherwise Android may deliver reminders late.':
    'Sonst liefert Android Erinnerungen möglicherweise verspätet.',
  'Paste the token': 'Token einfügen',
  'Paste what I copied': 'Kopierten Text einfügen',
  Pause: 'Pause',
  'Pause 1 hour': '1 Stunde pausieren',
  'Pause 15 minutes': '15 Minuten pausieren',
  'Pause listening here': 'Zuhören hier pausieren',
  'Paused. Nothing is read until you resume.': 'Pausiert. Bis zur Fortsetzung wird nichts gelesen.',
  'Phone assistant settings': 'Einstellungen für den Handy-Assistenten',
  'Phone calls': 'Anrufe',
  'Photo no longer kept': 'Foto nicht mehr gespeichert',
  'Photo. Drag over what to remove.': 'Foto. Ziehe über das, was entfernt werden soll.',
  'Pick a picture or a screenshot.': 'Wähle ein Bild oder einen Screenshot.',
  Play: 'Abspielen',
  'Play the recording': 'Aufnahme abspielen',
  'Press and hold any setting to ask about it.':
    'Halte eine Einstellung gedrückt, um dazu zu fragen.',
  'Pull down Quick Settings, tap the pencil and drag “Ask Sidekick” in.':
    'Ziehe die Schnelleinstellungen herunter, tippe auf den Stift und ziehe „Sidekick fragen“ hinein.',
  'Read the screen text': 'Bildschirmtext lesen',
  'Read them again now': 'Jetzt erneut lesen',
  'Reading calendar': 'Kalender wird gelesen',
  'Reading contacts': 'Kontakte werden gelesen',
  'Reading the clipboard is off. Turn it on in Settings, Connections.':
    'Das Lesen der Zwischenablage ist aus. Schalte es unter Einstellungen, Verbindungen ein.',
  'Recommended for this phone: {model}': 'Empfohlen für dieses Handy: {model}',
  Reject: 'Ablehnen',
  'Remember what I see on screen': 'Merken, was ich auf dem Bildschirm sehe',
  "Remembering what you saw and heard, reminders, drafting messages and emails, and telling you about what's in front of you.":
    'Sich merken, was du gesehen und gehört hast, Erinnerungen, Nachrichten und E-Mails entwerfen und dir sagen, was vor dir ist.',
  "Remembering what you told it and showed it, reminders, calendar events, and telling you about what's in your photos.":
    'Sich merken, was du ihm erzählt und gezeigt hast, Erinnerungen, Kalendertermine und dir sagen, was auf deinen Fotos zu sehen ist.',
  Remove: 'Entfernen',
  'Remove file {name}': 'Datei {name} entfernen',
  'Remove folder {name}': 'Ordner {name} entfernen',
  'Remove from this phone': 'Von diesem Handy entfernen',
  'Remove photo folder {name}': 'Fotoordner {name} entfernen',
  Rename: 'Umbenennen',
  'Rename {name}': '{name} umbenennen',
  Resume: 'Fortsetzen',
  Routine: 'Routine',
  'Runs on your phone, with no account and no tracking.':
    'Läuft auf deinem Handy, ohne Konto und ohne Tracking.',
  'Save and check': 'Speichern und prüfen',
  'Save notes': 'Notizen speichern',
  'Save wake word': 'Weckwort speichern',
  'Saved (type to replace)': 'Gespeichert (zum Ersetzen tippen)',
  'Saved.': 'Gespeichert.',
  'Say it': 'Sagen',
  'Say “remember that…” to save a fact.': 'Sag „Merk dir, dass …“, um einen Fakt zu speichern.',
  'Say “this is home” where you are to name a place.':
    'Sag „Das ist zu Hause“, wo du gerade bist, um einen Ort zu benennen.',
  'Says it again': 'Sagt es noch einmal',
  'Screen memory': 'Bildschirmerinnerung',
  'SearXNG server address': 'Adresse des SearXNG-Servers',
  'Search notes': 'Notizen durchsuchen',
  'Send feedback': 'Feedback senden',
  Show: 'Anzeigen',
  'Show more': 'Mehr anzeigen',
  'Showing what the microphone hears. Switch to what the phone plays':
    'Zeigt, was das Mikrofon hört. Zu dem wechseln, was das Handy abspielt',
  'Showing what the phone plays. Switch to the microphone':
    'Zeigt, was das Handy abspielt. Zum Mikrofon wechseln',
  'Sidekick doesn’t know your voice yet; it learns it from your next spoken questions.':
    'Sidekick kennt deine Stimme noch nicht; es lernt sie aus deinen nächsten gesprochenen Fragen.',
  'Sidekick hit a problem on this screen. Nothing you saved is lost.':
    'Sidekick hatte auf diesem Bildschirm ein Problem. Nichts, was du gespeichert hast, geht verloren.',
  'Sidekick is locked': 'Sidekick ist gesperrt',
  'Sidekick is ready: choose above, then it opens.':
    'Sidekick ist bereit: Wähle oben aus, dann öffnet es sich.',
  'Sidekick is your phone’s assistant.': 'Sidekick ist der Assistent deines Handys.',
  'Sidekick needs {size} more free space on this phone.':
    'Sidekick braucht auf diesem Handy {size} mehr freien Speicher.',
  'Sidekick uses {used} · {free} free on the phone':
    'Sidekick belegt {used} · {free} frei auf dem Handy',
  'Smaller text': 'Kleinerer Text',
  Someone: 'Jemand',
  'Something to keep': 'Etwas zum Behalten',
  'Something went wrong': 'Etwas ist schiefgelaufen',
  'Source: microphone': 'Quelle: Mikrofon',
  'Source: phone audio': 'Quelle: Handy-Audio',
  'Speak English': 'Englisch sprechen',
  'Speak {name}': '{name} sprechen',
  Start: 'Starten',
  'Start again from the suggested list': 'Mit der vorgeschlagenen Liste neu beginnen',
  'Start subtitles': 'Untertitel starten',
  'Start with when: "Every day at 6pm …", "Whenever Sam messages me, …" or "When a notification about my parcel arrives, …".':
    'Beginne mit dem Wann: „Jeden Tag um 18 Uhr …“, „Immer wenn Sam mir schreibt, …“ oder „Wenn eine Benachrichtigung zu meinem Paket kommt, …“.',
  'Starting…': 'Wird gestartet …',
  'Stop excluding {app}': '{app} nicht mehr ausschließen',
  'Stop subtitles': 'Untertitel beenden',
  'Stop the recording': 'Aufnahme anhalten',
  'Storage used by kind': 'Speicher nach Art',
  'Subtitles are off.': 'Untertitel sind aus.',
  'Subtitles could not start. Tap Start to try again.':
    'Die Untertitel konnten nicht gestartet werden. Tippe auf Starten, um es erneut zu versuchen.',
  'Suggested (approve, edit or dismiss)': 'Vorgeschlagen (freigeben, bearbeiten oder verwerfen)',
  'Suggested from what you said (only used once you approve)':
    'Aus deinen Aussagen vorgeschlagen (wird erst nach deiner Freigabe verwendet)',
  'Suggested {kind}': 'Vorgeschlagen: {kind}',
  'Switch lights, heating and other devices by asking, through Apple Home on this iPhone, or through your own Home Assistant box on your Wi-Fi (the box is used when you enter one).':
    'Schalte Licht, Heizung und andere Geräte per Anfrage – über Apple Home auf diesem iPhone oder über deine eigene Home-Assistant-Box in deinem WLAN (die Box wird genutzt, wenn du eine einträgst).',
  'Switch lights, heating and other devices by asking, through your own Home Assistant box on your Wi-Fi.':
    'Schalte Licht, Heizung und andere Geräte per Anfrage – über deine eigene Home-Assistant-Box in deinem WLAN.',
  'Switch on “Sidekick voice typing” in the list that opens.':
    'Schalte in der Liste, die sich öffnet, „Sidekick-Spracheingabe“ ein.',
  'Take back in phone settings': 'In den Handy-Einstellungen zurücknehmen',
  'Tap one to add it.': 'Tippe auf eine, um sie hinzuzufügen.',
  'That is not an address. Use the one you open Home Assistant with in your browser.':
    'Das ist keine Adresse. Nimm die, mit der du Home Assistant im Browser öffnest.',
  'The address and token were removed from this phone.':
    'Adresse und Token wurden von diesem Handy entfernt.',
  'The lines were deleted.': 'Die Zeilen wurden gelöscht.',
  'The passphrase could not be kept on this phone.':
    'Die Passphrase konnte auf diesem Handy nicht gespeichert werden.',
  'The picture model is on this phone ({size} GB).':
    'Das Bildmodell ist auf diesem Handy ({size} GB).',
  'The wake word can\'t be empty. Keeping "{word}".':
    'Das Weckwort darf nicht leer sein. „{word}“ bleibt erhalten.',
  'The {name} voice isn’t downloaded, so it can’t be spoken offline. Translations are still shown.':
    'Die Stimme für {name} ist nicht heruntergeladen und kann daher offline nicht gesprochen werden. Übersetzungen werden weiterhin angezeigt.',
  'There is nothing copied.': 'Es wurde nichts kopiert.',
  'They do not fit.': 'Sie passen nicht.',
  'Things they say about themselves (“I live in Leeds”) are suggested here.':
    'Was die Person über sich sagt („Ich wohne in Leeds“), wird hier vorgeschlagen.',
  'Things you share, copy, pick as a screenshot or say are kept on this phone. Ask about them in the chat. Dates in them can become reminders you approve here.':
    'Was du teilst, kopierst, als Screenshot auswählst oder sagst, wird auf diesem Handy gespeichert. Frag im Chat danach. Datumsangaben darin können zu Erinnerungen werden, die du hier freigibst.',
  'This can’t be undone.': 'Das kann nicht rückgängig gemacht werden.',
  'This iPhone can’t hear {name} offline. You can still speak; your words are shown and spoken in {name}.':
    'Dieses iPhone kann {name} offline nicht verstehen. Du kannst trotzdem sprechen; deine Worte werden auf {name} angezeigt und gesprochen.',
  'This note was deleted.': 'Diese Notiz wurde gelöscht.',
  'This person was deleted.': 'Diese Person wurde gelöscht.',
  'This phone': 'Dieses Handy',
  'This phone has no {name} voice, so translations are shown but not spoken.':
    'Dieses Handy hat keine Stimme für {name}; Übersetzungen werden angezeigt, aber nicht gesprochen.',
  'Tick what you want. The phone asks about each one only when you tap Allow. Anything else asks the first time you need it. Every time Sidekick uses another app, a card asks first; you can change that in Settings.':
    'Hake an, was du möchtest. Das Handy fragt zu jedem Punkt erst, wenn du auf „Erlauben“ tippst. Alles andere fragt beim ersten Bedarf. Jedes Mal, wenn Sidekick eine andere App nutzt, fragt vorher eine Karte; das kannst du in den Einstellungen ändern.',
  Title: 'Titel',
  'To hear {name}, Sidekick needs a {mb} MB download once (then it works offline). You can still speak; they can reply after it is in.':
    'Um {name} zu verstehen, braucht Sidekick einmalig einen Download von {mb} MB (danach funktioniert es offline). Du kannst trotzdem sprechen; die Antwort ist möglich, sobald er fertig ist.',
  'To-dos and reminders': 'Aufgaben und Erinnerungen',
  'Together your choices use about {total} in the long run (anything kept for ever counted for a year); {room} is free for them.':
    'Zusammen belegen deine Einstellungen auf Dauer etwa {total} (was für immer behalten wird, zählt für ein Jahr); {room} sind dafür frei.',
  'Translating text needs nothing: Sidekick does it itself. Interpreting a conversation needs a speech model for the other person’s language. Languages that share a model are one download, and the phone’s own voice for a language is installed separately.':
    'Text übersetzen braucht nichts: Sidekick macht das selbst. Eine Unterhaltung zu dolmetschen braucht ein Sprachmodell für die Sprache des Gegenübers. Sprachen, die ein Modell teilen, sind ein Download, und die Stimme des Handys für eine Sprache wird separat installiert.',
  'Translating…': 'Wird übersetzt …',
  'Turn an app off and Sidekick never reads, keeps or summarises its notifications, and cannot reply to or clear them. Notifications an app marks as private on the lock screen, and authenticator and password apps, are left alone. Apps appear here after they first post a notification.':
    'Schalte eine App aus, und Sidekick liest, speichert oder fasst ihre Benachrichtigungen nie zusammen und kann sie weder beantworten noch löschen. Benachrichtigungen, die eine App auf dem Sperrbildschirm als privat markiert, sowie Authentifizierungs- und Passwort-Apps bleiben unberührt. Apps erscheinen hier, nachdem sie zum ersten Mal eine Benachrichtigung gesendet haben.',
  'Turn on': 'Einschalten',
  'Turn on voice typing keyboard': 'Spracheingabe-Tastatur einschalten',
  'Type {word} to confirm': 'Zum Bestätigen {word} eingeben',
  Undo: 'Rückgängig',
  Unlock: 'Entsperren',
  'Up to {n} feeds.': 'Bis zu {n} Feeds.',
  'Use all Recommended values': 'Alle empfohlenen Werte verwenden',
  'Use contact {name}': 'Kontakt {name} verwenden',
  'Use {name}': '{name} verwenden',
  'Version {v}': 'Version {v}',
  'Video position': 'Videoposition',
  'Wait for Wi-Fi': 'Auf WLAN warten',
  'Waiting for Wi-Fi…': 'Warte auf WLAN …',
  'Waiting for an internet connection…': 'Warte auf eine Internetverbindung …',
  'Waiting for sound…': 'Warte auf Ton …',
  'Waiting for you to turn it on in Android’s Accessibility settings.':
    'Warte darauf, dass du es in den Android-Bedienungshilfen einschaltest.',
  'Wake word set to "{word}".': 'Weckwort auf „{word}“ gesetzt.',
  What: 'Was',
  'What Sidekick does': 'Was Sidekick tut',
  'What is sent: your command, or a request for your device list, with the access token, to the address below and nowhere else. Nothing goes to any cloud. Unlocking a door, disarming an alarm or opening a garage always asks you to confirm first.':
    'Was gesendet wird: dein Befehl oder eine Anfrage nach deiner Geräteliste, mit dem Zugriffstoken, an die Adresse unten und sonst nirgendwohin. Nichts geht an eine Cloud. Eine Tür zu entriegeln, eine Alarmanlage zu deaktivieren oder ein Garagentor zu öffnen, fragt immer zuerst nach deiner Bestätigung.',
  "What it's good at": 'Wofür es gut ist',
  'What should Sidekick be able to use?': 'Was soll Sidekick nutzen können?',
  'What the camera saw': 'Was die Kamera gesehen hat',
  'When, e.g. “next Tuesday at 3” (optional)':
    'Wann, z. B. „nächsten Dienstag um 15 Uhr“ (optional)',
  'While it is on, Android shows a notice that the service can see what is on your screen, and Sidekick shows a notification with a Pause button. Some apps hide their text from every app that is not a screen reader; Sidekick cannot read those.':
    'Solange es an ist, zeigt Android einen Hinweis, dass der Dienst sehen kann, was auf deinem Bildschirm ist, und Sidekick zeigt eine Benachrichtigung mit einer Pause-Taste. Manche Apps verbergen ihren Text vor jeder App, die kein Screenreader ist; die kann Sidekick nicht lesen.',
  'Wikipedia text is CC BY-SA 4.0; news headlines from GDELT (gdeltproject.org) link to the publisher.':
    'Wikipedia-Text steht unter CC BY-SA 4.0; Nachrichtenschlagzeilen von GDELT (gdeltproject.org) verlinken auf den Verlag.',
  'Working out time left…': 'Restzeit wird berechnet …',
  'Works offline': 'Funktioniert offline',
  'Write a note': 'Notiz schreiben',
  'Write something to keep': 'Schreib etwas zum Behalten',
  Yes: 'Ja',
  You: 'Du',
  'You are off the record, so nothing can be kept right now.':
    'Du bist vertraulich unterwegs, daher kann gerade nichts gespeichert werden.',
  'Your data stays on your phone': 'Deine Daten bleiben auf deinem Handy',
  'Your iPhone has its own on-device speech and voices. Translating text needs nothing to download. Add a language’s dictation under Settings → General → Keyboard → Dictation and its voice under Accessibility → Spoken Content.':
    'Dein iPhone hat eigene Sprach- und Stimmfunktionen auf dem Gerät. Text übersetzen braucht keinen Download. Füge das Diktat einer Sprache unter Einstellungen → Allgemein → Tastatur → Diktierfunktion und ihre Stimme unter Bedienungshilfen → Gesprochene Inhalte hinzu.',
  'Your phone blocks this (Advanced Protection or a restriction), so it cannot be turned on.':
    'Dein Handy blockiert das (Erweiterter Schutz oder eine Einschränkung), daher lässt es sich nicht einschalten.',
  'Your places': 'Deine Orte',
  'Your routines ({n} of {max})': 'Deine Routinen ({n} von {max})',
  'agreed to notes': 'mit Notizen einverstanden',
  'build {n}': 'Build {n}',
  'call someone after you confirm on a card':
    'jemanden anrufen, nachdem du auf einer Karte bestätigt hast',
  'failed.': 'fehlgeschlagen.',
  'failed:': 'fehlgeschlagen:',
  fast: 'schnell',
  'find a number or email when you say a name':
    'eine Nummer oder E-Mail-Adresse finden, wenn du einen Namen sagst',
  'find and show photos when you ask': 'Fotos finden und zeigen, wenn du fragst',
  'last ran {when}': 'zuletzt ausgeführt {when}',
  medium: 'mittel',
  'not available': 'nicht verfügbar',
  paused: 'pausiert',
  photo: 'Foto',
  'play songs and videos in your music apps': 'Lieder und Videos in deinen Musik-Apps abspielen',
  'read what you missed and answer messages after you confirm; show reminders':
    'vorlesen, was du verpasst hast, und nach deiner Bestätigung Nachrichten beantworten; Erinnerungen anzeigen',
  'say where you are and what is near': 'sagen, wo du bist und was in der Nähe ist',
  selected: 'ausgewählt',
  slower: 'langsamer',
  'tell you what is coming up and add events after you confirm':
    'dir sagen, was ansteht, und nach deiner Bestätigung Termine hinzufügen',
  to: 'bis',
  'write an email in your email app, ready for you to send':
    'eine E-Mail in deiner E-Mail-App verfassen, bereit zum Senden',
  '{name} is forgotten. This can’t be undone.':
    '{name} wird vergessen. Das kann nicht rückgängig gemacht werden.',
  '{notes} notes, {files} passages read, {events} events, {notifications} notifications kept.':
    '{notes} Notizen, {files} gelesene Passagen, {events} Termine, {notifications} gespeicherte Benachrichtigungen.',
  '{n} days': '{n} Tage',
  '{n} downloads take about {size} on this phone. {free} is free.':
    '{n} Downloads belegen etwa {size} auf diesem Handy. {free} sind frei.',
  '{n} kept screens will be deleted from this phone. This can’t be undone.':
    '{n} gespeicherte Bildschirme werden von diesem Handy gelöscht. Das kann nicht rückgängig gemacht werden.',
  '1 kept screen will be deleted from this phone. This can’t be undone.':
    '1 gespeicherter Bildschirm wird von diesem Handy gelöscht. Das kann nicht rückgängig gemacht werden.',
  '{n} lines': '{n} Zeilen',
  '1 line': '1 Zeile',
  '{n} memories': '{n} Erinnerungen',
  '{n} passages read.': '{n} Passagen gelesen.',
  '1 passage read.': '1 Passage gelesen.',
  '{n} positions kept.': '{n} Positionen gespeichert.',
  '1 position kept.': '1 Position gespeichert.',
  '{n} screens kept.': '{n} Bildschirme gespeichert.',
  '{phone} · {speed} for AI': '{phone} · {speed} für KI',
  '"{word}" can\'t be used as a wake word (unsupported letters). Keeping "{kept}".':
    '„{word}“ kann nicht als Weckwort verwendet werden (nicht unterstützte Buchstaben). „{kept}“ bleibt erhalten.',
  'App password': 'App-Passwort',
  'Ask Sidekick to read your newest mail, find a message, or write a draft, using your own mailbox.':
    'Lass Sidekick deine neueste Mail lesen, eine Nachricht suchen oder einen Entwurf schreiben, mit deinem eigenen Postfach.',
  'Connected. Mail is on: ask about your mail in the chat.':
    'Verbunden. Mail ist an: Frag im Chat nach deiner Mail.',
  'Incoming mail server (IMAP)': 'Server für eingehende Mail (IMAP)',
  'Mail works on Android only for now: this phone cannot connect a mailbox.':
    'Mail funktioniert vorerst nur unter Android: Dieses Handy kann kein Postfach verbinden.',
  'Outgoing mail server (SMTP), if different': 'Server für ausgehende Mail (SMTP), falls anders',
  'Paste the app password': 'App-Passwort einfügen',
  'Sidekick connects to the servers you type below and to nothing else, always encrypted, and only while you ask. Your mail is read on this phone and is not kept; the password stays in the secure keystore, not in exports or backups. Nothing is sent or saved to your mailbox until you tap Send or Save to Drafts on the card showing the mail.':
    'Sidekick verbindet sich nur mit den Servern, die du unten eingibst, immer verschlüsselt und nur, wenn du fragst. Deine Mail wird auf diesem Handy gelesen und nicht gespeichert; das Passwort bleibt im sicheren Schlüsselspeicher, nicht in Exporten oder Backups. In deinem Postfach wird nichts gesendet oder gespeichert, bis du auf der Karte mit der Mail auf Senden oder In Entwürfe speichern tippst.',
  'The mail settings and password were removed from this phone.':
    'Die Mail-Einstellungen und das Passwort wurden von diesem Handy entfernt.',
  'Use an app password made in your mail account’s security page, not your main password. Port 993 (SSL/TLS) is used for incoming mail unless you add another, such as imap.example.org:993; outgoing uses 465, or add :587 for STARTTLS.':
    'Verwende ein App-Passwort, das du auf der Sicherheitsseite deines Mail-Kontos erstellt hast, nicht dein Hauptpasswort. Für eingehende Mail wird Port 993 (SSL/TLS) verwendet, außer du gibst einen anderen an, etwa imap.example.org:993; ausgehend wird 465 verwendet, oder füge :587 für STARTTLS hinzu.',
  'User name': 'Benutzername',
  'your email address': 'deine E-Mail-Adresse',
  '(auto)': '(automatisch)',
  '1 file': '1 Datei',
  '1 hour': '1 Stunde',
  '1 message is waiting its turn.': '1 Nachricht wartet.',
  '1 message, up to the latest.': '1 Nachricht, bis zur neuesten.',
  '1 minute': '1 Minute',
  '1 minute ago': 'vor 1 Minute',
  '1 photo': '1 Foto',
  'A document, spreadsheet, picture, recording, video or any file to ask about':
    'Ein Dokument, eine Tabelle, ein Bild, eine Aufnahme, ein Video oder irgendeine Datei, zu der du fragen möchtest',
  'A message can carry up to {n} photos and files.':
    'Eine Nachricht kann bis zu {n} Fotos und Dateien enthalten.',
  'About “{subject}”': 'Zu „{subject}“',
  'Adding in {n} s': 'Hinzufügen in {n} s',
  'Saving in {n} s': 'Speichern in {n} s',
  'Allow the camera to capture.': 'Erlaube der Kamera die Aufnahme.',
  'Answer ready': 'Antwort bereit',
  'Answer: {text}': 'Antwort: {text}',
  'Answered in {n} s': 'Beantwortet in {n} s',
  'As a PDF': 'Als PDF',
  'As text': 'Als Text',
  'Ask anything, or tap the camera.': 'Frag mich etwas oder tippe auf die Kamera.',
  'Asked Sidekick': 'Sidekick gefragt',
  'Asking about the part you picked': 'Frage zum gewählten Ausschnitt',
  'Asking about the shared picture': 'Frage zum geteilten Bild',
  'Asking about your screen': 'Frage zu deinem Bildschirm',
  'Asking about your screen (text only)': 'Frage zu deinem Bildschirm (nur Text)',
  'At {time}': 'Bei {time}',
  'Attached: {name}': 'Angehängt: {name}',
  'Back camera': 'Rückkamera',
  Call: 'Anrufen',
  'Calling in {n} s': 'Anruf in {n} s',
  'Camera memory is off': 'Kameragedächtnis ist aus',
  'Camera permission is needed.': 'Die Kameraberechtigung wird benötigt.',
  Cancelled: 'Abgebrochen',
  'Captured · keep holding to add a voice note':
    'Aufgenommen · weiter halten, um eine Sprachnotiz hinzuzufügen',
  Copied: 'Kopiert',
  Copy: 'Kopieren',
  "Couldn't connect. Check your internet and try again.":
    'Keine Verbindung. Prüfe dein Internet und versuche es erneut.',
  "Couldn't cut that part out.": 'Dieser Ausschnitt ließ sich nicht herausschneiden.',
  "Couldn't hear you. {reason}": 'Ich konnte dich nicht hören. {reason}',
  "Couldn't keep that.": 'Das ließ sich nicht speichern.',
  "Couldn't open the file picker.": 'Die Dateiauswahl ließ sich nicht öffnen.',
  "Couldn't read the screen (the app on screen may block it, or Read the screen text is off in Settings).":
    'Der Bildschirm ließ sich nicht lesen (die App auf dem Bildschirm blockiert es vielleicht, oder „Bildschirmtext lesen“ ist in den Einstellungen aus).',
  "Couldn't save the sheet.": 'Die Tabelle ließ sich nicht speichern.',
  "Couldn't save. {reason}": 'Speichern fehlgeschlagen. {reason}',
  "Couldn't start listening. {reason}": 'Zuhören ließ sich nicht starten. {reason}',
  "Couldn't start the live camera.": 'Die Live-Kamera ließ sich nicht starten.',
  "Couldn't take the photo. {reason}": 'Das Foto ließ sich nicht aufnehmen. {reason}',
  "Couldn't take the video. {reason}": 'Das Video ließ sich nicht aufnehmen. {reason}',
  'Delete this exchange?': 'Diesen Austausch löschen?',
  'Delete this moment?': 'Diesen Moment löschen?',
  'Deleted that moment.': 'Moment gelöscht.',
  'Deleted. The chat’s summary is being written again without it.':
    'Gelöscht. Die Zusammenfassung des Chats wird ohne diesen Teil neu geschrieben.',
  'Deleted. The chat’s summary was cleared, as it could have held it.':
    'Gelöscht. Die Zusammenfassung des Chats wurde geleert, da sie es enthalten haben könnte.',
  "Didn't work": 'Hat nicht geklappt',
  Document: 'Dokument',
  'E-book': 'E-Book',
  'Earlier conversation': 'Frühere Unterhaltung',
  Editing: 'Bearbeiten',
  'Editing a queued message: it waits until you send.':
    'Eine wartende Nachricht wird bearbeitet: Sie wartet, bis du sendest.',
  'Editing your last question: sending replaces it and its answer.':
    'Deine letzte Frage wird bearbeitet: Beim Senden ersetzt sie die Frage und ihre Antwort.',
  'Email it': 'Per E-Mail senden',
  File: 'Datei',
  'File {i} of {n}: {status}': 'Datei {i} von {n}: {status}',
  'From earlier in this chat, {day}: {quote}. Go to it':
    'Von früher in diesem Chat, {day}: {quote}. Dorthin springen',
  'From your memory · {label}': 'Aus deinem Gedächtnis · {label}',
  'Front camera': 'Frontkamera',
  'Getting ready, sends by itself': 'Wird vorbereitet, wird von selbst gesendet',
  'Getting ready…': 'Wird vorbereitet…',
  'Getting ready, about {n} s…': 'Wird vorbereitet, noch etwa {n} s…',
  'Thinking…': 'Denkt nach…',
  'Loading the model…': 'Modell wird geladen…',
  'Loading model…': 'Modell wird geladen…',
  'Testing {chip} (first run only)…': '{chip} wird getestet (nur beim ersten Start)…',
  'How can I help?': 'Wie kann ich helfen?',
  'I couldn’t make the file.': 'Ich konnte die Datei nicht erstellen.',
  'I couldn’t read that to answer. Try sending it again.':
    'Ich konnte das nicht lesen, um zu antworten. Versuche, es erneut zu senden.',
  "I didn't catch that.": 'Das habe ich nicht verstanden.',
  "I stopped to listen, but didn't catch what you said. Please say it again.":
    'Ich habe angehalten, um zuzuhören, aber nicht verstanden, was du gesagt hast. Sag es bitte noch einmal.',
  'Instructions only: nothing around you is transcribed; say “Sidekick …” or hold the mic.':
    'Nur Anweisungen: Nichts um dich herum wird mitgeschrieben; sage „Sidekick …“ oder halte das Mikrofon gedrückt.',
  'Interrupted — check before trying again.':
    'Unterbrochen – prüfe das, bevor du es erneut versuchst.',
  'It waits until this answer is finished': 'Es wartet, bis diese Antwort fertig ist',
  'Keep it': 'Behalten',
  'Let go to send, slide away to keep': 'Loslassen zum Senden, wegschieben zum Behalten',
  'Let go when done': 'Loslassen, wenn du fertig bist',
  'Listen is on with Instructions only: I wait for {wake} and nothing else around you is written down or kept. {ask}':
    'Zuhören ist an, nur für Anweisungen: Ich warte auf {wake}, und nichts sonst um dich herum wird aufgeschrieben oder behalten. {ask}',
  'Listen is on: I write down what is said around you and keep it, with short notes of each conversation, in Memory (the menu at the top left). {ask} Anything else you say is kept, not answered.':
    'Zuhören ist an: Ich schreibe auf, was um dich herum gesagt wird, und behalte es mit kurzen Notizen zu jedem Gespräch im Gedächtnis (Menü oben links). {ask} Alles andere, was du sagst, wird gespeichert, aber nicht beantwortet.',
  'Listen is on: what is said around you is shown here as it is heard, but not kept. {ask} Anything else you say is not answered.':
    'Zuhören ist an: Was um dich herum gesagt wird, wird hier angezeigt, sobald es gehört wird, aber nicht gespeichert. {ask} Alles andere, was du sagst, wird nicht beantwortet.',
  'Listening paused. Tap to resume.': 'Zuhören pausiert. Tippe zum Fortsetzen.',
  'Listening {time}': 'Zuhören {time}',
  'Listening, tap when done': 'Ich höre zu, tippe, wenn du fertig bist',
  'Listening. {hint}': 'Ich höre zu. {hint}',
  'Long-press to select text': 'Lange drücken, um Text auszuwählen',
  'Look it up online': 'Online nachschlagen',
  'Microphone permission is needed.': 'Die Mikrofonberechtigung wird benötigt.',
  'New conversation, {gap}': 'Neue Unterhaltung, {gap}',
  Next: 'Als Nächstes',
  'No screenshot to save (the app on screen may block them).':
    'Kein Screenshot zum Speichern (die App auf dem Bildschirm blockiert sie vielleicht).',
  'Not keeping video: storage is low. {cam}':
    'Video wird nicht gespeichert: Speicherplatz ist knapp. {cam}',
  'Nothing heard yet.': 'Noch nichts gehört.',
  'Nothing you say here is saved.': 'Nichts, was du hier sagst, wird gespeichert.',
  Notification: 'Benachrichtigung',
  'Off the record: nothing is saved. Leave it to save photos.':
    'Vertraulich: Nichts wird gespeichert. Verlasse den Modus, um Fotos zu speichern.',
  Offline: 'Offline',
  'Offline · no internet': 'Offline · kein Internet',
  'Offline: answers come only from this phone. Tap to allow online lookup.':
    'Offline: Antworten kommen nur von diesem Handy. Tippe, um Online-Suche zu erlauben.',
  'Offline: no internet. Answers come only from this phone.':
    'Offline: kein Internet. Antworten kommen nur von diesem Handy.',
  'One-time setup': 'Einmalige Einrichtung',
  Online: 'Online',
  'Online: questions may be looked up on Wikipedia and DuckDuckGo. Tap to go offline.':
    'Online: Fragen dürfen bei Wikipedia und DuckDuckGo nachgeschlagen werden. Tippe, um offline zu gehen.',
  'Only hear what I say to Sidekick': 'Nur hören, was ich zu Sidekick sage',
  'Open saved facts': 'Gespeicherte Fakten öffnen',
  'Open {title}': '{title} öffnen',
  'Opening the browser…': 'Browser wird geöffnet …',
  'Opening the file…': 'Datei wird geöffnet …',
  'Opens in your browser': 'Öffnet sich in deinem Browser',
  'Opens your email app with a draft saying the reason and what was asked for. You can change it before sending; the picture isn’t attached. Reports help make the picture tool safer.':
    'Öffnet deine E-Mail-App mit einem Entwurf, der den Grund und die Anfrage nennt. Du kannst ihn vor dem Senden ändern; das Bild wird nicht angehängt. Meldungen helfen, das Bildwerkzeug sicherer zu machen.',
  PDF: 'PDF',
  'PDF · {name}': 'PDF · {name}',
  'Pause when done': 'Pause, wenn du fertig bist',
  'Paused while the phone is locked': 'Pausiert, solange das Handy gesperrt ist',
  'Paused. {cam} is not filming': 'Pausiert. {cam} filmt nicht',
  'Person {n}': 'Person {n}',
  'Photo {name}': 'Foto {name}',
  Picture: 'Bild',
  'Picture Sidekick drew': 'Bild, das Sidekick gezeichnet hat',
  'Picture from {time}': 'Bild von {time}',
  'Play video {name}': 'Video {name} abspielen',
  'Play video {name}, {length}': 'Video {name} abspielen, {length}',
  Queued: 'In der Warteschlange',
  'Reading the recording': 'Aufnahme wird gelesen',
  'Reading the screen…': 'Bildschirm wird gelesen …',
  'Reading the video': 'Video wird gelesen',
  'Reading {name}…': '{name} wird gelesen …',
  'Reading {name}… {pct}%': '{name} wird gelesen … {pct} %',
  'Reading… {pct}%': 'Wird gelesen … {pct} %',
  Recording: 'Aufnahme',
  'Recording · {name}': 'Aufnahme · {name}',
  'Remove {label}': '{label} entfernen',
  'Report this picture': 'Dieses Bild melden',
  'Routine: {name}': 'Routine: {name}',
  'Saved photo': 'Foto gespeichert',
  'Saved photo with note: “{note}”': 'Foto mit Notiz gespeichert: „{note}“',
  'Saved screenshot': 'Screenshot gespeichert',
  'Scheduling in {n} s': 'Planung in {n} s',
  Screen: 'Bildschirm',
  'Search with Google Lens': 'Mit Google Lens suchen',
  'Selected text · {text}': 'Ausgewählter Text · {text}',
  'Send now': 'Jetzt senden',
  'Send the report?': 'Meldung senden?',
  'Sending in {n} s': 'Senden in {n} s',
  'Share as PDF': 'Als PDF teilen',
  'Share as a Word file': 'Als Word-Datei teilen',
  'Share chat from here': 'Chat ab hier teilen',
  'Share the PDF anyway': 'Trotzdem als PDF teilen',
  'Share {name}': '{name} teilen',
  'Shared to Sidekick. Keep it to ask about later?':
    'Mit Sidekick geteilt. Behalten, um später dazu zu fragen?',
  'Show what is heard, here': 'Zeigen, was gehört wird, hier',
  'Show {n} more': '{n} weitere anzeigen',
  'Shows what was said before': 'Zeigt, was vorher gesagt wurde',
  "Sidekick couldn't read or save that just now. Try again.":
    'Sidekick konnte das gerade nicht lesen oder speichern. Versuche es erneut.',
  'Sidekick downloads its AI once ({size}, best on Wi-Fi), then runs on this phone.':
    'Sidekick lädt seine KI einmalig herunter ({size}, am besten per WLAN) und läuft dann auf diesem Handy.',
  'Sidekick needs your permission for that. You can allow it in Settings.':
    'Sidekick braucht dafür deine Erlaubnis. Du kannst sie in den Einstellungen erteilen.',
  Slides: 'Folien',
  'Slowed down to save battery': 'Gedrosselt, um Akku zu sparen',
  'Slowed down: the phone is short of memory': 'Gedrosselt: Dem Handy fehlt Arbeitsspeicher',
  'Slowed down: the phone is warm': 'Gedrosselt: Das Handy ist warm',
  'Some letters here can’t be shown in a PDF made on the phone (they would show as “?”). A Word file keeps every script.':
    'Einige Buchstaben hier lassen sich in einer auf dem Handy erstellten PDF nicht darstellen (sie erscheinen als „?“). Eine Word-Datei behält jede Schrift.',
  'Something went wrong answering that. Try again.':
    'Beim Beantworten ist etwas schiefgelaufen. Versuche es erneut.',
  'Something went wrong. Try again.': 'Etwas ist schiefgelaufen. Versuche es erneut.',
  'A file Sidekick needs arrived damaged or changed, so it was deleted. Try again, on Wi-Fi if you can.':
    'Eine Datei, die Sidekick braucht, kam beschädigt oder verändert an und wurde gelöscht. Versuche es erneut, möglichst im WLAN.',
  'Sorry, looking at the picture took too long on this phone, so I stopped. Please try again, or ask about the text in it.':
    'Entschuldigung, das Ansehen des Bildes dauerte auf diesem Handy zu lange, deshalb habe ich abgebrochen. Versuche es bitte erneut oder frage nach dem Text darin.',
  'Sorry, that took too long on this phone, so I stopped. Please try again.':
    'Entschuldigung, das dauerte auf diesem Handy zu lange, deshalb habe ich abgebrochen. Versuche es bitte erneut.',
  'Sources · {n}': 'Quellen · {n}',
  Spreadsheet: 'Tabelle',
  'Stopped.': 'Gestoppt.',
  'Stops listening and asks what you said':
    'Beendet das Zuhören und fragt nach dem, was du gesagt hast',
  'Stops listening and sends what you said': 'Beendet das Zuhören und sendet, was du gesagt hast',
  'Stops listening and sends what you said. It waits until this answer is finished.':
    'Beendet das Zuhören und sendet, was du gesagt hast. Es wartet, bis diese Antwort fertig ist.',
  'Stops listening. Your words stay in the box to edit or send.':
    'Beendet das Zuhören. Deine Worte bleiben im Feld, zum Bearbeiten oder Senden.',
  'Stops the answer being written': 'Stoppt das Schreiben der Antwort',
  'Subject: {subject}': 'Betreff: {subject}',
  Talk: 'Sprechen',
  'Tap Send when done': 'Tippe auf Senden, wenn du fertig bist',
  'Tap the mic when done': 'Tippe auf das Mikrofon, wenn du fertig bist',
  'Tap to stop reading aloud. Long-press to select text':
    'Tippen, um das Vorlesen zu stoppen. Lange drücken, um Text auszuwählen',
  'Tap to talk, then tap Send. Or hold to talk and let go to send.':
    'Tippe zum Sprechen, dann auf Senden. Oder halte zum Sprechen und lasse zum Senden los.',
  'Tell the developer this picture is harmful or wrong':
    'Dem Entwickler melden, dass dieses Bild schädlich oder falsch ist',
  Text: 'Text',
  'That app is no longer waiting for the text. Copy it instead.':
    'Diese App wartet nicht mehr auf den Text. Kopiere ihn stattdessen.',
  "The AI didn't load. {reason}": 'Die KI wurde nicht geladen. {reason}',
  'The answer is in Sidekick on your phone.': 'Die Antwort ist in Sidekick auf deinem Handy.',
  'The photo that would be sent to Google Lens': 'Das Foto, das an Google Lens gesendet würde',
  'The picture, the video of it and what was written down about it are removed from this phone.':
    'Das Bild, das Video dazu und alles, was darüber notiert wurde, werden von diesem Handy entfernt.',
  'The question and its answer leave the chat and memory.':
    'Die Frage und ihre Antwort verschwinden aus dem Chat und dem Gedächtnis.',
  'The question and its answer leave the chat and memory. If the chat’s running summary held it, the summary is written again from what is left.':
    'Die Frage und ihre Antwort verschwinden aus dem Chat und dem Gedächtnis. Falls die laufende Zusammenfassung des Chats sie enthielt, wird sie aus dem Rest neu geschrieben.',
  'The video file is no longer on this phone, so it can’t be played here.':
    'Die Videodatei ist nicht mehr auf diesem Handy und kann hier nicht abgespielt werden.',
  "There isn't enough room on this phone. Free some space, then try again.":
    'Auf diesem Handy ist nicht genug Platz. Schaffe etwas Platz und versuche es erneut.',
  'Thought {n} s': '{n} s nachgedacht',
  'To ask me something, say {wake} first, or use the mic or the keyboard.':
    'Um mir etwas zu sagen, sage zuerst {wake} oder nutze das Mikrofon oder die Tastatur.',
  'To: {recipients}': 'An: {recipients}',
  Today: 'Heute',
  'Transcribing…': 'Wird transkribiert …',
  'Turning it into text on this phone… {pct}%. You can leave the app; it carries on.':
    'Wird auf diesem Handy in Text umgewandelt … {pct} %. Du kannst die App verlassen; es läuft weiter.',
  'Turning its speech into text on this phone… {pct}%. You can leave the app; it carries on.':
    'Die Sprache wird auf diesem Handy in Text umgewandelt … {pct} %. Du kannst die App verlassen; es läuft weiter.',
  'USB camera': 'USB-Kamera',
  'Version {i} of {n}': 'Version {i} von {n}',
  'Video still': 'Videostandbild',
  'Video · {name}': 'Video · {name}',
  'Voice chat ended: I heard nothing.': 'Sprach-Chat beendet: Ich habe nichts gehört.',
  'Voice {id}': 'Stimme {id}',
  'Waiting for internet: sends by itself': 'Wartet auf Internet: wird von selbst gesendet',
  'Watching. {cam}': 'Beobachtet. {cam}',
  'Web page': 'Webseite',
  'Web page · {name}': 'Webseite · {name}',
  'What is wrong with it?': 'Was stimmt damit nicht?',
  'Word document': 'Word-Dokument',
  Yesterday: 'Gestern',
  'Your note': 'Deine Notiz',
  Zip: 'Zip',
  'a video link': 'einen Videolink',
  'answered in {n} s': 'in {n} s beantwortet',
  'at {time}': 'um {time}',
  'just now': 'gerade eben',
  'low {temp}': 'Tiefst {temp}',
  'not saved': 'nicht gespeichert',
  'not sent': 'nicht gesendet',
  'yesterday at {time}': 'gestern um {time}',
  '{action} in {app}': '{action} in {app}',
  '{a} and {b}': '{a} und {b}',
  '{day} at {time}': '{day} um {time}',
  '{error} Close it with the ✕ to ask about something else.':
    '{error} Schließe es mit dem ✕, um etwas anderes zu fragen.',
  '{hours} {minutes} later': '{hours} {minutes} später',
  '{h} h later': '{h} Std. später',
  '{h} h {m} min later': '{h} Std. {m} Min. später',
  '{i} of {n} · {question}': '{i} von {n} · {question}',
  '{label} attached': '{label} angehängt',
  '{label}, available in a moment': '{label}, gleich verfügbar',
  '{label}. Hide the sources': '{label}. Quellen ausblenden',
  '{label}. Show the sources': '{label}. Quellen anzeigen',
  '{lens} camera': '{lens}-Kamera',
  '{n} files': '{n} Dateien',
  '{n} hours': '{n} Stunden',
  '{n} messages are waiting their turn.': '{n} Nachrichten warten.',
  '{n} messages, up to the latest.': '{n} Nachrichten, bis zur neuesten.',
  '{n} min ago': 'vor {n} Min.',
  '{n} min later': '{n} Min. später',
  '{n} minutes': '{n} Minuten',
  '{n} minutes ago': 'vor {n} Minuten',
  '{reason}. {cam}': '{reason}. {cam}',
  '{span} later': '{span} später',
  '{status} · {n} s': '{status} · {n} s',
  '{type} · {name}': '{type} · {name}',
  '{who}, {when}: {text}': '{who}, {when}: {text}',
  '…and {n} more': '… und {n} weitere',
  'Listening for “{phrase}”': 'Ich höre auf „{phrase}“',
  '24 more European languages heard and translated into English (0.5 GB on Wi-Fi).':
    '24 weitere europäische Sprachen werden gehört und ins Englische übersetzt (0,5 GB per WLAN).',
  '480p video (about 0.27 GB an hour) and fewer frames, for longer on one charge.':
    '480p-Video (etwa 0,27 GB pro Stunde) und weniger Bilder, für längere Laufzeit pro Ladung.',
  'A SearXNG address (https) used for online lookups; empty for none.':
    'Eine SearXNG-Adresse (https) für Online-Suchen; leer für keine.',
  'A Sidekick keyboard with a microphone: tap it and speak to type in any app (switched on in the phone’s keyboard settings).':
    'Eine Sidekick-Tastatur mit Mikrofon: Tippe darauf und sprich, um in jeder App zu schreiben (in den Tastatureinstellungen des Handys aktivieren).',
  'A card asks first each time Sidekick reads or uses another app or phone function; sending, sharing or deleting always asks, even when this is off.':
    'Eine Karte fragt jedes Mal zuerst, wenn Sidekick eine andere App oder Telefonfunktion liest oder nutzt; Senden, Teilen oder Löschen fragt immer, auch wenn dies aus ist.',
  'A light tick on send, cancel and when listening starts.':
    'Ein leichtes Tippen beim Senden, Abbrechen und wenn das Zuhören beginnt.',
  'A plugged-in USB camera or the phone camera.':
    'Eine angeschlossene USB-Kamera oder die Handykamera.',
  'A read-only copy of your contacts, for numbers and naming voices.':
    'Eine schreibgeschützte Kopie deiner Kontakte, für Nummern und zum Benennen von Stimmen.',
  'A searchable memory copy of events; asking about your calendar works without it.':
    'Eine durchsuchbare Gedächtniskopie der Termine; Fragen zu deinem Kalender funktionieren auch ohne sie.',
  'A shortcut with that name in the Shortcuts app':
    'Ein Kurzbefehl mit diesem Namen in der Kurzbefehle-App',
  'Add a folder (the folder picker opens) or remove one by name.':
    'Einen Ordner hinzufügen (die Ordnerauswahl öffnet sich) oder einen per Namen entfernen.',
  'Add a photo folder (the folder picker opens) or remove one by name.':
    'Einen Fotoordner hinzufügen (die Ordnerauswahl öffnet sich) oder einen per Namen entfernen.',
  'Add and change events': 'Termine hinzufügen und ändern',
  'Add files (the file picker opens) or remove one by name.':
    'Dateien hinzufügen (die Dateiauswahl öffnet sich) oder eine per Namen entfernen.',
  'Add the Ask Sidekick tile.': 'Die Kachel „Sidekick fragen“ hinzufügen.',
  'Add the Sidekick widget.': 'Das Sidekick-Widget hinzufügen.',
  'Add the place you are at now, or remove one by name.':
    'Den Ort hinzufügen, an dem du gerade bist, oder einen per Namen entfernen.',
  'After a 5 s countdown, at once, or ask first.': 'Nach 5 s Countdown, sofort oder erst fragen.',
  'After you tap the mic, stop listening when you pause for a few seconds.':
    'Nach dem Tippen auf das Mikrofon wird das Zuhören beendet, wenn du ein paar Sekunden pausierst.',
  'Alarms and timers': 'Wecker und Timer',
  'All memories, people, facts, photos, video, settings and models.':
    'Alle Erinnerungen, Personen, Fakten, Fotos, Videos, Einstellungen und Modelle.',
  'An encrypted backup file to keep, and restoring from one.':
    'Eine verschlüsselte Backup-Datei zum Aufbewahren und das Wiederherstellen daraus.',
  'An iPhone doesn’t let an app read the sound of another app or of a call, so I can’t subtitle what the phone is playing. Live captions can show what the microphone hears, so play it out loud next to the phone.':
    'Ein iPhone erlaubt einer App nicht, den Ton einer anderen App oder eines Anrufs zu lesen, daher kann ich nicht untertiteln, was das Handy abspielt. Live-Untertitel können zeigen, was das Mikrofon hört, spiele es also laut neben dem Handy ab.',
  'Android asks before Sidekick may read what the phone is playing. You said no, so subtitles are off. Tap Start to be asked again.':
    'Android fragt, bevor Sidekick lesen darf, was das Handy abspielt. Du hast Nein gesagt, daher sind die Untertitel aus. Tippe auf Starten, um erneut gefragt zu werden.',
  'Android gives the phone’s playing sound only to apps with the microphone permission. Allow the microphone for Sidekick, then tap Start.':
    'Android gibt den Ton des Handys nur Apps mit Mikrofonberechtigung. Erlaube Sidekick das Mikrofon und tippe dann auf Starten.',
  'Android only': 'Nur Android',
  'Android’s Alarms & reminders permission, so nothing runs late.':
    'Androids Berechtigung „Wecker & Erinnerungen“, damit nichts zu spät läuft.',
  'Answer about birthdays': 'Fragen zu Geburtstagen beantworten',
  'Answer about your steps, distance, sleep, heart rate and workouts from the phone’s health data.':
    'Antworten zu deinen Schritten, Strecken, Schlaf, Herzfrequenz und Workouts aus den Gesundheitsdaten des Handys.',
  'Answer about your steps, distance, sleep, heart rate and workouts from the phone’s health data. Read when you ask; nothing is stored or sent.':
    'Antworten zu deinen Schritten, Strecken, Schlaf, Herzfrequenz und Workouts aus den Gesundheitsdaten des Handys. Gelesen wird nur, wenn du fragst; nichts wird gespeichert oder gesendet.',
  'Answer from your calendar and add or change events after you confirm.':
    'Antworten aus deinem Kalender und Termine hinzufügen oder ändern, nachdem du bestätigt hast.',
  'Apple Health permission for each kind of data (asked the first time)':
    'Apple-Health-Berechtigung für jede Datenart (wird beim ersten Mal abgefragt)',
  'Apple Home didn’t give me your home. Allow Sidekick under Settings → Privacy & Security → HomeKit, and check the home is set up in the Home app.':
    'Apple Home hat mir dein Zuhause nicht gegeben. Erlaube Sidekick unter Einstellungen → Datenschutz & Sicherheit → HomeKit und prüfe, ob das Zuhause in der Home-App eingerichtet ist.',
  'Apple Home refused that.': 'Apple Home hat das abgelehnt.',
  'Ask me, allow, or Wi-Fi only.': 'Mich fragen, erlauben oder nur WLAN.',
  'Audio for listening back (about 7 MB an hour of speech).':
    'Audio zum Nachhören (etwa 7 MB pro Stunde Sprache).',
  'Back up to Google Drive': 'Auf Google Drive sichern',
  'Battery, storage and phone status': 'Akku, Speicher und Handystatus',
  'Battery, storage, memory, what is switched on (Bluetooth, Wi-Fi, sound, display), steps and screen time when you ask; read or copy the clipboard; ring the phone when you can’t find it.':
    'Akku, Speicher, Arbeitsspeicher, was eingeschaltet ist (Bluetooth, WLAN, Ton, Display), Schritte und Bildschirmzeit auf Nachfrage; die Zwischenablage lesen oder kopieren; das Handy klingeln lassen, wenn du es nicht findest.',
  'Calendar permission (asked the first time)':
    'Kalenderberechtigung (wird beim ersten Mal abgefragt)',
  'Call someone after you tap Call.': 'Jemanden anrufen, nachdem du auf Anrufen getippt hast.',
  'Call straight away (no dialler step)': 'Sofort anrufen (ohne Wähl-App-Schritt)',
  'Camera frames remembered each second.': 'Kamerabilder, die pro Sekunde gemerkt werden.',
  'Camera, headphone or phone microphone.': 'Kamera-, Kopfhörer- oder Handymikrofon.',
  'Captions need a newer version of the app.': 'Untertitel brauchen eine neuere Version der App.',
  'Save, change and delete contacts (you confirm each one)':
    'Kontakte speichern, ändern und löschen (du bestätigst jeden einzeln)',
  'Contacts permission (asked the first time)':
    'Kontaktberechtigung (wird beim ersten Mal abgefragt)',
  'Control playback': 'Wiedergabe steuern',
  'Copy all your data to a folder you choose.':
    'Alle deine Daten in einen Ordner deiner Wahl kopieren.',
  'Delete what Sidekick learned of how you sound; it learns it again from your next questions.':
    'Löschen, was Sidekick über deine Stimme gelernt hat; es lernt sie aus deinen nächsten Fragen neu.',
  'Delete what was read from your photos; it is read again, newest first.':
    'Löschen, was aus deinen Fotos gelesen wurde; es wird erneut gelesen, die neuesten zuerst.',
  'Do Not Disturb': 'Nicht stören',
  'Do Not Disturb access and "Modify system settings" (asked the first time)':
    'Zugriff auf „Nicht stören“ und „Systemeinstellungen ändern“ (wird beim ersten Mal abgefragt)',
  'Download better AI models on Wi-Fi while charging and switch automatically.':
    'Bessere KI-Modelle per WLAN während des Ladens herunterladen und automatisch wechseln.',
  'Email (Gmail)': 'E-Mail (Gmail)',
  Event: 'Termin',
  'Events you ask for: added after a 5 s countdown, at once, or ask first (messages, emails and calls always wait for your tap).':
    'Termine, um die du bittest: nach 5 s Countdown hinzugefügt, sofort oder erst nachgefragt (Nachrichten, E-Mails und Anrufe warten immer auf dein Tippen).',
  'Every remembered position and the town names on memories.':
    'Jede gemerkte Position und die Ortsnamen an den Erinnerungen.',
  'Everything from the last few minutes or hours, or from between two times.':
    'Alles aus den letzten Minuten oder Stunden oder zwischen zwei Zeitpunkten.',
  'Everything from the last hour.': 'Alles aus der letzten Stunde.',
  'Everything from today.': 'Alles von heute.',
  'Everything kept from notes, folders, calendar, contacts or notifications.':
    'Alles, was aus Notizen, Ordnern, Kalender, Kontakten oder Benachrichtigungen behalten wurde.',
  'Face ID or the iPhone’s passcode to open Sidekick.':
    'Face ID oder der Code des iPhones, um Sidekick zu öffnen.',
  'Face, fingerprint or the phone’s PIN to open Sidekick.':
    'Gesicht, Fingerabdruck oder die PIN des Handys, um Sidekick zu öffnen.',
  'Find my phone (rings for 30 s)': 'Mein Handy finden (klingelt 30 s)',
  'Find numbers and email addresses for the people you name, and change or delete a contact after you confirm.':
    'Nummern und E-Mail-Adressen der genannten Personen finden und einen Kontakt ändern oder löschen, nachdem du bestätigt hast.',
  'Find photos and screenshots by what they show and the words in them.':
    'Fotos und Screenshots nach dem finden, was sie zeigen, und nach den Wörtern darin.',
  'Frees 0.7 GB; pictures already made stay.':
    'Gibt 0,7 GB frei; bereits erstellte Bilder bleiben.',
  'Google Tasks': 'Google Tasks',
  'Google could not be reached. Check the internet and try again.':
    'Google war nicht erreichbar. Prüfe das Internet und versuche es erneut.',
  'Google does not recognise this build of Sidekick (its app name and signing key are not registered for Google sign-in), so it cannot connect. Builds from the store can.':
    'Google erkennt diese Version von Sidekick nicht (App-Name und Signaturschlüssel sind nicht für die Google-Anmeldung registriert), daher kann sie sich nicht verbinden. Versionen aus dem Store können das.',
  'Google sign-in failed, so it stays off.':
    'Die Google-Anmeldung ist fehlgeschlagen, daher bleibt sie aus.',
  'Google sign-in is not available on this phone.':
    'Die Google-Anmeldung ist auf diesem Handy nicht verfügbar.',
  'Google sign-in is not set up in this build.':
    'Die Google-Anmeldung ist in dieser Version nicht eingerichtet.',
  'Google sign-in was cancelled, so it stays off.':
    'Die Google-Anmeldung wurde abgebrochen, daher bleibt sie aus.',
  'Headphones or the phone speaker.': 'Kopfhörer oder der Lautsprecher des Handys.',
  Health: 'Gesundheit',
  'Health Connect, and its permission for each kind of data (asked the first time)':
    'Health Connect und dessen Berechtigung für jede Datenart (wird beim ersten Mal abgefragt)',
  'Higher reads small text better but answers more slowly.':
    'Höher liest kleinen Text besser, antwortet aber langsamer.',
  'How fast answers are spoken, 50% to 200%.':
    'Wie schnell Antworten gesprochen werden, 50 % bis 200 %.',
  'I couldn’t reach Apple Home. Open the Home app and check the home and its hub (Apple TV or HomePod) are online.':
    'Ich konnte Apple Home nicht erreichen. Öffne die Home-App und prüfe, ob das Zuhause und seine Zentrale (Apple TV oder HomePod) online sind.',
  'I couldn’t reach your Home Assistant box. Check that the phone is on your home Wi-Fi and the address in Settings → Connections → Smart home is right.':
    'Ich konnte deine Home-Assistant-Box nicht erreichen. Prüfe, ob das Handy im WLAN zu Hause ist und die Adresse unter Einstellungen → Verbindungen → Smart Home stimmt.',
  'In driving and walking mode, say who is calling and answer or decline when you say so.':
    'Im Fahr- und Gehmodus sagen, wer anruft, und annehmen oder ablehnen, wenn du es sagst.',
  'Keep photos you ask about, so later questions can look again.':
    'Fotos, zu denen du fragst, behalten, damit spätere Fragen sie erneut ansehen können.',
  'Keep the text of other apps’ notifications.':
    'Den Text der Benachrichtigungen anderer Apps behalten.',
  'Keep transcripts of what is said around you while listening.':
    'Transkripte dessen behalten, was um dich herum beim Zuhören gesagt wird.',
  'Keep your Sidekick to-dos and reminders in step with Google Tasks, both ways.':
    'Deine Sidekick-Aufgaben und Erinnerungen in beide Richtungen mit Google Tasks abgleichen.',
  'Keep your Sidekick to-dos and reminders in step with Google Tasks, both ways. Sends only the to-do titles, dates and done state.':
    'Deine Sidekick-Aufgaben und Erinnerungen in beide Richtungen mit Google Tasks abgleichen. Gesendet werden nur die Titel, Daten und der Erledigt-Status.',
  'Languages whose speech model is kept for interpreting.':
    'Sprachen, deren Sprachmodell zum Dolmetschen behalten wird.',
  'Lets Sidekick add, read, tick off, change and delete reminders in the iPhone’s Reminders app; asked the first time you need it.':
    'Erlaubt Sidekick, Erinnerungen in der Erinnerungen-App des iPhones hinzuzufügen, zu lesen, abzuhaken, zu ändern und zu löschen; wird beim ersten Mal abgefragt.',
  'Lets Sidekick change a contact’s number, email, name or company and delete a contact, each only after you confirm on a card; asked the first time you need it.':
    'Erlaubt Sidekick, Nummer, E-Mail, Namen oder Firma eines Kontakts zu ändern und einen Kontakt zu löschen, jeweils erst nach deiner Bestätigung auf einer Karte; wird beim ersten Mal abgefragt.',
  'Lets Sidekick change the screen brightness when you ask.':
    'Erlaubt Sidekick, die Bildschirmhelligkeit zu ändern, wenn du darum bittest.',
  'Lets Sidekick find and show your photos when you ask.':
    'Erlaubt Sidekick, deine Fotos zu finden und zu zeigen, wenn du darum bittest.',
  'Lets Sidekick find the number or email of a person you name.':
    'Erlaubt Sidekick, die Nummer oder E-Mail einer genannten Person zu finden.',
  'Lets Sidekick read and answer your messages and control music.':
    'Erlaubt Sidekick, deine Nachrichten zu lesen und zu beantworten und Musik zu steuern.',
  'Lets Sidekick read your calendar and change events after you confirm.':
    'Erlaubt Sidekick, deinen Kalender zu lesen und Termine zu ändern, nachdem du bestätigt hast.',
  'Lets Sidekick say where you are and what is near.':
    'Erlaubt Sidekick zu sagen, wo du bist und was in der Nähe ist.',
  'Lets Sidekick see how long each app was open, for screen time.':
    'Erlaubt Sidekick zu sehen, wie lange jede App geöffnet war, für die Bildschirmzeit.',
  'Lets Sidekick show reminders and answers that were waiting.':
    'Erlaubt Sidekick, wartende Erinnerungen und Antworten anzuzeigen.',
  'Lets Sidekick start a call itself, after you confirm on a card.':
    'Erlaubt Sidekick, einen Anruf selbst zu starten, nachdem du auf einer Karte bestätigt hast.',
  'Lets Sidekick switch Do Not Disturb on and off when you ask.':
    'Erlaubt Sidekick, „Nicht stören“ ein- und auszuschalten, wenn du darum bittest.',
  'Listen is on: it keeps what it usually keeps. These captions are not saved unless you tap Keep.':
    'Zuhören ist an: Es behält, was es üblicherweise behält. Diese Untertitel werden nur gespeichert, wenn du auf Aufbewahren tippst.',
  'Listening pauses every day between the start and end times.':
    'Das Zuhören pausiert jeden Tag zwischen der Start- und der Endzeit.',
  'Location track, named places and parking, kept on the phone.':
    'Standortverlauf, benannte Orte und Parkplatz, auf dem Handy gespeichert.',
  'Look things up on Wikipedia and DuckDuckGo (sends only the question).':
    'Dinge bei Wikipedia und DuckDuckGo nachschlagen (sendet nur die Frage).',
  'Look up contacts': 'Kontakte nachschlagen',
  'Make Sidekick the assistant this phone opens, in place of the built-in one.':
    'Sidekick zum Assistenten machen, den dieses Handy öffnet, anstelle des eingebauten.',
  'Maps and directions': 'Karten und Wegbeschreibungen',
  'Media & Apple Music (asked the first time)':
    'Medien & Apple Music (wird beim ersten Mal abgefragt)',
  'Media & Apple Music, for songs in your music library (asked the first time)':
    'Medien & Apple Music, für Songs in deiner Musikmediathek (wird beim ersten Mal abgefragt)',
  Messages: 'Nachrichten',
  'Microphone permission is needed for captions.':
    'Für Untertitel wird die Mikrofonberechtigung benötigt.',
  'Microphone permission is needed for captions. Android won’t ask again: allow it in the phone’s settings.':
    'Für Untertitel wird die Mikrofonberechtigung benötigt. Android fragt nicht noch einmal: Erlaube sie in den Einstellungen des Handys.',
  'Minutes away before the lock asks again.': 'Minuten Abwesenheit, bevor die Sperre erneut fragt.',
  'Motion & Fitness for steps (asked the first time)':
    'Bewegung & Fitness für Schritte (wird beim ersten Mal abgefragt)',
  'Music and media': 'Musik und Medien',
  'No photo reading on battery below this level.':
    'Kein Fotolesen im Akkubetrieb unter diesem Stand.',
  'Not possible on iPhone: Apple doesn’t allow it':
    'Auf dem iPhone nicht möglich: Apple erlaubt es nicht',
  'Notes of each conversation heard with Listen on.':
    'Notizen zu jedem Gespräch, das bei eingeschaltetem Zuhören gehört wurde.',
  'Notes you type for Sidekick to remember.':
    'Notizen, die du eingibst, damit Sidekick sie sich merkt.',
  'Nothing to subtitle.': 'Nichts zu untertiteln.',
  'Notification access for reading and replying':
    'Benachrichtigungszugriff zum Lesen und Antworten',
  'Older memories are deleted automatically.': 'Ältere Erinnerungen werden automatisch gelöscht.',
  'Only keep other people’s speech after they agree; Automatic follows the local law.':
    'Die Sprache anderer nur nach ihrer Zustimmung behalten; Automatisch folgt dem örtlichen Recht.',
  'Open Sidekick on screen, then try again.':
    'Öffne Sidekick auf dem Bildschirm und versuche es dann erneut.',
  'Open Wi-Fi, Bluetooth, data and airplane switches':
    'Schalter für WLAN, Bluetooth, Daten und Flugmodus öffnen',
  'Open apps by name': 'Apps nach Namen öffnen',
  'Open apps, torch, each volume, the ringer, Do Not Disturb, brightness, auto-rotate, the screen timeout, and "play X on Spotify".':
    'Apps, Taschenlampe, jede Lautstärke, den Klingelton, „Nicht stören“, Helligkeit, automatisches Drehen, die Bildschirmzeit und „spiele X auf Spotify“.',
  'Open apps, torch, each volume, the ringer, Do Not Disturb, brightness, auto-rotate, the screen timeout, and "play X on Spotify". Wi-Fi, Bluetooth, mobile data and airplane mode open their switch: Android doesn’t let apps flip them.':
    'Apps, Taschenlampe, jede Lautstärke, den Klingelton, „Nicht stören“, Helligkeit, automatisches Drehen, die Bildschirmzeit und „spiele X auf Spotify“. WLAN, Bluetooth, mobile Daten und Flugmodus öffnen ihren Schalter: Android lässt Apps sie nicht umlegen.',
  'Open directions': 'Route öffnen',
  'Open the common apps by name, the torch and the screen brightness, and "play X on Spotify" or "on YouTube": the app opens at the search, and a song from your music library plays at once. iPhone lets apps change nothing else of the phone or see which apps are installed; asked for another switch, Sidekick says where it is.':
    'Öffnet gängige Apps nach Namen, die Taschenlampe und die Bildschirmhelligkeit sowie „spiele X auf Spotify“ oder „auf YouTube“: Die App öffnet sich bei der Suche, und ein Song aus deiner Musikmediathek wird sofort abgespielt. Das iPhone erlaubt Apps nichts anderes am Handy und zeigt nicht, welche Apps installiert sind; bei einem anderen Schalter sagt Sidekick, wo er ist.',
  'Order a ride (Uber with the destination set; Bolt, Lyft, FREENOW open ready), navigate with Waze, and search YouTube, Spotify, Amazon, the Play Store, Maps or the web.':
    'Eine Fahrt bestellen (Uber mit gesetztem Ziel; Bolt, Lyft, FREENOW öffnen sich bereit), mit Waze navigieren und YouTube, Spotify, Amazon, den Play Store, Karten oder das Web durchsuchen.',
  'Order a ride (Uber with the destination set; Bolt, Lyft, FREENOW open ready), navigate with Waze, and search YouTube, Spotify, Amazon, the Play Store, Maps or the web. You finish in that app.':
    'Eine Fahrt bestellen (Uber mit gesetztem Ziel; Bolt, Lyft, FREENOW öffnen sich bereit), mit Waze navigieren und YouTube, Spotify, Amazon, den Play Store, Karten oder das Web durchsuchen. Du schließt in dieser App ab.',
  'Order a ride (Uber with the destination set; Lyft opens ready), navigate with Waze, and search YouTube, Spotify, Amazon, Maps or the web.':
    'Eine Fahrt bestellen (Uber mit gesetztem Ziel; Lyft öffnet sich bereit), mit Waze navigieren und YouTube, Spotify, Amazon, Karten oder das Web durchsuchen.',
  'Order a ride (Uber with the destination set; Lyft opens ready), navigate with Waze, and search YouTube, Spotify, Amazon, Maps or the web. You finish in that app.':
    'Eine Fahrt bestellen (Uber mit gesetztem Ziel; Lyft öffnet sich bereit), mit Waze navigieren und YouTube, Spotify, Amazon, Karten oder das Web durchsuchen. Du schließt in dieser App ab.',
  'Other apps': 'Andere Apps',
  'Phone controls': 'Handysteuerung',
  'Phone info': 'Handyinfo',
  'Phone permission for straight-away calls (asked the first time)':
    'Telefonberechtigung für sofortige Anrufe (wird beim ersten Mal abgefragt)',
  'Photos you take in Sidekick also go to the phone’s own photos.':
    'Fotos, die du in Sidekick machst, landen auch in den Fotos des Handys.',
  'Physical activity for steps and Usage access for screen time (asked the first time)':
    'Körperliche Aktivität für Schritte und Nutzungszugriff für die Bildschirmzeit (wird beim ersten Mal abgefragt)',
  'Pick which photos Sidekick may see (the phone’s own picker opens).':
    'Wähle, welche Fotos Sidekick sehen darf (die Auswahl des Handys öffnet sich).',
  "Play from your music library, and play, pause, skip and say what's playing in Apple's Music app.":
    'Aus deiner Musikmediathek abspielen sowie in Apples Musik-App abspielen, pausieren, überspringen und sagen, was läuft.',
  "Play from your music library, and play, pause, skip and say what's playing in Apple's Music app. Other apps can't be controlled on iPhone.":
    'Aus deiner Musikmediathek abspielen sowie in Apples Musik-App abspielen, pausieren, überspringen und sagen, was läuft. Andere Apps lassen sich auf dem iPhone nicht steuern.',
  'Play songs, albums and podcasts by name': 'Songs, Alben und Podcasts nach Namen abspielen',
  "Play, pause, skip, jump ahead or back, and tell you what's playing.":
    'Abspielen, pausieren, überspringen, vor- oder zurückspringen und sagen, was läuft.',
  'Propose to-dos, events and reminders from what is said (each waits for approval).':
    'Aufgaben, Termine und Erinnerungen aus dem Gesagten vorschlagen (jeder wartet auf Zustimmung).',
  'RSS or Atom feeds (https) read for news questions.':
    'RSS- oder Atom-Feeds (https) werden für Nachrichtenfragen gelesen.',
  'Read a message aloud and wait for yes before it sends.':
    'Eine Nachricht vorlesen und auf Ja warten, bevor sie gesendet wird.',
  'Read and copy the clipboard': 'Die Zwischenablage lesen und kopieren',
  'Read documents, spreadsheets and PDFs in folders and files you pick.':
    'Dokumente, Tabellen und PDFs in Ordnern und Dateien lesen, die du auswählst.',
  'Read health data when asked': 'Gesundheitsdaten auf Wunsch lesen',
  'Read my calendar': 'Meinen Kalender lesen',
  'Read new messages as they arrive.': 'Neue Nachrichten vorlesen, sobald sie ankommen.',
  'Read new messages when asked': 'Neue Nachrichten auf Wunsch lesen',
  'Read new photos a little at a time on battery too (off: only while charging).':
    'Neue Fotos auch im Akkubetrieb nach und nach lesen (aus: nur beim Laden).',
  'Read notifications when asked': 'Benachrichtigungen auf Wunsch lesen',
  'Read texts and send them directly (when Sidekick is your assistant)':
    'SMS lesen und direkt senden (wenn Sidekick dein Assistent ist)',
  'Read your notifications to you when you ask.':
    'Deine Benachrichtigungen vorlesen, wenn du darum bittest.',
  'Read your notifications to you when you ask. Nothing is kept unless you turn on the memory source.':
    'Deine Benachrichtigungen vorlesen, wenn du darum bittest. Nichts wird behalten, außer du schaltest die Gedächtnisquelle ein.',
  'Read, search and draft mail in your own mailbox (IMAP and SMTP); Android only.':
    'E-Mails in deinem eigenen Postfach lesen, durchsuchen und entwerfen (IMAP und SMTP); nur Android.',
  'Reads what this phone plays, on the phone; nothing is saved unless you tap Keep. Calls, and apps that block capture (most paid video and music apps), stay silent here. Use split screen to watch while you read.':
    'Liest, was dieses Handy abspielt, auf dem Handy; nichts wird gespeichert, außer du tippst auf Aufbewahren. Anrufe und Apps, die Aufnahmen blockieren (die meisten bezahlten Video- und Musik-Apps), bleiben hier stumm. Nutze den geteilten Bildschirm, um beim Lesen zuzusehen.',
  'Recent frames looked at for a question.': 'Zuletzt für eine Frage angesehene Bilder.',
  'Recommended for this phone, or a fixed model.':
    'Für dieses Handy empfohlen oder ein festes Modell.',
  Reminder: 'Erinnerung',
  'Reply from Sidekick (through the notification)':
    'Von Sidekick antworten (über die Benachrichtigung)',
  Rides: 'Fahrten',
  'Rolling camera video (about 0.5 GB an hour).':
    'Fortlaufendes Kameravideo (etwa 0,5 GB pro Stunde).',
  'Run my automations by name': 'Meine Automatisierungen nach Namen ausführen',
  'Run your own Tasker tasks by name.': 'Deine eigenen Tasker-Aufgaben nach Namen ausführen.',
  'Run your own shortcuts from the Shortcuts app by name.':
    'Deine eigenen Kurzbefehle aus der Kurzbefehle-App nach Namen ausführen.',
  'Say answers out loud.': 'Antworten laut aussprechen.',
  'Say what is about to be added and wait for yes.':
    'Sagen, was hinzugefügt werden soll, und auf Ja warten.',
  "Say what's playing": 'Sagen, was gerade läuft',
  'Screen brightness, rotation and timeout': 'Bildschirmhelligkeit, Drehung und Zeitlimit',
  'Screen time per app': 'Bildschirmzeit pro App',
  'Search and Waze': 'Suche und Waze',
  'Send emails from Sidekick': 'E-Mails von Sidekick senden',
  'Send emails you approve from your Gmail account.':
    'E-Mails, die du freigibst, von deinem Gmail-Konto senden.',
  'Send emails you approve from your Gmail account. Sidekick cannot read your mail.':
    'E-Mails, die du freigibst, von deinem Gmail-Konto senden. Sidekick kann deine E-Mails nicht lesen.',
  'Set alarms and timers': 'Wecker und Timer stellen',
  'Set alarms and timers in your Clock app.': 'Wecker und Timer in deiner Uhr-App stellen.',
  'Show what is said on the main screen while listening (display only).':
    'Beim Zuhören anzeigen, was gesagt wird, auf dem Hauptbildschirm (nur Anzeige).',
  'Shown here only. Nothing is saved unless you tap Keep.':
    'Nur hier angezeigt. Nichts wird gespeichert, außer du tippst auf Aufbewahren.',
  'Sign in with Google': 'Mit Google anmelden',
  'Sign in with Google the first time you send': 'Beim ersten Senden mit Google anmelden',
  'Small app fixes on Wi-Fi, without an App Store update.':
    'Kleine App-Korrekturen per WLAN, ohne App-Store-Update.',
  'Small app updates on Wi-Fi; off means the app never contacts Expo.':
    'Kleine App-Updates per WLAN; aus bedeutet, dass die App nie Expo kontaktiert.',
  'Space left free for the phone.': 'Speicherplatz, der für das Handy frei bleibt.',
  'Speech Recognition permission is needed for captions.':
    'Für Untertitel wird die Berechtigung für die Spracherkennung benötigt.',
  'Speech models are not downloaded yet.': 'Die Sprachmodelle sind noch nicht heruntergeladen.',
  'Spoken answers, read-back and bigger buttons when driving or walking.':
    'Gesprochene Antworten, Vorlesen und größere Tasten beim Fahren oder Gehen.',
  'Spoken answers, read-back and bigger buttons.':
    'Gesprochene Antworten, Vorlesen und größere Tasten.',
  'Start directions in your maps app.': 'Die Route in deiner Karten-App starten.',
  'Steps (from the phone’s step counter)': 'Schritte (vom Schrittzähler des Handys)',
  'Still frames from the camera.': 'Einzelbilder von der Kamera.',
  'Stop reading new photos and files for now.':
    'Das Lesen neuer Fotos und Dateien vorerst anhalten.',
  'Subtitles for playing audio need Android 10 or later.':
    'Untertitel für abgespieltes Audio benötigen Android 10 oder neuer.',
  'Subtitles for what the phone is playing need Android 10 or later. Live captions can show what the microphone hears instead.':
    'Untertitel für das, was das Handy abspielt, benötigen Android 10 oder neuer. Live-Untertitel können stattdessen zeigen, was das Mikrofon hört.',
  'Subtitles: {from} → {to}': 'Untertitel: {from} → {to}',
  'Subtitles: {name}': 'Untertitel: {name}',
  'Suggest saving facts about health, beliefs, sexuality, politics or money.':
    'Vorschlagen, Fakten zu Gesundheit, Glauben, Sexualität, Politik oder Geld zu speichern.',
  'Suggest the local language when you are in another country, and get it on Wi-Fi.':
    'Die Landessprache vorschlagen, wenn du in einem anderen Land bist, und sie per WLAN laden.',
  'Switch lights, heating and other devices through Apple Home (iPhone) or your own Home Assistant box on your Wi-Fi.':
    'Lichter, Heizung und andere Geräte über Apple Home (iPhone) oder deine eigene Home-Assistant-Box im WLAN schalten.',
  'Sync with Google Tasks': 'Mit Google Tasks synchronisieren',
  'Tasker, with Preferences → Misc → Allow External Access turned on':
    'Tasker, mit eingeschaltetem Einstellungen → Sonstiges → Externen Zugriff erlauben',
  'Tell me with a notification when a task finishes or needs me while Sidekick is not open.':
    'Mich per Benachrichtigung informieren, wenn eine Aufgabe fertig ist oder mich braucht, während Sidekick nicht geöffnet ist.',
  'That address answered, but not as Home Assistant. Check the address in Settings → Connections → Smart home.':
    'Diese Adresse hat geantwortet, aber nicht als Home Assistant. Prüfe die Adresse unter Einstellungen → Verbindungen → Smart Home.',
  'The address and access token of your Home Assistant box; entered on the Smart home page.':
    'Die Adresse und das Zugriffstoken deiner Home-Assistant-Box; eingegeben auf der Smart-Home-Seite.',
  'The language of the app’s text and of answers; Recommended follows the phone.':
    'Die Sprache der App-Texte und der Antworten; Empfohlen folgt dem Handy.',
  'The live camera keeps remembering with the screen off.':
    'Die Live-Kamera merkt sich weiter Dinge, auch bei ausgeschaltetem Bildschirm.',
  'The natural voice or the phone’s own voice.':
    'Die natürliche Stimme oder die eigene Stimme des Handys.',
  'The optional 0.7 GB model for making pictures; its terms are shown first.':
    'Das optionale 0,7-GB-Modell zum Erstellen von Bildern; seine Bedingungen werden zuerst angezeigt.',
  'The servers, user name and app password of your mailbox; entered on the Mail page.':
    'Die Server, der Benutzername und das App-Passwort deines Postfachs; eingegeben auf der Mail-Seite.',
  'The small pictures that stay after stills are deleted.':
    'Die kleinen Bilder, die bleiben, nachdem Einzelbilder gelöscht wurden.',
  'The {language} speech model isn’t on this phone yet. Open the interpreter for {language} once to download it, then come back.':
    'Das Sprachmodell für {language} ist noch nicht auf diesem Handy. Öffne den Dolmetscher für {language} einmal, um es herunterzuladen, und komm dann zurück.',
  'Things Sidekick does by itself; pause, resume or delete one by name.':
    'Dinge, die Sidekick selbst erledigt; eines nach Namen pausieren, fortsetzen oder löschen.',
  'Time each chip again on the next question and use the fastest.':
    'Jeden Chip bei der nächsten Frage erneut messen und den schnellsten verwenden.',
  'To-do': 'Aufgabe',
  Torch: 'Taschenlampe',
  'Use memories but save nothing until you leave it (or restart).':
    'Erinnerungen nutzen, aber nichts speichern, bis du es verlässt (oder neu startest).',
  'Volume and ringer': 'Lautstärke und Klingelton',
  'What you say to start a question.': 'Was du sagst, um eine Frage zu beginnen.',
  'WhatsApp, Messages, Telegram, Signal: read new messages, reply from the chat, start new conversations.':
    'WhatsApp, Nachrichten, Telegram, Signal: neue Nachrichten lesen, im Chat antworten, neue Unterhaltungen beginnen.',
  'When listening pauses (24-hour time).': 'Wann das Zuhören pausiert (24-Stunden-Zeit).',
  'When listening starts again (24-hour time).':
    'Wann das Zuhören wieder beginnt (24-Stunden-Zeit).',
  'Where new notes are kept: in Sidekick, or handed to a notes app on your phone.':
    'Wo neue Notizen gespeichert werden: in Sidekick oder an eine Notizen-App auf deinem Handy übergeben.',
  'Where new reminders and to-dos are kept: Sidekick’s own list, or the iPhone’s Reminders app.':
    'Wo neue Erinnerungen und Aufgaben gespeichert werden: in Sidekicks eigener Liste oder in der Erinnerungen-App des iPhones.',
  'Where the phone was while Sidekick was open, kept on the phone.':
    'Wo das Handy war, während Sidekick geöffnet war, auf dem Handy gespeichert.',
  'Which side of the phone films.': 'Welche Seite des Handys filmt.',
  'Who called and missed calls (when Sidekick is your assistant)':
    'Wer angerufen hat und verpasste Anrufe (wenn Sidekick dein Assistent ist)',
  'With other people: nothing around you is transcribed or kept.':
    'Mit anderen Menschen: Nichts um dich herum wird transkribiert oder behalten.',
  'Write new messages (opens the app ready to send)':
    'Neue Nachrichten schreiben (öffnet die App sendebereit)',
  'Write what each stored frame shows while idle, so later questions work.':
    'Im Leerlauf aufschreiben, was jedes gespeicherte Bild zeigt, damit spätere Fragen funktionieren.',
  'Your Home Assistant box refused that.': 'Deine Home-Assistant-Box hat das abgelehnt.',
  'Your Home Assistant box refused the access token. Make a new long-lived access token there and enter it in Settings → Connections → Smart home.':
    'Deine Home-Assistant-Box hat das Zugriffstoken abgelehnt. Erstelle dort ein neues langlebiges Zugriffstoken und gib es unter Einstellungen → Verbindungen → Smart Home ein.',
  'Your automations': 'Deine Automatisierungen',
  today: 'heute',
  tomorrow: 'morgen',
  yesterday: 'gestern',
  'Search the web': 'Im Web suchen',
  'Ask Sidekick about this page': 'Sidekick zu dieser Seite fragen',
  'Tap a result and I will read it for you.': 'Tippe auf ein Ergebnis, dann lese ich es für dich.',
  'Reading this page for your question…': 'Ich lese diese Seite für deine Frage…',
  'This page asks for a check. You can complete it here yourself, or close this window and carry on without the web answer.':
    'Diese Seite verlangt eine Prüfung. Du kannst sie hier selbst abschließen oder dieses Fenster schließen und ohne die Antwort aus dem Web weitermachen.',
  'This page asks for a check. Go back and open another result.':
    'Diese Seite verlangt eine Prüfung. Gehe zurück und öffne ein anderes Ergebnis.',
  'Your question about this page': 'Deine Frage zu dieser Seite',
  'Sidekick reads a page only when you tap this, on your phone.':
    'Sidekick liest eine Seite nur, wenn du hier tippst, auf deinem Handy.',
  'There is nothing to open.': 'Es gibt nichts zu öffnen.',
  'There is nothing to read on this page. Open another page.':
    'Auf dieser Seite gibt es nichts zu lesen. Öffne eine andere Seite.',
  'I could not read this page. Try again, or open another.':
    'Ich konnte diese Seite nicht lesen. Versuche es erneut oder öffne eine andere.',
  Back: 'Zurück',
  Forward: 'Vorwärts',
  Reload: 'Neu laden',
  Loading: 'Lädt',
  'Open in your browser': 'In deinem Browser öffnen',
  'Working hours': 'Arbeitszeiten',
  'Working hours start': 'Beginn der Arbeitszeiten',
  'Working hours end': 'Ende der Arbeitszeiten',
  'Free time in your calendar is looked for within these hours on weekdays.':
    'Freie Zeit im Kalender wird an Wochentagen innerhalb dieser Zeiten gesucht.',
  'When your working day starts (24-hour time).':
    'Wann dein Arbeitstag beginnt (24-Stunden-Format).',
  'When your working day ends (24-hour time).': 'Wann dein Arbeitstag endet (24-Stunden-Format).',
  'Call from {name}': 'Anruf von {name}',
  'Someone is calling': 'Jemand ruft an',
  'Say who’s calling': 'Sagen, wer anruft',
  'Says the caller’s name aloud when the phone rings, never during another call.':
    'Sagt den Namen des Anrufers laut, wenn das Telefon klingelt, nie während eines anderen Anrufs.',
  'Picture credit: {credit}. Opens its page': 'Bildnachweis: {credit}. Öffnet seine Seite',
  'Picture: {title}': 'Bild: {title}',
  'Pictures in answers': 'Bilder in Antworten',
  'Show the picture of the Wikipedia article an answer used, with its author and licence (Online lookup on; off saves data).':
    'Zeigt das Bild des Wikipedia-Artikels, den eine Antwort genutzt hat, mit Urheber und Lizenz (Online-Suche an; aus spart Daten).',
  'The live camera is off, so I can’t see anything right now. Tap the camera button to take a photo, or switch Seeing on in Context (top right), then ask again.':
    'Die Live-Kamera ist aus, daher kann ich gerade nichts sehen. Tippe auf die Kamerataste, um ein Foto zu machen, oder schalte oben rechts unter „Kontext“ die Option „Sehen“ ein und frag dann noch einmal.',
  'Switch Seeing on in Context (top right) to turn the camera on.':
    'Schalte oben rechts unter „Kontext“ die Option „Sehen“ ein, um die Kamera einzuschalten.',
  'Switch Seeing on in Context (top right) so I can see.':
    'Schalte oben rechts unter „Kontext“ die Option „Sehen“ ein, damit ich etwas sehen kann.',
  'On iPhone the live camera works while Sidekick is open: switch Seeing on in Context (top right), then ask what it sees or ask it to watch for something. iPhone apps can’t film in the background, so nothing is recorded while it is closed and there is no video; what the camera saw while open is kept as pictures in your memory (not while Off the record). A photo you take is kept if Remember photos is on.':
    'Auf dem iPhone funktioniert die Live-Kamera, solange Sidekick geöffnet ist: Schalte oben rechts unter „Kontext“ die Option „Sehen“ ein und frag dann, was sie sieht, oder lass sie auf etwas achten. iPhone-Apps können nicht im Hintergrund filmen, daher wird nichts aufgenommen, solange die App geschlossen ist, und es gibt kein Video; was die Kamera bei geöffneter App gesehen hat, bleibt als Bilder in deinem Gedächtnis (nicht bei „Vertraulich“). Ein Foto, das du machst, wird behalten, wenn „Fotos merken“ eingeschaltet ist.',
  'This iPhone has too little memory to watch with the camera while I answer. Ask what I see instead, with Seeing on in Context.':
    'Dieses iPhone hat zu wenig Speicher, um mit der Kamera auf etwas zu achten, während ich antworte. Frag stattdessen, was ich sehe, mit eingeschaltetem „Sehen“ unter „Kontext“.',
  'I won’t help find where a private person lives, or other private details about someone. I haven’t searched for it.':
    'Ich helfe nicht dabei herauszufinden, wo eine Privatperson wohnt, oder andere private Angaben über jemanden zu finden. Ich habe nicht danach gesucht.',
  'I couldn’t check that search, so I haven’t sent it. Please ask again.':
    'Ich konnte diese Suche nicht prüfen und habe sie deshalb nicht gesendet. Bitte frag noch einmal.',
  'That isn’t saved on this phone, and it isn’t something the web would have, so I haven’t searched for it.':
    'Das ist auf diesem Handy nicht gespeichert, und im Internet steht so etwas nicht. Deshalb habe ich nicht danach gesucht.',
  'Saved on this phone: “{note}”': 'Auf diesem Handy gespeichert: „{note}“',
  'I won’t search for that.': 'Danach suche ich nicht.',
  'For well-known people, I could answer with the Wikipedia download in Settings → Offline knowledge.':
    'Bei bekannten Personen könnte ich mit dem Wikipedia-Download unter Einstellungen → Offline-Wissen antworten.',
  '{name} is in your contacts, with no address saved.':
    '{name} ist in deinen Kontakten, aber ohne gespeicherte Adresse.',
  'It won’t go back by itself at {time}. Switch it back yourself, or ask me for a reminder.':
    'Um {time} wird das nicht von selbst zurückgestellt. Stell es selbst zurück oder bitte mich um eine Erinnerung.',
  'Your phone hides what some notifications say from me ({apps}). Open the app to read them.':
    'Dein Telefon verbirgt vor mir, was in einigen Benachrichtigungen steht ({apps}). Öffne die App, um sie zu lesen.',
  'every day': 'jeden Tag',
  'Monday to Friday': 'Montag bis Freitag',
  'every month': 'jeden Monat',
  'every year': 'jedes Jahr',
  'every month on day {n}': 'jeden Monat am {n}.',
  'every week: {day}': 'jede Woche: {day}',
  'first {when}': 'zuerst {when}',
  'Sends {when}': 'Wird gesendet: {when}',
  'Set up this routine?': 'Diese Routine einrichten?',
  'until {when}': 'bis {when}',
  '(or its last day)': '(oder am letzten Tag)',
  'no day or time, so I won’t remind you':
    'kein Tag und keine Uhrzeit, also erinnere ich dich nicht',
  'This version of Sidekick can’t see your call history.':
    'Diese Version von Sidekick kann deine Anrufliste nicht sehen.',
  'With notification access, under Settings → Connections → Notifications, I can read out missed-call notifications. Your Phone app has the full list.':
    'Mit Benachrichtigungszugriff (Einstellungen → Verbindungen → Benachrichtigungen) kann ich Benachrichtigungen über verpasste Anrufe vorlesen. Die vollständige Liste steht in deiner Telefon-App.',
  'I see no notification from your phone app that answers this. Your Phone app has the full list.':
    'Ich sehe keine Benachrichtigung deiner Telefon-App, die das beantwortet. Die vollständige Liste steht in deiner Telefon-App.',
  'Your phone app’s notifications show:': 'Die Benachrichtigungen deiner Telefon-App zeigen:',
  'This version of Sidekick can’t see your call history, so I can’t tell who rang last. Tell me who to call.':
    'Diese Version von Sidekick kann deine Anrufliste nicht sehen, deshalb weiß ich nicht, wer zuletzt angerufen hat. Sag mir, wen ich anrufen soll.',
  'Sidekick can get things wrong. Check anything important.':
    'Sidekick kann sich irren. Prüfe alles Wichtige nach.',
};

export default table;
