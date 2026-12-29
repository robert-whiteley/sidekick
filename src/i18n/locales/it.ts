/** Italian. English text → its translation; see ../index.ts. Kept in the order of the English text. */
const table: Record<string, string> = {
  'Here is the picture.': 'Ecco l’immagine.',
  'No alarm is set.': 'Non è impostata nessuna sveglia.',
  'The download has stalled. Sidekick keeps trying.':
    'Il download si è bloccato. Sidekick continua a provare.',
  'To set one, say the time.': 'Per impostarne una, di’ l’ora.',
  'I didn’t do that: nothing was set, sent or changed. Try saying it another way.':
    'Non l’ho fatto: niente è stato impostato, inviato o modificato. Prova a dirlo in un altro modo.',
  'Nothing was set, sent or changed.': 'Niente è stato impostato, inviato o modificato.',
  'About the answer before:': 'Sulla risposta precedente:',
  'Correction: your camera’s memory has pictures, and I didn’t look at them for this answer. Ask what the camera saw and I will.':
    'Correzione: la memoria della fotocamera contiene immagini e non le ho guardate per questa risposta. Chiedi cosa ha visto la fotocamera e le guarderò.',
  'Correction: I didn’t do that. Nothing was set, sent or changed.':
    'Correzione: non l’ho fatto. Niente è stato impostato, inviato o modificato.',
  '1. Here, send a backup straight to the new phone with Quick Share, AirDrop or a cable. Sidekick uploads nothing; the file only goes online if you pick an online app.':
    '1. Qui, invia un backup direttamente al nuovo telefono con Quick Share, AirDrop o un cavo. Sidekick non carica nulla; il file va online solo se scegli un’app online.',
  '2. On the new phone, install Sidekick and finish its set-up.':
    '2. Sul nuovo telefono, installa Sidekick e completa la configurazione.',
  '3. There, save the received file to Files, use “Restore from a file” below, and type your passphrase. It works between Android and iPhone.':
    '3. Lì, salva il file ricevuto in File, usa «Ripristina da un file» qui sotto e digita la passphrase. Funziona tra Android e iPhone.',
  '3. There, share the received file to Sidekick, or use “Restore from a file” below, and type your passphrase. It works between Android and iPhone.':
    '3. Lì, condividi il file ricevuto con Sidekick, oppure usa «Ripristina da un file» qui sotto, e digita la passphrase. Funziona tra Android e iPhone.',
  'A backup is one encrypted file with your chat, memories, people and their voices, facts, notes, reminders, routines, settings, photos and audio. Messages waiting to send are in it too: after a restore each one is a draft, sent only if you tap Send. It needs no account.':
    'Un backup è un unico file cifrato con la chat, i ricordi, le persone e le loro voci, i fatti, le note, i promemoria, le routine, le impostazioni, le foto e l’audio. Ci sono anche i messaggi in attesa di invio: dopo il ripristino ognuno è una bozza, inviata solo se tocchi Invia. Non serve un account.',
  'The export is not encrypted. Voiceprints, passwords, keys and sign-ins are not in it.':
    'L’esportazione non è cifrata. Non contiene impronte vocali, password, chiavi né accessi agli account.',
  'Google Drive backup waits until you set a passphrase. Nothing is uploaded without one.':
    'Il backup su Google Drive aspetta che tu imposti una passphrase. Senza, non viene caricato nulla.',
  'Delete the older backups that are not encrypted?': 'Eliminare i backup più vecchi non cifrati?',
  'They are deleted from your Google Drive for good. The app can’t restore them; on a computer they can still be opened and read.':
    'Vengono eliminati per sempre dal tuo Google Drive. L’app non può ripristinarli; su un computer si possono ancora aprire e leggere.',
  'Deleted from Google Drive.': 'Eliminati da Google Drive.',
  'Not all of them could be deleted. Try again, or delete them in Drive.':
    'Non è stato possibile eliminarli tutti. Riprova, oppure eliminali in Drive.',
  'A backup needs a passphrase: only encrypted backups go to Google Drive. Until you set one, nothing is uploaded.':
    'Un backup richiede una passphrase: su Google Drive vanno solo backup cifrati. Finché non la imposti, non viene caricato nulla.',
  'Write the passphrase down. If you forget it, nobody can recover it and the backups can’t be opened.':
    'Scrivi la passphrase da qualche parte. Se la dimentichi, nessuno può recuperarla e i backup non si potranno aprire.',
  'Set a passphrase': 'Imposta una passphrase',
  'Backups from before are still in your Google Drive, not encrypted. They stay there unless you delete them.':
    'I backup di prima sono ancora nel tuo Google Drive, non cifrati. Restano lì se non li elimini.',
  'Delete the older backups': 'Elimina i backup più vecchi',
  'An encrypted backup of everything, to your Google Drive.':
    'Un backup cifrato di tutto sul tuo Google Drive.',
  'Save an encrypted backup to your Google Drive, under a passphrase you choose. Sidekick can only see the backup files it made.':
    'Salva un backup cifrato nel tuo Google Drive, con una passphrase scelta da te. Sidekick vede solo i file di backup che ha creato.',
  'Save an encrypted backup to your Google Drive, under a passphrase you choose.':
    'Salva un backup cifrato nel tuo Google Drive, con una passphrase scelta da te.',
  'This was waiting to send when your backup was made. It has not been sent.':
    'Questo messaggio era in attesa di invio quando è stato fatto il backup. Non è stato inviato.',
  'A passphrase is set. It is kept in this phone’s secure keystore so backups can be made without typing it; a restore always asks for it.':
    'Una passphrase è impostata. È conservata nell’archivio sicuro di questo telefono, così i backup si fanno senza digitarla; il ripristino la chiede sempre.',
  'AI model': 'Modello IA',
  About: 'Informazioni',
  'About Sidekick': 'Informazioni su Sidekick',
  'About them': 'Su questa persona',
  'About you': 'Su di te',
  'Add a routine': 'Aggiungi una routine',
  'Adding calendar events': 'Aggiunta di eventi al calendario',
  Advanced: 'Avanzate',
  'Alarms and timers: Set alarms and timers': 'Sveglie e timer: Imposta sveglie e timer',
  'Also save photos I take to the phone’s gallery':
    'Salva le foto che scatto anche nella galleria del telefono',
  'Always allow for this': 'Consenti sempre per questo',
  'Always allowed': 'Sempre consentito',
  'Read without a card each time. Remove one to be asked again.':
    'Letto senza scheda ogni volta. Rimuovine uno per essere interpellato di nuovo.',
  'Ask again before reading {source}': 'Chiedi di nuovo prima di leggere {source}',
  'Always keep free for the phone': 'Lascia sempre libero per il telefono',
  'Answer calls by voice': 'Rispondi alle chiamate con la voce',
  'App lock': 'Blocco app',
  'App lock asks again': 'Il blocco app chiede di nuovo',
  'Apps Sidekick can use': 'App che Sidekick può usare',
  'Ask Sidekick': 'Chiedi a Sidekick',
  'Ask about it': 'Chiedi a riguardo',
  'Ask about “{subject}”': 'Chiedi di «{subject}»',
  'Asked of them': 'Cosa è stato chiesto loro',
  Assistant: 'Assistente',
  'At least {count} characters; several words are best. Write it down: without it a backup can’t be opened, and nobody can reset it.':
    'Almeno {count} caratteri; più parole sono la scelta migliore. Scrivila da qualche parte: senza di essa un backup non si apre e nessuno può reimpostarla.',
  'Attach a file': 'Allega un file',
  'Auto-pause': 'Pausa automatica',
  'Back up': 'Esegui backup',
  'Back up to Google Drive now': 'Esegui ora il backup su Google Drive',
  Backup: 'Backup',
  'Backup and restore': 'Backup e ripristino',
  'Better models': 'Modelli migliori',
  Calendar: 'Calendario',
  'Calendar permission': 'Autorizzazione calendario',
  'Calendar: Add and change events': 'Calendario: Aggiungi e modifica eventi',
  'Calendar: Read my calendar': 'Calendario: Leggi il mio calendario',
  Camera: 'Fotocamera',
  'Camera & audio': 'Fotocamera e audio',
  'Camera memory': 'Memoria della fotocamera',
  Cancel: 'Annulla',
  'Change passphrase': 'Cambia passphrase',
  'Choose a folder for the backup…': 'Scegli una cartella per il backup…',
  'Choose a model': 'Scegli un modello',
  'Choose the backup file…': 'Scegli il file di backup…',
  'Choose which photos': 'Scegli quali foto',
  'Close camera': 'Chiudi la fotocamera',
  'Close the answer': 'Chiudi la risposta',
  'Collecting your data…': 'Raccolta dei tuoi dati…',
  Connection: 'Connessione',
  Connections: 'Connessioni',
  'Consent mode': 'Modalità di consenso',
  Contacts: 'Contatti',
  'Contacts permission': 'Autorizzazione contatti',
  'Contacts: Answer about birthdays': 'Contatti: Rispondi sui compleanni',
  'Contacts: Save, change and delete contacts (you confirm each one)':
    'Contatti: Salva, modifica ed elimina contatti (confermi ognuno)',
  'Contacts: Look up contacts': 'Contatti: Cerca contatti',
  'Conversation notes': 'Note di conversazione',
  'Delete everything': 'Elimina tutto',
  'Delete location history': 'Elimina la cronologia delle posizioni',
  'Delete one source': 'Elimina una fonte',
  'Delete the last hour': 'Elimina l’ultima ora',
  'Delete the picture model': 'Elimina il modello di immagini',
  'Delete today': 'Elimina oggi',
  'Describe camera frames': 'Descrivi i fotogrammi della fotocamera',
  'Do Not Disturb access': 'Accesso a Non disturbare',
  Download: 'Scarica',
  'Download the picture model': 'Scarica il modello di immagini',
  Downloaded: 'Scaricato',
  'Downloading from Google Drive…': 'Download da Google Drive…',
  Downloads: 'Download',
  'Draft text': 'Testo della bozza',
  'Draw pictures on this phone.': 'Disegna immagini su questo telefono.',
  'Driving and walking mode': 'Modalità guida e camminata',
  'Email (Gmail): Send emails from Sidekick': 'Email (Gmail): Invia email da Sidekick',
  'Encrypting… keep Sidekick open.': 'Cifratura… tieni Sidekick aperto.',
  'Exact reminder and routine times': 'Orari esatti di promemoria e routine',
  'Export everything': 'Esporta tutto',
  Feedback: 'Feedback',
  'Folders and files': 'Cartelle e file',
  Forecast: 'Previsione',
  'Forget my voice': 'Dimentica la mia voce',
  'Forget passphrase on this phone': 'Dimentica la passphrase su questo telefono',
  'Frames per question': 'Fotogrammi per domanda',
  'Frames per second': 'Fotogrammi al secondo',
  'Get quick fixes': 'Ricevi correzioni rapide',
  'Google Drive backup': 'Backup su Google Drive',
  'Google Drive backup: Back up to Google Drive':
    'Backup su Google Drive: Esegui il backup su Google Drive',
  'Google Tasks: Sync with Google Tasks': 'Google Tasks: Sincronizza con Google Tasks',
  'Got it': 'Ho capito',
  'Hands-free': 'Mani libere',
  'Health: Read health data when asked': 'Salute: Leggi i dati sulla salute quando richiesto',
  'Home-screen widget': 'Widget della schermata Home',
  'How Sidekick talks, listens and answers.': 'Come Sidekick parla, ascolta e risponde.',
  'Image detail': 'Dettaglio immagine',
  'Inputs and outputs': 'Ingressi e uscite',
  'Instructions only': 'Solo istruzioni',
  'Interpreter languages': 'Lingue dell’interprete',
  Keep: 'Conserva',
  'Keep camera stills for': 'Conserva i fotogrammi della fotocamera per',
  'Keep conversation audio for': 'Conserva l’audio delle conversazioni per',
  'Low-power camera': 'Fotocamera a basso consumo',
  'Keep filming when the phone is locked': 'Continua a filmare a telefono bloccato',
  'Keep memories for': 'Conserva i ricordi per',
  'Keep periods': 'Periodi di conservazione',
  'Keep video for': 'Conserva il video per',
  Language: 'Lingua',
  Languages: 'Lingue',
  'Offline knowledge': 'Conoscenza offline',
  'Wikipedia, travel guides, a dictionary and places on this phone, for answers without internet.':
    'Wikipedia, guide di viaggio, un dizionario e luoghi su questo telefono, per risposte senza internet.',
  'Language packs': 'Pacchetti lingua',
  'Language packs when travelling': 'Pacchetti lingua in viaggio',
  'Languages Sidekick can speak and hear without internet.':
    'Lingue che Sidekick può parlare e capire senza internet.',
  'Languages your iPhone can speak and hear without internet.':
    'Lingue che il tuo iPhone può parlare e capire senza internet.',
  'When you travel': 'Quando viaggi',
  'Large downloads on mobile data': 'Download grandi con dati mobili',
  Licences: 'Licenze',
  'Live camera on. Tap to stop.': 'Fotocamera dal vivo attiva. Tocca per fermare.',
  'Live conversation notes': 'Note di conversazione dal vivo',
  Location: 'Posizione',
  'Looking in Google Drive…': 'Ricerca in Google Drive…',
  'Lowest battery for reading': 'Batteria minima per la lettura',
  'Make pictures': 'Crea immagini',
  'Maps and directions: Open directions': 'Mappe e indicazioni: Apri le indicazioni',
  'Measure the AI chip again': 'Misura di nuovo il chip IA',
  Memory: 'Memoria',
  'Messages: Read new messages when asked': 'Messaggi: Leggi i nuovi messaggi quando richiesto',
  'Messages: Read texts and send them directly (when Sidekick is your assistant)':
    'Messaggi: Leggi gli SMS e inviali direttamente (quando Sidekick è il tuo assistente)',
  'Messages: Reply from Sidekick (through the notification)':
    'Messaggi: Rispondi da Sidekick (tramite la notifica)',
  'Messages: Write new messages (opens the app ready to send)':
    'Messaggi: Scrivi nuovi messaggi (apre l’app pronta all’invio)',
  Microphone: 'Microfono',
  Model: 'Modello',
  'Modify system settings': 'Modifica le impostazioni di sistema',
  'Move to a new phone': 'Passa a un nuovo telefono',
  'Music and media: Control playback': 'Musica e contenuti multimediali: Controlla la riproduzione',
  "Music and media: Say what's playing":
    'Musica e contenuti multimediali: Di’ cosa è in riproduzione',
  'Mute this answer': 'Silenzia questa risposta',
  Name: 'Nome',
  'News feeds': 'Feed di notizie',
  'Next version': 'Versione successiva',
  'No encrypted backups in Google Drive yet. Backups made before a passphrase was set can’t be restored in the app.':
    'Ancora nessun backup cifrato in Google Drive. I backup fatti prima di impostare la passphrase non si possono ripristinare nell’app.',
  'Not in it: the AI models (they download again), video, sign-ins, the location history and the places you named (a memory still says where it was made), and the folders you picked for Phone search (pick them again after a restore).':
    'Non inclusi: i modelli IA (si scaricano di nuovo), il video, gli accessi agli account, la cronologia delle posizioni e i luoghi a cui hai dato un nome (un ricordo dice ancora dove è stato creato), e le cartelle scelte per la ricerca nel telefono (sceglile di nuovo dopo il ripristino).',
  'Not now': 'Non ora',
  'Not on iPhone yet.': 'Non ancora su iPhone.',
  Note: 'Nota',
  Notes: 'Note',
  'Notes and recaps': 'Note e riepiloghi',
  'Notification access': 'Accesso alle notifiche',
  Notifications: 'Notifiche',
  'Notifications: Read notifications when asked': 'Notifiche: Leggi le notifiche quando richiesto',
  'Off the record': 'Riservato',
  'On this phone': 'Su questo telefono',
  'Online lookup': 'Ricerca online',
  'Open chat': 'Apri la chat',
  'Opening and checking the backup…': 'Apertura e controllo del backup…',
  'Other apps: Rides': 'Altre app: Corse',
  'Other apps: Search and Waze': 'Altre app: Ricerca e Waze',
  Passphrase: 'Passphrase',
  'Passphrase again': 'Passphrase di nuovo',
  'Passphrase of this backup': 'Passphrase di questo backup',
  'Passphrase set. Write it down somewhere safe.':
    'Passphrase impostata. Scrivila in un posto sicuro.',
  'Pause reading': 'Metti in pausa la lettura',
  People: 'Persone',
  'Permission to change contacts': 'Autorizzazione a modificare i contatti',
  Person: 'Persona',
  'Phone assistant': 'Assistente del telefono',
  'Phone calls: Call straight away (no dialler step)':
    'Telefonate: Chiama subito (senza passare dal tastierino)',
  'Phone calls: Who called and missed calls (when Sidekick is your assistant)':
    'Telefonate: Chi ha chiamato e chiamate perse (quando Sidekick è il tuo assistente)',
  'Phone camera': 'Fotocamera del telefono',
  'Phone controls: Do Not Disturb': 'Controlli del telefono: Non disturbare',
  'Phone controls: Open Wi-Fi, Bluetooth, data and airplane switches':
    'Controlli del telefono: Apri gli interruttori di Wi-Fi, Bluetooth, dati e modalità aereo',
  'Phone controls: Open apps by name': 'Controlli del telefono: Apri le app per nome',
  'Phone controls: Play songs, albums and podcasts by name':
    'Controlli del telefono: Riproduci brani, album e podcast per nome',
  'Phone controls: Screen brightness, rotation and timeout':
    'Controlli del telefono: Luminosità dello schermo, rotazione e timeout',
  'Phone controls: Torch': 'Controlli del telefono: Torcia',
  'Phone controls: Volume and ringer': 'Controlli del telefono: Volume e suoneria',
  'Phone features': 'Funzioni del telefono',
  'Phone info: Battery, storage and phone status':
    'Info sul telefono: Batteria, spazio e stato del telefono',
  'Phone info: Find my phone (rings for 30 s)':
    'Info sul telefono: Trova il mio telefono (squilla per 30 s)',
  'Phone info: Read and copy the clipboard': 'Info sul telefono: Leggi e copia gli appunti',
  'Phone info: Screen time per app': 'Info sul telefono: Tempo di utilizzo per app',
  'Phone info: Steps (from the phone’s step counter)':
    'Info sul telefono: Passi (dal contapassi del telefono)',
  'Phone search': 'Ricerca nel telefono',
  Photo: 'Foto',
  'Photo folders': 'Cartelle di foto',
  Photos: 'Foto',
  'Photos you ask about.': 'Le foto su cui fai domande.',
  'Photos, folders and files Sidekick may search.':
    'Foto, cartelle e file in cui Sidekick può cercare.',
  'Pick a part': 'Scegli una parte',
  'Picked files': 'File scelti',
  'Picked folders': 'Cartelle scelte',
  'Places where listening pauses': 'Luoghi in cui l’ascolto va in pausa',
  'Previous version': 'Versione precedente',
  Privacy: 'Privacy',
  'Privacy policy': 'Informativa sulla privacy',
  'Quick Settings tile': 'Riquadro Impostazioni rapide',
  'Quick ways to ask': 'Modi rapidi per chiedere',
  'Quiet hours': 'Ore di silenzio',
  'Quiet hours end': 'Fine delle ore di silenzio',
  'Quiet hours start': 'Inizio delle ore di silenzio',
  'Read aloud': 'Leggi ad alta voce',
  'Read back before sending': 'Rileggi prima di inviare',
  'Read new messages aloud': 'Leggi ad alta voce i nuovi messaggi',
  'Read photos on battery': 'Leggi le foto a batteria',
  Reading: 'Lettura',
  'Recent conversations': 'Conversazioni recenti',
  Recommended: 'Consigliato',
  'Remember conversations': 'Ricorda le conversazioni',
  'Remember photos': 'Ricorda le foto',
  'Remember where I was': 'Ricorda dove sono stato',
  Reminders: 'Promemoria',
  'Reminders permission': 'Autorizzazione promemoria',
  'Remove screenshot': 'Rimuovi lo screenshot',
  'Remove the photo index': 'Rimuovi l’indice delle foto',
  'Replace in the app': 'Sostituisci nell’app',
  'Replace what is on this phone?': 'Sostituire ciò che c’è su questo telefono?',
  Reset: 'Reimposta',
  Restore: 'Ripristina',
  'Restore from Google Drive': 'Ripristina da Google Drive',
  'Restore from a file': 'Ripristina da un file',
  'Restore this backup': 'Ripristina questo backup',
  'Restored {rows} items and {files} files. Restarting Sidekick…':
    'Ripristinati {rows} elementi e {files} file. Riavvio di Sidekick…',
  'Restored {rows} items and 1 file. Restarting Sidekick…':
    'Ripristinati {rows} elementi e 1 file. Riavvio di Sidekick…',
  'Restored. Close Sidekick and open it again to see your data.':
    'Ripristinato. Chiudi Sidekick e riaprilo per vedere i tuoi dati.',
  'Restoring replaces the chat, memories, people, notes, reminders and settings Sidekick holds on this phone with the backup. This can’t be undone.':
    'Il ripristino sostituisce la chat, i ricordi, le persone, le note, i promemoria e le impostazioni che Sidekick tiene su questo telefono con quelli del backup. Non si può annullare.',
  'Restoring replaces what Sidekick holds on this phone with the backup, then restarts Sidekick. Backups from an older version of the app can be restored.':
    'Il ripristino sostituisce ciò che Sidekick tiene su questo telefono con il backup, poi riavvia Sidekick. I backup di una versione precedente dell’app si possono ripristinare.',
  'Restoring…': 'Ripristino…',
  Retry: 'Riprova',
  Routines: 'Routine',
  Save: 'Salva',
  'Save a backup file': 'Salva un file di backup',
  'Save sheet': 'Salva il foglio',
  Saved: 'Salvato',
  'Screenshot. Drag a box over the part to ask about.':
    'Screenshot. Trascina un riquadro sulla parte su cui chiedere.',
  'Scroll to the latest message': 'Vai all’ultimo messaggio',
  'Search folders I choose': 'Cerca nelle cartelle che scelgo',
  'Search my photos': 'Cerca nelle mie foto',
  Send: 'Invia',
  'Send a backup to another phone': 'Invia un backup a un altro telefono',
  Sending: 'Invio',
  'Set a passphrase first.': 'Imposta prima una passphrase.',
  'Set passphrase': 'Imposta passphrase',
  Settings: 'Impostazioni',
  Share: 'Condividi',
  'Show conversation': 'Mostra la conversazione',
  Sidekick: 'Sidekick',
  'Smart home': 'Casa intelligente',
  'Smart home connection': 'Connessione alla casa intelligente',
  Mail: 'Posta',
  'Mail connection': 'Connessione della posta',
  Sound: 'Suono',
  'Speak answers': 'Pronuncia le risposte',
  'Speech speed': 'Velocità della voce',
  Speed: 'Velocità',
  'Speed test': 'Test di velocità',
  Stop: 'Ferma',
  'Stop asking about this': 'Smetti di chiedere a riguardo',
  'Stop dictating': 'Ferma la dettatura',
  'Stop listening by itself when I pause': 'Smetti di ascoltare da solo quando faccio una pausa',
  'Spoken answers off. Tap to turn on.': 'Risposte vocali disattivate. Tocca per attivarle.',
  'Spoken answers on. Tap to mute.': 'Risposte vocali attivate. Tocca per silenziare.',
  'Stop speaking and mute answers': 'Interrompi la voce e silenzia le risposte',
  'Show the whole answer': 'Mostra tutta la risposta',
  'Stop reading aloud': 'Ferma la lettura ad alta voce',
  Storage: 'Spazio',
  'Suggest follow-ups': 'Suggerisci seguiti',
  'Suggest private facts': 'Suggerisci fatti privati',
  'Take photo': 'Scatta una foto',
  'Technical options most people never need.': 'Opzioni tecniche che quasi nessuno deve toccare.',
  Terms: 'Termini',
  'That passphrase doesn’t open this backup. Check it and try again.':
    'Questa passphrase non apre il backup. Controllala e riprova.',
  'The backup file is damaged or incomplete. Nothing was changed.':
    'Il file di backup è danneggiato o incompleto. Non è stato modificato nulla.',
  'The passphrase was removed from this phone. Earlier backups still need it.':
    'La passphrase è stata rimossa da questo telefono. I backup precedenti ne hanno ancora bisogno.',
  'The phone couldn’t read or write the file. Nothing was changed.':
    'Il telefono non è riuscito a leggere o scrivere il file. Non è stato modificato nulla.',
  'The phone’s apps Sidekick can use for you.':
    'Le app del telefono che Sidekick può usare per te.',
  'The two don’t match yet.': 'Le due non coincidono ancora.',
  'There is not enough free storage on the phone for this.':
    'Non c’è abbastanza spazio libero sul telefono per questo.',
  'Things Sidekick does by itself.': 'Ciò che Sidekick fa da solo.',
  'This backup was made by a newer Sidekick. Update the app, then restore.':
    'Questo backup è stato fatto da un Sidekick più recente. Aggiorna l’app, poi ripristina.',
  'This file is not a Sidekick backup.': 'Questo file non è un backup di Sidekick.',
  'This version of the app can’t do backups yet. Update Sidekick from the store.':
    'Questa versione dell’app non sa ancora fare backup. Aggiorna Sidekick dallo store.',
  Timeline: 'Cronologia',
  'Try again': 'Riprova',
  'Understand other languages around me': 'Capisci le altre lingue intorno a me',
  'Usage access': 'Accesso ai dati di utilizzo',
  'Use this part': 'Usa questa parte',
  'Version, what’s new, privacy policy and feedback.':
    'Versione, novità, informativa sulla privacy e feedback.',
  'Vibrate on send and listen': 'Vibra all’invio e all’ascolto',
  Voice: 'Voce',
  'Voice for answers': 'Voce per le risposte',
  'Voice typing keyboard': 'Tastiera per dettatura vocale',
  'Wake word': 'Parola di attivazione',
  'What Sidekick did': 'Cosa ha fatto Sidekick',
  'What Sidekick remembers about you.': 'Ciò che Sidekick ricorda di te.',
  'What is kept, what goes online, and deleting.':
    'Cosa viene conservato, cosa va online e l’eliminazione.',
  'What the camera and microphone remember.': 'Ciò che la fotocamera e il microfono ricordano.',
  'What this phone can and can’t do.': 'Cosa questo telefono può e non può fare.',
  'What uses space and how long things are kept.':
    'Cosa occupa spazio e per quanto tempo si conservano le cose.',
  'What was said': 'Cosa è stato detto',
  "What's new": 'Novità',
  'Where notes go': 'Dove vanno le note',
  'Where reminders go': 'Dove vanno i promemoria',
  'You choose the folder. Keep the file somewhere other than this phone.':
    'Scegli tu la cartella. Tieni il file anche altrove, non solo su questo telefono.',
  'Your automations: Run my automations by name':
    'Le tue automazioni: Avvia le mie automazioni per nome',
  'Your data': 'I tuoi dati',
  'Your data sources': 'Le tue fonti di dati',
  'Your own search server': 'Il tuo server di ricerca',
  'Ask before using other apps': 'Chiedere prima di usare altre app',
  'Keep small pictures for': 'Conserva le immagini piccole per',
  'Location permission': 'Permesso di posizione',
  'Notifications permission': 'Permesso di notifiche',
  'Permission to start calls': 'Permesso di avviare chiamate',
  'Photos permission': 'Permesso per le foto',
  'Apps Sidekick may read': 'App che Sidekick può leggere',
  'Stop filming': 'Interrompi la ripresa',
  'Delete a stretch of time': 'Elimina un intervallo di tempo',
  '{n} s': '{n} s',
  '{n} min': '{n} min',
  'About {time}': 'Circa {time}',
  'Finding it on your phone': 'Ricerca sul telefono',
  Writing: 'Scrittura',
  'Looking it up': 'Consultazione',
  'Working it out': 'Calcolo',
  'Setting it up': 'Impostazione',
  'Working on it': 'In corso',
  'Waiting for its turn': 'In attesa del suo turno',
  'Needs you': 'Serve il tuo intervento',
  'Done in {time}': 'Fatto in {time}',
  'Stopped when the app closed': 'Fermato alla chiusura dell’app',
  'Could not finish': 'Non è stato possibile completare',
  Stopped: 'Fermato',
  'A step did not work': 'Un passaggio non ha funzionato',
  'Switching to your chat…': 'Passo alla tua chat…',
  'Finishing a task step, then answering…': 'Termino un passaggio dell’attività, poi rispondo…',
  'Run again': 'Esegui di nuovo',
  Done: 'Fatto',
  Failed: 'Non riuscito',
  Running: 'In corso',
  Tasks: 'Attività',
  'Nothing running. Ask for something with several steps and it runs here.':
    'Niente in corso. Chiedi qualcosa in più passaggi e verrà eseguito qui.',
  'Notify me about tasks': 'Avvisami sulle attività',
  'Tasks, {n} open': 'Attività, {n} aperte',
  'Draft ready': 'Bozza pronta',
  'Could be downloaded': 'Si può scaricare',
  'Voice chat': 'Chat vocale',
  'Stop voice chat': 'Ferma la chat vocale',
  'Voice chat: listening': 'Chat vocale: ascolto',
  Mute: 'Silenzia',
  Unmute: 'Riattiva',
  'Voice chat: muted': 'Chat vocale: silenziato',
  'Voice chat: speaking': 'Chat vocale: sto parlando',
  'Voice chat: thinking': 'Chat vocale: sto pensando',
  'Talk back and forth: I listen, answer out loud and listen again':
    'Parlare a turno: ascolto, rispondo ad alta voce e ascolto di nuovo',
  'Opens the camera full screen to take one photo':
    'Apre la fotocamera a schermo intero per una foto',
  Context: 'Contesto',
  'Context: hearing on, seeing off': 'Contesto: ascolto attivo, vista disattivata',
  'Context: hearing off, seeing on': 'Contesto: ascolto disattivato, vista attiva',
  'Context: hearing on, seeing on': 'Contesto: ascolto attivo, vista attiva',
  'Context: hearing off, seeing off': 'Contesto: ascolto disattivato, vista disattivata',
  'Context: seeing on': 'Contesto: vista attiva',
  'Context: seeing off': 'Contesto: vista disattivata',
  'Context is how Sidekick understands what is going on around you.':
    'Il contesto è il modo in cui Sidekick capisce cosa succede intorno a te.',
  Hearing: 'Ascolto',
  'Listens for your wake word and remembers what is said around you.':
    'Ascolta la tua parola di attivazione e ricorda ciò che si dice intorno a te.',
  Seeing: 'Vista',
  'Looks through the camera and remembers what it sees.':
    'Guarda dalla fotocamera e ricorda ciò che vede.',
  'All of it stays on this phone. Nothing is uploaded.':
    'Tutto resta su questo telefono. Non viene caricato nulla.',
  'Seeing is on: I keep looking through the camera and remember what I see, until you switch it off in Context. The camera at the bottom takes just one photo.':
    'La vista è attiva: continuo a guardare dalla fotocamera e ricordo ciò che vedo finché non la disattivi in Contesto. La fotocamera in basso scatta una sola foto.',
  More: 'Altro',
  'Live captions': 'Sottotitoli in tempo reale',
  'What Sidekick remembers: you, people, notes, timeline.':
    'Ciò che Sidekick ricorda: tu, persone, note, cronologia.',
  'Subtitles of speech or phone sound on screen, right now. Not saved like Context.':
    'Sottotitoli a schermo del parlato o dell’audio del telefono, adesso. Non vengono salvati come il contesto.',
  'Nothing in this chat is saved while it is on':
    'Finché è attivo, nulla di questa chat viene salvato',
  'A recording is still being saved': 'Una registrazione è ancora in salvataggio',
  'Ask off the record': 'Chiedi fuori registro',
  Close: 'Chiudi',
  'Go offline': 'Vai offline',
  'Handing this to a task, about {time}.': "Passo questo a un'attività, circa {time}.",
  Leave: 'Esci',
  'Leave off the record?': 'Uscire dal fuori registro?',
  'Leave voice chat?': 'Uscire dalla chat vocale?',
  'Off the record · {time}': 'Fuori registro · {time}',
  'Off the record. Nothing here is saved.': 'Fuori registro. Qui non viene salvato nulla.',
  'Off the record: not saved, and gone when you leave':
    'Fuori registro: non viene salvato e sparisce quando esci',
  'Online tasks are still running. Go offline and stop them?':
    'Ci sono ancora attività online in corso. Andare offline e fermarle?',
  'Opens the photos full screen': 'Apre le foto a schermo intero',
  'Opens the task': "Apre l'attività",
  'Photo {n} of {total}': 'Foto {n} di {total}',
  'Something is still running here. Leaving ends this chat and nothing from it is kept.':
    "Qui c'è ancora qualcosa in corso. Uscendo questa chat termina e nulla viene conservato.",
  Task: 'Attività',
  'Task: {name}': 'Attività: {name}',
  'The answer being given will stop.': 'La risposta in corso verrà interrotta.',
  'Turn off': 'Disattiva',
  'Turning Context off now can cut it short. Turn it off anyway?':
    'Disattivare Contesto ora può interrompere la registrazione. Disattivarlo comunque?',
  '{n} photos': '{n} foto',
  'Delete this moment': 'Elimina questo momento',
  'Not this one': 'Non questo',
  Brightness: 'Luminosità',
  'Choose from the gallery': 'Scegli dalla galleria',
  'Flash off': 'Flash spento',
  'Flash on': 'Flash acceso',
  'Flash when it is dark': 'Flash se è buio',
  'Grid lines': 'Griglia',
  Light: 'Torcia',
  'Photo mode': 'Modalità foto',
  'Recording {time}': 'Registrazione {time}',
  Retake: 'Rifai',
  'Self-timer off': 'Timer disattivato',
  'Self-timer {n} seconds': 'Timer di {n} secondi',
  'Start filming': 'Avvia il video',
  'Telephoto camera': 'Teleobiettivo',
  'The photo waits for you to use it or retake it. Hold to save it to memory with a voice note instead.':
    'La foto aspetta che tu la usi o la rifaccia. Tieni premuto per salvarla in memoria con una nota vocale.',
  'The photo you took': 'La foto scattata',
  'Use photo': 'Usa foto',
  'Use the back camera': 'Usa la fotocamera posteriore',
  'Use the front camera': 'Usa la fotocamera anteriore',
  Video: 'Video',
  'Video mode': 'Modalità video',
  'Wide camera': 'Fotocamera ultra grandangolare',
  'Zoom {zoom}': 'Zoom {zoom}',
  'Drag a box over the part you want to ask about.':
    'Trascina un riquadro sulla parte su cui vuoi chiedere.',
  'Let Sidekick read the text on your screen?':
    'Consentire a Sidekick di leggere il testo sullo schermo?',
  'Sidekick uses Android’s Accessibility service to read the text shown on your screen, including text from other apps, such as messages, web pages and emails, when you ask it a question like “what’s on my screen?” or “summarise this”. It does this only when you ask. It does not tap, type or change anything in other apps, and it does not take screenshots with this service.':
    'Sidekick usa il servizio di accessibilità di Android per leggere il testo mostrato sullo schermo, anche quello di altre app, come messaggi, pagine web ed e-mail, quando gli fai una domanda come «cosa c’è sul mio schermo?» o «riassumi questo». Lo fa solo quando glielo chiedi. Non tocca, non scrive e non modifica nulla nelle altre app, e con questo servizio non fa schermate.',
  'The text is read and answered on your phone by Sidekick’s on-device model. It is not sent to us or to anyone else, and Sidekick has no servers. It is kept only until you close the answer (up to 2 hours for “recent screens”; you can clear it any time). Some apps hide their text from every app that is not a screen reader; Sidekick will not see that. You can exclude apps in Settings, and switch this off any time in Android’s Accessibility settings.':
    'Il testo viene letto ed elaborato sul tuo telefono dal modello di Sidekick. Non viene inviato a noi né a nessun altro, e Sidekick non ha server. Resta salvato solo finché non chiudi la risposta (fino a 2 ore per le «schermate recenti»; puoi cancellarlo quando vuoi). Alcune app nascondono il loro testo a tutte le app che non sono lettori di schermo; Sidekick non lo vedrà. Puoi escludere app nelle Impostazioni e disattivare il servizio in qualsiasi momento nelle impostazioni di accessibilità di Android.',
  'This is not an accessibility tool. Android will warn that the service can “see what’s on your screen”. That is correct: it can see it, and this is the only way Sidekick uses that access.':
    'Questo non è uno strumento di accessibilità. Android avviserà che il servizio può «vedere cosa c’è sullo schermo». È vero: può vederlo, e questo è l’unico modo in cui Sidekick usa quell’accesso.',
  'Agree and continue': 'Accetto e continuo',
  'Let Sidekick remember what you see on screen?':
    'Consentire a Sidekick di ricordare ciò che vedi sullo schermo?',
  'Sidekick can also remember the text you see in apps, so you can search it later (“what did Sam say about the book?”). While this is on, it reads the text of each screen you look at, not only when you ask. It keeps it on this phone, encrypted, for 7 days (you choose), skips password fields and the apps you exclude, and deletes it when you tell it to.':
    'Sidekick può anche ricordare il testo che vedi nelle app, così potrai cercarlo più tardi («cosa ha detto Sam sul libro?»). Finché è attivo, legge il testo di ogni schermata che guardi, non solo quando chiedi. Lo conserva su questo telefono, cifrato, per 7 giorni (scegli tu), salta i campi password e le app che escludi, e lo cancella quando glielo dici.',
  'It is not included in backups or in Export everything unless you turn that on. Nothing is sent anywhere. This is off until you agree below.':
    'Non è incluso nei backup né in «Esporta tutto» a meno che tu non lo attivi. Non viene inviato da nessuna parte. Resta disattivato finché non accetti qui sotto.',
  'Turn it on in Android': 'Attivalo in Android',
  'Android opens its Accessibility settings. Find Sidekick (under Downloaded apps or Installed apps), turn it on and confirm. Android will warn you; that is the warning explained on the last screen.':
    'Android apre le sue impostazioni di accessibilità. Trova Sidekick (in «App scaricate» o «App installate»), attivalo e conferma. Android ti avviserà; è l’avviso spiegato nella schermata precedente.',
  'Open Android settings': 'Apri le impostazioni di Android',
  'Reading {n} of {m}': 'Lettura {n} di {m}',
  'Back a bit': 'Un po’ indietro',
  'Resume reading aloud': 'Riprendi la lettura ad alta voce',
  'Pause reading aloud': 'Metti in pausa la lettura ad alta voce',
  'Skip ahead': 'Vai avanti',
  'Remember this': 'Ricorda questo',
  Erase: 'Cancella',
  'There is no photo to erase from. Ask Sidekick about a photo, then tap “Brush over it”.':
    'Non c’è nessuna foto da modificare. Chiedi a Sidekick di una foto, poi tocca «Brush over it».',
  '1 day': '1 giorno',
  '1 download takes about {size} on this phone. {free} is free.':
    '1 download occupa circa {size} su questo telefono. {free} sono liberi.',
  '1 memory': '1 ricordo',
  '1 screen kept.': '1 schermata conservata.',
  'A note needs some words.': 'Una nota ha bisogno di qualche parola.',
  'A one-time download of {size}; you can leave the app while it runs.':
    'Un download una tantum di {size}; puoi uscire dall’app mentre procede.',
  'About 1 minute left': 'Manca circa 1 minuto',
  'About {h} h {m} min left': 'Mancano circa {h} h {m} min',
  'About {n} minutes left': 'Mancano circa {n} minuti',
  'Action items are offered as follow-ups in Memory › To-dos; nothing is used until you approve it.':
    'Le azioni da fare vengono proposte come promemoria in Memoria › Cose da fare; nulla viene usato finché non lo approvi.',
  Add: 'Aggiungi',
  'Add Documents': 'Aggiungi Documenti',
  'Add Quick Settings tile': 'Aggiungi il riquadro alle Impostazioni rapide',
  'Add a time for this reminder first.': 'Aggiungi prima un orario per questo promemoria.',
  'Add an app (package name)': 'Aggiungi un’app (nome del pacchetto)',
  'Add another folder': 'Aggiungi un’altra cartella',
  'Add another photo folder': 'Aggiungi un’altra cartella di foto',
  'Add camera photos': 'Aggiungi le foto della fotocamera',
  'Add feed': 'Aggiungi feed',
  'Add files': 'Aggiungi file',
  'Add files from Downloads': 'Aggiungi file da Download',
  'Add home-screen widget': 'Aggiungi un widget alla schermata Home',
  'Add one in Settings › Accessibility › Spoken Content › Voices.':
    'Aggiungine una in Impostazioni › Accessibilità › Contenuto parlato › Voci.',
  'Add screenshots': 'Aggiungi screenshot',
  'Address of your Home Assistant box': 'Indirizzo del tuo box Home Assistant',
  'Adds this routine': 'Aggiunge questa routine',
  'Agree and download ({size} GB)': 'Accetta e scarica ({size} GB)',
  'Agreed to notes: what they say is remembered.':
    'Ha accettato le note: ciò che dice viene ricordato.',
  Allow: 'Consenti',
  'Allow exact reminder times': 'Consenti orari esatti per i promemoria',
  'Allow location': 'Consenti la posizione',
  'Allow only some photos': 'Consenti solo alcune foto',
  'Allow the rest': 'Consenti il resto',
  'Allow ticked': 'Consenti quelli selezionati',
  'Allow {name}': 'Consenti {name}',
  'Allow “Sidekick memory” in the phone’s settings':
    'Consenti «Memoria di Sidekick» nelle impostazioni del telefono',
  Allowed: 'Consentito',
  'An assistant that sees and hears what you do, remembers it, and answers questions about it.':
    'Un assistente che vede e ascolta ciò che fai, lo ricorda e risponde alle domande.',
  'An assistant you ask by voice or text. Show it a photo or tell it something, and it remembers and answers questions about it.':
    'Un assistente a cui chiedi con la voce o con il testo. Mostragli una foto o digli qualcosa: lo ricorda e risponde alle domande.',
  'Anything to remember about {name}': 'Qualcosa da ricordare su {name}',
  'Apple Home is blocked for Sidekick: allow it under Settings → Privacy & Security → HomeKit.':
    'Apple Home è bloccato per Sidekick: consentilo in Impostazioni → Privacy e sicurezza → HomeKit.',
  'Apple Home: the first time you ask, iPhone asks whether Sidekick may use your home. Commands go from this iPhone to your accessories through Apple Home and nowhere else.':
    'Apple Home: la prima volta l’iPhone chiede se Sidekick può usare la tua casa. I comandi vanno da questo iPhone ai tuoi accessori tramite Apple Home e da nessun’altra parte.',
  Approve: 'Approva',
  'Apps that are never read': 'App che non vengono mai lette',
  'Ask Sidekick to draw something and it makes the picture on this phone.':
    'Chiedi a Sidekick di disegnare qualcosa e crea l’immagine su questo telefono.',
  'Ask about this': 'Chiedi informazioni',
  'Ask about, summarise or translate what is on your screen, from the tile, widget or voice':
    'Fai domande, riassumi o traduci ciò che è sullo schermo, dal riquadro, dal widget o con la voce',
  'Ask “what’s on my screen?”, “summarise this” or “translate this”, pull out dates, addresses and tracking numbers, have a reply drafted, or hear a page read aloud, from the Read my screen tile, the widget or by voice, without making Sidekick your phone’s assistant. It only reads: it never taps, types or changes anything in other apps, takes no screenshots, and nothing leaves your phone.':
    'Chiedi «che cosa c’è sul mio schermo?», «riassumi questo» o «traduci questo», estrai date, indirizzi e numeri di tracciamento, fai preparare una risposta o ascolta una pagina letta ad alta voce, dal riquadro Leggi il mio schermo, dal widget o con la voce, senza fare di Sidekick l’assistente del telefono. Legge soltanto: non tocca, non scrive e non modifica mai nulla in altre app, non fa screenshot e nulla lascia il telefono.',
  'Audio no longer kept': 'Audio non più conservato',
  Available: 'Disponibile',
  'Back 5 seconds': 'Indietro di 5 secondi',
  'Back to moment': 'Torna al momento',
  'Back up now': 'Esegui il backup ora',
  'Backed up to Google Drive.': 'Backup eseguito su Google Drive.',
  'Backing up…': 'Backup in corso…',
  'Backup failed; see the chat.': 'Backup non riuscito; vedi la chat.',
  'Being tracked': 'In monitoraggio',
  'Brush over what to remove, a little wider than it, then tap Erase.':
    'Passa il pennello su ciò che vuoi rimuovere, un po’ più largo, poi tocca Cancella.',
  'By downloading you agree to the terms below.': 'Scaricando accetti i termini qui sotto.',
  'Calendar permission was not given.': 'Il permesso per il calendario non è stato concesso.',
  'Captions could not start.': 'Impossibile avviare i sottotitoli.',
  'Checking…': 'Verifica in corso…',
  'Choose a folder for the export…': 'Scegli una cartella per l’esportazione…',
  'Choose a screenshot': 'Scegli uno screenshot',
  'Choose in the screen that opened, then come back.':
    'Scegli nella schermata aperta, poi torna qui.',
  'Close captions': 'Chiudi i sottotitoli',
  'Close this tip': 'Chiudi questo suggerimento',
  'Connected. Smart home is on.': 'Connesso. La casa intelligente è attiva.',
  'Contacts permission was not given.': 'Il permesso per i contatti non è stato concesso.',
  'Contrast: high': 'Contrasto: alto',
  'Contrast: normal': 'Contrasto: normale',
  'Couldn’t keep that.': 'Impossibile conservarlo.',
  'Couldn’t open settings.': 'Impossibile aprire le impostazioni.',
  'Couldn’t open the calendar.': 'Impossibile aprire il calendario.',
  'Couldn’t open the photo.': 'Impossibile aprire la foto.',
  'Couldn’t open the picker.': 'Impossibile aprire il selettore.',
  'Couldn’t read that time': 'Impossibile leggere quell’orario',
  Delete: 'Elimina',
  'Delete all': 'Elimina tutto',
  'Delete all screen memories': 'Elimina tutti i ricordi dello schermo',
  'Delete all screen memories?': 'Eliminare tutti i ricordi dello schermo?',
  'Delete memory': 'Elimina ricordo',
  'Delete this note': 'Elimina questa nota',
  'Delete this place?': 'Eliminare questo luogo?',
  'Delete this row': 'Elimina questa riga',
  'Delete {name}': 'Elimina {name}',
  'Delete {name} and everything they said': 'Elimina {name} e tutto ciò che ha detto',
  'Delete {name}?': 'Eliminare {name}?',
  Dismiss: 'Ignora',
  'Done speaking': 'Ho finito di parlare',
  'Done: if it isn’t right, undo or brush a bit wider.':
    'Fatto: se non va bene, annulla o passa un po’ più largo.',
  'Download now': 'Scarica ora',
  'Download progress': 'Avanzamento del download',
  'Download {size} now on mobile data, or wait for Wi-Fi?':
    'Scaricare {size} ora con i dati mobili o attendere il Wi-Fi?',
  'Downloading the picture model': 'Download del modello per le immagini',
  'Downloading {name}': 'Download di {name}',
  'Due {when}': 'Scadenza {when}',
  'Each chip is timed on your next question.':
    'Ogni chip viene misurato alla tua prossima domanda.',
  Edit: 'Modifica',
  Email: 'Email',
  'English ⇄ {name}': 'Inglese ⇄ {name}',
  'Erase more': 'Cancella altro',
  'Every weekday at 8am brief me': 'Ogni giorno feriale alle 8 fammi un riepilogo',
  'Everything Sidekick did for you, newest first. Nothing is kept here while you are off the record.':
    'Tutto ciò che Sidekick ha fatto per te, dal più recente. Qui non viene conservato nulla in modalità riservata.',
  'Everything works with no internet, even in airplane mode. Only web search goes online, and only if you turn it on.':
    'Tutto funziona senza internet, anche in modalità aereo. Solo la ricerca sul web va online, e solo se la attivi.',
  'Export everything first': 'Esporta prima tutto',
  '1 file could not be read and is not in it.': '1 file non è stato letto e non è incluso.',
  '{n} files could not be read and are not in it.':
    '{n} file non sono stati letti e non sono inclusi.',
  'Export stopped. Nothing was saved.': 'Esportazione interrotta. Non è stato salvato nulla.',
  'There is not enough free storage for the export, so nothing was saved. Free some space or pick another folder, then try again.':
    'Non c’è abbastanza spazio libero per l’esportazione, quindi non è stato salvato nulla. Libera spazio o scegli un’altra cartella, poi riprova.',
  'The export could not be written, so nothing was saved. Try again, or pick another folder.':
    'Non è stato possibile scrivere l’esportazione, quindi non è stato salvato nulla. Riprova o scegli un’altra cartella.',
  'Stopping the export…': 'Interruzione dell’esportazione…',
  'Exporting: {done} of {total} files.': 'Esportazione: {done} file su {total}.',
  'Keep Sidekick open until it is done: in the background the phone may pause or end the export.':
    'Tieni aperto Sidekick fino alla fine: in background il telefono può sospendere o chiudere l’esportazione.',
  'Stop the export': 'Interrompi l’esportazione',
  'The last export was cut off because Sidekick was closed. Export again. If its folder has a file that ends in “.part”, delete that file.':
    'L’ultima esportazione si è interrotta perché Sidekick è stato chiuso. Esporta di nuovo. Se nella cartella c’è un file che termina con «.part», eliminalo.',
  'Stopped. Nothing was changed.': 'Interrotto. Non è stato modificato nulla.',
  'Saving the backup in the folder…': 'Salvataggio del backup nella cartella…',
  'Exported {n} files to “{folder}”.': 'Esportati {n} file in «{folder}».',
  'Exported 1 file to “{folder}”.': 'Esportato 1 file in «{folder}».',
  'Filling it in…': 'Riempimento…',
  'Find Sidekick under Downloaded apps or Installed apps and switch it on. If the switch is greyed out because Sidekick was installed from a file, open Sidekick’s App info, tap the three dots and choose Allow restricted settings, then try again.':
    'Trova Sidekick in App scaricate o App installate e attivalo. Se l’interruttore è disattivato perché Sidekick è stato installato da un file, apri le info dell’app Sidekick, tocca i tre puntini, scegli Consenti impostazioni con limitazioni e riprova.',
  'Follow-ups': 'Promemoria',
  'Forward 5 seconds': 'Avanti di 5 secondi',
  'Full screen': 'Schermo intero',
  'Get voice': 'Scarica la voce',
  'Getting Sidekick ready': 'Preparazione di Sidekick',
  'Getting {name} speech ({mb} MB)': 'Download del parlato {name} ({mb} MB)',
  'Has not agreed to notes. With consent mode on, what they say is not kept.':
    'Non ha accettato le note. Con la modalità consenso attiva, ciò che dice non viene conservato.',
  Hide: 'Nascondi',
  'High contrast, off': 'Contrasto alto, disattivato',
  'High contrast, on': 'Contrasto alto, attivato',
  'How Sidekick works': 'Come funziona Sidekick',
  'If one of these is a person, rename them and they go back in the list.':
    'Se una di queste è una persona, rinominala e tornerà nell’elenco.',
  'Include in backups and Export everything': 'Includi nei backup e in Esporta tutto',
  'Is this {name}?': 'È {name}?',
  'It is switched on.': 'È attivata.',
  "It's a small AI that runs on your phone, so it isn't an expert on deep specifics and can get things wrong. Check anything important.":
    'È una piccola IA che gira sul tuo telefono, quindi non è un’esperta di dettagli approfonditi e può sbagliare. Controlla tutto ciò che è importante.',
  'Its limits': 'I suoi limiti',
  'Just freed {size} of old media.': 'Appena liberati {size} di vecchi contenuti multimediali.',
  'Keep less so it fits': 'Conserva meno per farlo stare',
  'Keep screen memories for': 'Conserva i ricordi dello schermo per',
  'Keep these captions as a note': 'Conserva questi sottotitoli come nota',
  'Kept in Notes': 'Conservato in Note',
  'Kept in Sidekick since {when}; edit it, delete it or send it to a notes app.':
    'Conservata in Sidekick da {when}; modificala, eliminala o inviala a un’app di note.',
  'Keyboard settings': 'Impostazioni della tastiera',
  Kind: 'Tipo',
  'Language packs use {size} on this phone. {free} free.':
    'I pacchetti lingua occupano {size} su questo telefono. {free} liberi.',
  'Larger text': 'Testo più grande',
  'Last backup: {when}.': 'Ultimo backup: {when}.',
  'Last heard {when}.': 'Ultimo ascolto: {when}.',
  'Less than a minute left': 'Manca meno di un minuto',
  'Listening back…': 'Riascolto…',
  'Listening…': 'In ascolto…',
  'Load more': 'Carica altro',
  'Location isn’t allowed for Sidekick yet.': 'La posizione non è ancora consentita per Sidekick.',
  'Location unknown. Allow location for Sidekick, start listening, then try again.':
    'Posizione sconosciuta. Consenti la posizione a Sidekick, avvia l’ascolto e riprova.',
  'Long-lived access token': 'Token di accesso a lunga durata',
  'Long-press the home screen, tap Widgets and pick Sidekick.':
    'Tieni premuta la schermata Home, tocca Widget e scegli Sidekick.',
  'Make Sidekick the phone’s assistant': 'Imposta Sidekick come assistente del telefono',
  'Make the token in Home Assistant: your profile, Security, Long-lived access tokens. The address and token are kept in this phone’s secure keystore and are not in exports or backups.':
    'Crea il token in Home Assistant: il tuo profilo, Sicurezza, Token di accesso a lunga durata. L’indirizzo e il token sono conservati nel portachiavi sicuro di questo telefono e non compaiono in esportazioni o backup.',
  'Memories ({n})': 'Ricordi ({n})',
  'Messages and notifications': 'Messaggi e notifiche',
  'Music and video': 'Musica e video',
  'Name, e.g. Work': 'Nome, ad es. Lavoro',
  'Named automatically (they said their name).': 'Nominata automaticamente (ha detto il suo nome).',
  'Needs a full https:// address.': 'Serve un indirizzo https:// completo.',
  'Needs a full https:// address; not used.':
    'Serve un indirizzo https:// completo; non viene usato.',
  'Needs: {needs}': 'Richiede: {needs}',
  'Never read, and never remembered. Starts with password managers, banks and payment, and health apps; remove any you want, add more by package name.':
    'Mai lette e mai ricordate. Si parte da gestori di password, banche e pagamenti, e app di salute; rimuovi quelle che vuoi, aggiungine altre con il nome del pacchetto.',
  'New name for {name}': 'Nuovo nome per {name}',
  'New note': 'Nuova nota',
  'New routine': 'Nuova routine',
  'News feed address': 'Indirizzo del feed di notizie',
  No: 'No',
  'No account, no cloud. Nothing you say, show or type is sent to anyone.':
    'Nessun account, nessun cloud. Nulla di ciò che dici, mostri o scrivi viene inviato a qualcuno.',
  'No apps yet.': 'Ancora nessuna app.',
  'No facts saved yet.': 'Ancora nessun dato salvato.',
  'No follow-ups yet.': 'Ancora nessun promemoria.',
  'No notes with those words.': 'Nessuna nota con queste parole.',
  'No notes yet.': 'Ancora nessuna nota.',
  'No saved photos yet. Photos you ask about are kept here.':
    'Ancora nessuna foto salvata. Le foto su cui fai domande vengono conservate qui.',
  'No time': 'Nessun orario',
  'No voices yet. They appear as Sidekick hears people.':
    'Ancora nessuna voce. Compaiono quando Sidekick ascolta delle persone.',
  'None yet.': 'Nessuna per ora.',
  'Not allowed. The phone will not ask again: open its settings to allow it.':
    'Non consentito. Il telefono non lo chiederà di nuovo: apri le sue impostazioni per consentirlo.',
  'Not allowed. You can allow it later in Settings → Connections, or when you ask for it.':
    'Non consentito. Puoi consentirlo più tardi in Impostazioni → Connessioni, o quando lo chiedi.',
  'Not available in this version of Sidekick.': 'Non disponibile in questa versione di Sidekick.',
  'Not available on this phone': 'Non disponibile su questo telefono',
  'Not backed up yet.': 'Non ancora salvato in backup.',
  'Not found.': 'Non trovato.',
  'Not tracked yet': 'Non ancora monitorato',
  'Notes you write here or ask Sidekick to keep.':
    'Note che scrivi qui o che chiedi a Sidekick di conservare.',
  'Nothing kept yet. Share something to Sidekick from any app, or use a button above.':
    'Ancora nulla conservato. Condividi qualcosa con Sidekick da qualsiasi app o usa un pulsante qui sopra.',
  'Nothing kept.': 'Nulla conservato.',
  'Nothing remembered yet.': 'Ancora nulla ricordato.',
  'Nothing remembered yet. What Sidekick sees, hears or is told to remember shows up here, by day.':
    'Ancora nulla ricordato. Ciò che Sidekick vede, sente o deve ricordare compare qui, giorno per giorno.',
  'Nothing to allow: it opens your email app.': 'Niente da consentire: apre la tua app di posta.',
  'Nothing to allow: it opens your music app.': 'Niente da consentire: apre la tua app di musica.',
  'Nothing to allow: the phone starts the call after you confirm.':
    'Niente da consentire: il telefono avvia la chiamata dopo la tua conferma.',
  'Nothing yet. Ask Sidekick to add an event or set an alarm and it shows here.':
    'Ancora nulla. Chiedi a Sidekick di aggiungere un evento o impostare una sveglia e comparirà qui.',
  'Nothing yet. When you say e.g. “{name}, can you send the report by Friday?” it shows here.':
    'Ancora nulla. Quando dici ad esempio «{name}, puoi mandare il rapporto entro venerdì?», compare qui.',
  'Notifications are off for Sidekick, so results show only in the chat.':
    'Le notifiche sono disattivate per Sidekick, quindi i risultati compaiono solo nella chat.',
  'Notifications are off for Sidekick, so this reminder will not alert you.':
    'Le notifiche sono disattivate per Sidekick, quindi questo promemoria non ti avviserà.',
  OK: 'OK',
  'Off by default, with its own agreement. When on, Sidekick keeps the text of what you look at, encrypted on this phone, so you can ask “what was that article I read about …?” or “what was that number?”. Passwords, codes and card numbers are never kept.':
    'Disattivato di default, con un proprio consenso. Quando è attivo, Sidekick conserva il testo di ciò che guardi, cifrato su questo telefono, così puoi chiedere «qual era quell’articolo che ho letto su …?» o «qual era quel numero?». Password, codici e numeri di carta non vengono mai conservati.',
  'Off the record: shown here only, and can’t be kept.':
    'Riservato: mostrato solo qui e non può essere conservato.',
  'Off. Nothing is read.': 'Disattivato. Non viene letto nulla.',
  'Off: screen memories stay on this phone only. On: they go into Drive backups and exports like everything else.':
    'Disattivato: i ricordi dello schermo restano solo su questo telefono. Attivato: vanno nei backup su Drive e nelle esportazioni come tutto il resto.',
  'Off: turn on “Back up to Google Drive” in Connections.':
    'Disattivato: attiva «Backup su Google Drive» in Connessioni.',
  'Offline knowledge uses {size} on this phone. {free} free.':
    'La conoscenza offline occupa {size} su questo telefono. {free} liberi.',
  'Offline packs are not on the iPhone yet.':
    'I pacchetti offline non sono ancora disponibili su iPhone.',
  'On iPhone the speakers can’t be told apart, and captions stop when you leave this screen.':
    'Su iPhone gli interlocutori non vengono distinti e i sottotitoli si fermano quando esci da questa schermata.',
  'On iPhone: {list}': 'Su iPhone: {list}',
  'On. Sidekick reads the text on your screen only when you ask.':
    'Attivato. Sidekick legge il testo sullo schermo solo quando lo chiedi.',
  'Only kept facts are used in answers.': 'Solo i dati conservati vengono usati nelle risposte.',
  Open: 'Apri',
  'Open Android’s Accessibility settings': 'Apri le impostazioni di accessibilità di Android',
  'Open full screen': 'Apri a schermo intero',
  'Open in {app}': 'Apri in {app}',
  'Open notes': 'Apri le note',
  'Open phone settings': 'Apri le impostazioni del telefono',
  'Open settings': 'Apri impostazioni',
  'Open storage settings': 'Apri le impostazioni dello spazio',
  'Opens a draft in your email app, with only the app version and phone model added.':
    'Apre una bozza nella tua app di posta, con aggiunti solo la versione dell’app e il modello del telefono.',
  'Opens it in its app': 'Lo apre nella sua app',
  'Opens the choices': 'Apre le scelte',
  'Optional files that let Sidekick look things up without the internet, and quickly with it. Nothing is downloaded until you tap Download. They are used only on this phone.':
    'File facoltativi che permettono a Sidekick di cercare senza internet, e più velocemente con internet. Non viene scaricato nulla finché non tocchi Scarica. Vengono usati solo su questo telefono.',
  'Otherwise Android may deliver reminders late.':
    'Altrimenti Android potrebbe consegnare i promemoria in ritardo.',
  'Paste the token': 'Incolla il token',
  'Paste what I copied': 'Incolla ciò che ho copiato',
  Pause: 'Pausa',
  'Pause 1 hour': 'Pausa di 1 ora',
  'Pause 15 minutes': 'Pausa di 15 minuti',
  'Pause listening here': 'Metti in pausa l’ascolto qui',
  'Paused. Nothing is read until you resume.':
    'In pausa. Non viene letto nulla finché non riprendi.',
  'Phone assistant settings': 'Impostazioni dell’assistente del telefono',
  'Phone calls': 'Chiamate',
  'Photo no longer kept': 'Foto non più conservata',
  'Photo. Drag over what to remove.': 'Foto. Trascina su ciò che vuoi rimuovere.',
  'Pick a picture or a screenshot.': 'Scegli un’immagine o uno screenshot.',
  Play: 'Riproduci',
  'Play the recording': 'Riproduci la registrazione',
  'Press and hold any setting to ask about it.':
    'Tieni premuta un’impostazione per chiedere informazioni.',
  'Pull down Quick Settings, tap the pencil and drag “Ask Sidekick” in.':
    'Scorri verso il basso le Impostazioni rapide, tocca la matita e trascina «Chiedi a Sidekick».',
  'Read the screen text': 'Leggi il testo dello schermo',
  'Read them again now': 'Rileggili ora',
  'Reading calendar': 'Lettura del calendario',
  'Reading contacts': 'Lettura dei contatti',
  'Reading the clipboard is off. Turn it on in Settings, Connections.':
    'La lettura degli appunti è disattivata. Attivala in Impostazioni, Connessioni.',
  'Recommended for this phone: {model}': 'Consigliato per questo telefono: {model}',
  Reject: 'Rifiuta',
  'Remember what I see on screen': 'Ricorda ciò che vedo sullo schermo',
  "Remembering what you saw and heard, reminders, drafting messages and emails, and telling you about what's in front of you.":
    'Ricordare ciò che hai visto e sentito, promemoria, scrivere bozze di messaggi ed email e dirti che cosa hai davanti.',
  "Remembering what you told it and showed it, reminders, calendar events, and telling you about what's in your photos.":
    'Ricordare ciò che gli hai detto e mostrato, promemoria, eventi di calendario e dirti che cosa c’è nelle tue foto.',
  Remove: 'Rimuovi',
  'Remove file {name}': 'Rimuovi il file {name}',
  'Remove folder {name}': 'Rimuovi la cartella {name}',
  'Remove from this phone': 'Rimuovi da questo telefono',
  'Remove photo folder {name}': 'Rimuovi la cartella di foto {name}',
  Rename: 'Rinomina',
  'Rename {name}': 'Rinomina {name}',
  Resume: 'Riprendi',
  Routine: 'Routine',
  'Runs on your phone, with no account and no tracking.':
    'Funziona sul tuo telefono, senza account e senza tracciamento.',
  'Save and check': 'Salva e verifica',
  'Save notes': 'Salva le note',
  'Save wake word': 'Salva la parola di attivazione',
  'Saved (type to replace)': 'Salvato (digita per sostituire)',
  'Saved.': 'Salvato.',
  'Say it': 'Dillo',
  'Say “remember that…” to save a fact.': 'Di’ «ricorda che…» per salvare un dato.',
  'Say “this is home” where you are to name a place.':
    'Di’ «questa è casa» dove ti trovi per dare un nome a un luogo.',
  'Says it again': 'Lo ripete',
  'Screen memory': 'Memoria dello schermo',
  'SearXNG server address': 'Indirizzo del server SearXNG',
  'Search notes': 'Cerca nelle note',
  'Send feedback': 'Invia feedback',
  Show: 'Mostra',
  'Show more': 'Mostra altro',
  'Showing what the microphone hears. Switch to what the phone plays':
    'Mostra ciò che sente il microfono. Passa a ciò che riproduce il telefono',
  'Showing what the phone plays. Switch to the microphone':
    'Mostra ciò che riproduce il telefono. Passa al microfono',
  'Sidekick doesn’t know your voice yet; it learns it from your next spoken questions.':
    'Sidekick non conosce ancora la tua voce; la impara dalle tue prossime domande parlate.',
  'Sidekick hit a problem on this screen. Nothing you saved is lost.':
    'Sidekick ha avuto un problema in questa schermata. Nulla di ciò che hai salvato è andato perso.',
  'Sidekick is locked': 'Sidekick è bloccato',
  'Sidekick is ready: choose above, then it opens.':
    'Sidekick è pronto: scegli qui sopra, poi si apre.',
  'Sidekick is your phone’s assistant.': 'Sidekick è l’assistente del tuo telefono.',
  'Sidekick needs {size} more free space on this phone.':
    'Sidekick ha bisogno di altri {size} di spazio libero su questo telefono.',
  'Sidekick uses {used} · {free} free on the phone':
    'Sidekick usa {used} · {free} liberi sul telefono',
  'Smaller text': 'Testo più piccolo',
  Someone: 'Qualcuno',
  'Something to keep': 'Qualcosa da conservare',
  'Something went wrong': 'Qualcosa è andato storto',
  'Source: microphone': 'Sorgente: microfono',
  'Source: phone audio': 'Sorgente: audio del telefono',
  'Speak English': 'Parla in inglese',
  'Speak {name}': 'Parla in {name}',
  Start: 'Avvia',
  'Start again from the suggested list': 'Ricomincia dall’elenco suggerito',
  'Start subtitles': 'Avvia i sottotitoli',
  'Start with when: "Every day at 6pm …", "Whenever Sam messages me, …" or "When a notification about my parcel arrives, …".':
    'Comincia dal quando: «Ogni giorno alle 18 …», «Ogni volta che Sam mi scrive, …» o «Quando arriva una notifica sul mio pacco, …».',
  'Starting…': 'Avvio…',
  'Stop excluding {app}': 'Smetti di escludere {app}',
  'Stop subtitles': 'Interrompi i sottotitoli',
  'Stop the recording': 'Interrompi la registrazione',
  'Storage used by kind': 'Spazio usato per tipo',
  'Subtitles are off.': 'I sottotitoli sono disattivati.',
  'Subtitles could not start. Tap Start to try again.':
    'Impossibile avviare i sottotitoli. Tocca Avvia per riprovare.',
  'Suggested (approve, edit or dismiss)': 'Suggeriti (approva, modifica o ignora)',
  'Suggested from what you said (only used once you approve)':
    'Suggerito da ciò che hai detto (usato solo dopo la tua approvazione)',
  'Suggested {kind}': 'Suggerito: {kind}',
  'Switch lights, heating and other devices by asking, through Apple Home on this iPhone, or through your own Home Assistant box on your Wi-Fi (the box is used when you enter one).':
    'Accendi luci, riscaldamento e altri dispositivi chiedendolo, tramite Apple Home su questo iPhone o tramite il tuo box Home Assistant sul Wi-Fi (il box viene usato quando ne inserisci uno).',
  'Switch lights, heating and other devices by asking, through your own Home Assistant box on your Wi-Fi.':
    'Accendi luci, riscaldamento e altri dispositivi chiedendolo, tramite il tuo box Home Assistant sul Wi-Fi.',
  'Switch on “Sidekick voice typing” in the list that opens.':
    'Attiva «Digitazione vocale di Sidekick» nell’elenco che si apre.',
  'Take back in phone settings': 'Revoca nelle impostazioni del telefono',
  'Tap one to add it.': 'Tocca una per aggiungerla.',
  'That is not an address. Use the one you open Home Assistant with in your browser.':
    'Non è un indirizzo. Usa quello con cui apri Home Assistant nel browser.',
  'The address and token were removed from this phone.':
    'L’indirizzo e il token sono stati rimossi da questo telefono.',
  'The lines were deleted.': 'Le righe sono state eliminate.',
  'The passphrase could not be kept on this phone.':
    'Non è stato possibile conservare la passphrase su questo telefono.',
  'The picture model is on this phone ({size} GB).':
    'Il modello per le immagini è su questo telefono ({size} GB).',
  'The wake word can\'t be empty. Keeping "{word}".':
    'La parola di attivazione non può essere vuota. Resta «{word}».',
  'The {name} voice isn’t downloaded, so it can’t be spoken offline. Translations are still shown.':
    'La voce {name} non è scaricata, quindi non può essere pronunciata offline. Le traduzioni vengono comunque mostrate.',
  'There is nothing copied.': 'Non c’è nulla di copiato.',
  'They do not fit.': 'Non ci stanno.',
  'Things they say about themselves (“I live in Leeds”) are suggested here.':
    'Ciò che dicono di sé («abito a Leeds») viene suggerito qui.',
  'Things you share, copy, pick as a screenshot or say are kept on this phone. Ask about them in the chat. Dates in them can become reminders you approve here.':
    'Ciò che condividi, copi, scegli come screenshot o dici viene conservato su questo telefono. Chiedine conto nella chat. Le date al suo interno possono diventare promemoria che approvi qui.',
  'This can’t be undone.': 'Questa azione non può essere annullata.',
  'This iPhone can’t hear {name} offline. You can still speak; your words are shown and spoken in {name}.':
    'Questo iPhone non può ascoltare {name} offline. Puoi comunque parlare; le tue parole vengono mostrate e pronunciate in {name}.',
  'This note was deleted.': 'Questa nota è stata eliminata.',
  'This person was deleted.': 'Questa persona è stata eliminata.',
  'This phone': 'Questo telefono',
  'This phone has no {name} voice, so translations are shown but not spoken.':
    'Questo telefono non ha una voce per {name}, quindi le traduzioni vengono mostrate ma non pronunciate.',
  'Tick what you want. The phone asks about each one only when you tap Allow. Anything else asks the first time you need it. Every time Sidekick uses another app, a card asks first; you can change that in Settings.':
    'Seleziona ciò che vuoi. Il telefono chiede conferma per ciascuno solo quando tocchi Consenti. Tutto il resto chiede la prima volta che serve. Ogni volta che Sidekick usa un’altra app, prima una scheda chiede conferma; puoi cambiarlo in Impostazioni.',
  Title: 'Titolo',
  'To hear {name}, Sidekick needs a {mb} MB download once (then it works offline). You can still speak; they can reply after it is in.':
    'Per ascoltare {name}, Sidekick ha bisogno di un download una tantum di {mb} MB (poi funziona offline). Puoi comunque parlare; potranno rispondere a download completato.',
  'To-dos and reminders': 'Cose da fare e promemoria',
  'Together your choices use about {total} in the long run (anything kept for ever counted for a year); {room} is free for them.':
    'Le tue scelte insieme useranno circa {total} a lungo termine (ciò che viene conservato per sempre conta per un anno); {room} sono liberi per esse.',
  'Translating text needs nothing: Sidekick does it itself. Interpreting a conversation needs a speech model for the other person’s language. Languages that share a model are one download, and the phone’s own voice for a language is installed separately.':
    'Tradurre testo non richiede nulla: Sidekick lo fa da solo. Interpretare una conversazione richiede un modello vocale per la lingua dell’altra persona. Le lingue che condividono un modello sono un unico download, e la voce del telefono per una lingua si installa a parte.',
  'Translating…': 'Traduzione…',
  'Turn an app off and Sidekick never reads, keeps or summarises its notifications, and cannot reply to or clear them. Notifications an app marks as private on the lock screen, and authenticator and password apps, are left alone. Apps appear here after they first post a notification.':
    'Disattiva un’app e Sidekick non leggerà, conserverà né riassumerà mai le sue notifiche, e non potrà rispondere né cancellarle. Le notifiche che un’app segna come private nella schermata di blocco e le app di autenticazione e password vengono lasciate stare. Le app compaiono qui dopo aver pubblicato la prima notifica.',
  'Turn on': 'Attiva',
  'Turn on voice typing keyboard': 'Attiva la tastiera per la digitazione vocale',
  'Type {word} to confirm': 'Digita {word} per confermare',
  Undo: 'Annulla',
  Unlock: 'Sblocca',
  'Up to {n} feeds.': 'Fino a {n} feed.',
  'Use all Recommended values': 'Usa tutti i valori consigliati',
  'Use contact {name}': 'Usa il contatto {name}',
  'Use {name}': 'Usa {name}',
  'Version {v}': 'Versione {v}',
  'Video position': 'Posizione del video',
  'Wait for Wi-Fi': 'Attendi il Wi-Fi',
  'Waiting for Wi-Fi…': 'In attesa del Wi-Fi…',
  'Waiting for an internet connection…': 'In attesa di una connessione a internet…',
  'Waiting for sound…': 'In attesa di audio…',
  'Waiting for you to turn it on in Android’s Accessibility settings.':
    'In attesa che tu lo attivi nelle impostazioni di accessibilità di Android.',
  'Wake word set to "{word}".': 'Parola di attivazione impostata su «{word}».',
  What: 'Cosa',
  'What Sidekick does': 'Cosa fa Sidekick',
  'What is sent: your command, or a request for your device list, with the access token, to the address below and nowhere else. Nothing goes to any cloud. Unlocking a door, disarming an alarm or opening a garage always asks you to confirm first.':
    'Cosa viene inviato: il tuo comando, o una richiesta dell’elenco dei dispositivi, con il token di accesso, all’indirizzo qui sotto e da nessun’altra parte. Nulla va a un cloud. Sbloccare una porta, disattivare un allarme o aprire un garage chiede sempre prima la tua conferma.',
  "What it's good at": 'In cosa è bravo',
  'What should Sidekick be able to use?': 'Che cosa deve poter usare Sidekick?',
  'What the camera saw': 'Ciò che ha visto la fotocamera',
  'When, e.g. “next Tuesday at 3” (optional)':
    'Quando, ad es. «martedì prossimo alle 15» (facoltativo)',
  'While it is on, Android shows a notice that the service can see what is on your screen, and Sidekick shows a notification with a Pause button. Some apps hide their text from every app that is not a screen reader; Sidekick cannot read those.':
    'Finché è attivo, Android mostra un avviso che il servizio può vedere ciò che c’è sullo schermo, e Sidekick mostra una notifica con un pulsante Pausa. Alcune app nascondono il loro testo a ogni app che non sia uno screen reader; Sidekick non può leggerle.',
  'Wikipedia text is CC BY-SA 4.0; news headlines from GDELT (gdeltproject.org) link to the publisher.':
    'Il testo di Wikipedia è CC BY-SA 4.0; i titoli delle notizie di GDELT (gdeltproject.org) rimandano all’editore.',
  'Working out time left…': 'Calcolo del tempo rimanente…',
  'Works offline': 'Funziona offline',
  'Write a note': 'Scrivi una nota',
  'Write something to keep': 'Scrivi qualcosa da conservare',
  Yes: 'Sì',
  You: 'Tu',
  'You are off the record, so nothing can be kept right now.':
    'Sei in modalità riservata, quindi al momento non si può conservare nulla.',
  'Your data stays on your phone': 'I tuoi dati restano sul tuo telefono',
  'Your iPhone has its own on-device speech and voices. Translating text needs nothing to download. Add a language’s dictation under Settings → General → Keyboard → Dictation and its voice under Accessibility → Spoken Content.':
    'Il tuo iPhone ha il proprio riconoscimento vocale e le proprie voci sul dispositivo. Tradurre testo non richiede download. Aggiungi la dettatura di una lingua in Impostazioni → Generali → Tastiera → Dettatura e la sua voce in Accessibilità → Contenuto parlato.',
  'Your phone blocks this (Advanced Protection or a restriction), so it cannot be turned on.':
    'Il tuo telefono lo blocca (Protezione avanzata o una restrizione), quindi non può essere attivato.',
  'Your places': 'I tuoi luoghi',
  'Your routines ({n} of {max})': 'Le tue routine ({n} di {max})',
  'agreed to notes': 'ha accettato le note',
  'build {n}': 'build {n}',
  'call someone after you confirm on a card':
    'chiamare qualcuno dopo la tua conferma su una scheda',
  'failed.': 'non riuscito.',
  'failed:': 'non riuscito:',
  fast: 'veloce',
  'find a number or email when you say a name': 'trovare un numero o un’email quando dici un nome',
  'find and show photos when you ask': 'trovare e mostrare foto quando lo chiedi',
  'last ran {when}': 'ultima esecuzione {when}',
  medium: 'medio',
  'not available': 'non disponibile',
  paused: 'in pausa',
  photo: 'foto',
  'play songs and videos in your music apps': 'riprodurre brani e video nelle tue app di musica',
  'read what you missed and answer messages after you confirm; show reminders':
    'leggere ciò che ti sei perso e rispondere ai messaggi dopo la tua conferma; mostrare i promemoria',
  'say where you are and what is near': 'dire dove sei e che cosa c’è nei dintorni',
  selected: 'selezionato',
  slower: 'più lento',
  'tell you what is coming up and add events after you confirm':
    'dirti che cosa è in arrivo e aggiungere eventi dopo la tua conferma',
  to: '–',
  'write an email in your email app, ready for you to send':
    'scrivere un’email nella tua app di posta, pronta da inviare',
  '{name} is forgotten. This can’t be undone.':
    '{name} viene dimenticato. Questa azione non può essere annullata.',
  '{notes} notes, {files} passages read, {events} events, {notifications} notifications kept.':
    '{notes} note, {files} passaggi letti, {events} eventi, {notifications} notifiche conservate.',
  '{n} days': '{n} giorni',
  '{n} downloads take about {size} on this phone. {free} is free.':
    '{n} download occupano circa {size} su questo telefono. {free} sono liberi.',
  '{n} kept screens will be deleted from this phone. This can’t be undone.':
    '{n} schermate conservate verranno eliminate da questo telefono. Questa azione non può essere annullata.',
  '1 kept screen will be deleted from this phone. This can’t be undone.':
    '1 schermata conservata verrà eliminata da questo telefono. Questa azione non può essere annullata.',
  '{n} lines': '{n} righe',
  '1 line': '1 riga',
  '{n} memories': '{n} ricordi',
  '{n} passages read.': '{n} passaggi letti.',
  '1 passage read.': '1 passaggio letto.',
  '{n} positions kept.': '{n} posizioni conservate.',
  '1 position kept.': '1 posizione conservata.',
  '{n} screens kept.': '{n} schermate conservate.',
  '{phone} · {speed} for AI': '{phone} · {speed} per l’IA',
  '"{word}" can\'t be used as a wake word (unsupported letters). Keeping "{kept}".':
    '«{word}» non può essere usata come parola di attivazione (lettere non supportate). Resta «{kept}».',
  'App password': 'Password per app',
  'Ask Sidekick to read your newest mail, find a message, or write a draft, using your own mailbox.':
    'Chiedi a Sidekick di leggere la tua posta più recente, trovare un messaggio o scrivere una bozza, usando la tua casella.',
  'Connected. Mail is on: ask about your mail in the chat.':
    'Connesso. La posta è attiva: chiedi della tua posta nella chat.',
  'Incoming mail server (IMAP)': 'Server di posta in arrivo (IMAP)',
  'Mail works on Android only for now: this phone cannot connect a mailbox.':
    'La posta per ora funziona solo su Android: questo telefono non può collegare una casella.',
  'Outgoing mail server (SMTP), if different': 'Server di posta in uscita (SMTP), se diverso',
  'Paste the app password': 'Incolla la password per app',
  'Sidekick connects to the servers you type below and to nothing else, always encrypted, and only while you ask. Your mail is read on this phone and is not kept; the password stays in the secure keystore, not in exports or backups. Nothing is sent or saved to your mailbox until you tap Send or Save to Drafts on the card showing the mail.':
    'Sidekick si collega solo ai server che scrivi qui sotto, sempre cifrato e solo quando chiedi. La tua posta viene letta su questo telefono e non viene conservata; la password resta nell’archivio sicuro, non nelle esportazioni né nei backup. Nulla viene inviato o salvato nella tua casella finché non tocchi Invia o Salva nelle bozze sulla scheda con la posta.',
  'The mail settings and password were removed from this phone.':
    'Le impostazioni della posta e la password sono state rimosse da questo telefono.',
  'Use an app password made in your mail account’s security page, not your main password. Port 993 (SSL/TLS) is used for incoming mail unless you add another, such as imap.example.org:993; outgoing uses 465, or add :587 for STARTTLS.':
    'Usa una password per app creata nella pagina di sicurezza del tuo account di posta, non la password principale. Per la posta in arrivo si usa la porta 993 (SSL/TLS) a meno che tu ne aggiunga un’altra, come imap.example.org:993; in uscita si usa la 465, oppure aggiungi :587 per STARTTLS.',
  'User name': 'Nome utente',
  'your email address': 'il tuo indirizzo e-mail',
  '(auto)': '(auto)',
  '1 file': '1 file',
  '1 hour': '1 ora',
  '1 message is waiting its turn.': '1 messaggio aspetta il suo turno.',
  '1 message, up to the latest.': '1 messaggio, fino all’ultimo.',
  '1 minute': '1 minuto',
  '1 minute ago': '1 minuto fa',
  '1 photo': '1 foto',
  'A document, spreadsheet, picture, recording, video or any file to ask about':
    'Un documento, un foglio di calcolo, un’immagine, una registrazione, un video o qualsiasi file su cui fare una domanda',
  'A message can carry up to {n} photos and files.':
    'Un messaggio può contenere fino a {n} foto e file.',
  'About “{subject}”': 'Su «{subject}»',
  'Adding in {n} s': 'Aggiunta tra {n} s',
  'Saving in {n} s': 'Salvataggio tra {n} s',
  'Allow the camera to capture.': 'Consenti alla fotocamera di scattare.',
  'Answer ready': 'Risposta pronta',
  'Answer: {text}': 'Risposta: {text}',
  'Answered in {n} s': 'Risposto in {n} s',
  'As a PDF': 'Come PDF',
  'As text': 'Come testo',
  'Ask anything, or tap the camera.': 'Chiedi quello che vuoi o tocca la fotocamera.',
  'Asked Sidekick': 'Ha chiesto a Sidekick',
  'Asking about the part you picked': 'Domanda sulla parte scelta',
  'Asking about the shared picture': 'Domanda sull’immagine condivisa',
  'Asking about your screen': 'Domanda sul tuo schermo',
  'Asking about your screen (text only)': 'Domanda sul tuo schermo (solo testo)',
  'At {time}': 'A {time}',
  'Attached: {name}': 'Allegato: {name}',
  'Back camera': 'Fotocamera posteriore',
  Call: 'Chiama',
  'Calling in {n} s': 'Chiamata tra {n} s',
  'Camera memory is off': 'La memoria della fotocamera è disattivata',
  'Camera permission is needed.': 'Serve il permesso per la fotocamera.',
  Cancelled: 'Annullato',
  'Captured · keep holding to add a voice note':
    'Scattata · continua a tenere premuto per aggiungere una nota vocale',
  Copied: 'Copiato',
  Copy: 'Copia',
  "Couldn't connect. Check your internet and try again.":
    'Impossibile connettersi. Controlla la connessione a internet e riprova.',
  "Couldn't cut that part out.": 'Non è stato possibile ritagliare quella parte.',
  "Couldn't hear you. {reason}": 'Non sono riuscito a sentirti. {reason}',
  "Couldn't keep that.": 'Non è stato possibile conservarlo.',
  "Couldn't open the file picker.": 'Non è stato possibile aprire il selettore di file.',
  "Couldn't read the screen (the app on screen may block it, or Read the screen text is off in Settings).":
    'Non è stato possibile leggere lo schermo (l’app sullo schermo potrebbe bloccarlo, oppure «Leggi il testo dello schermo» è disattivato nelle impostazioni).',
  "Couldn't save the sheet.": 'Non è stato possibile salvare il foglio.',
  "Couldn't save. {reason}": 'Salvataggio non riuscito. {reason}',
  "Couldn't start listening. {reason}": 'Non è stato possibile iniziare ad ascoltare. {reason}',
  "Couldn't start the live camera.": 'Non è stato possibile avviare la fotocamera dal vivo.',
  "Couldn't take the photo. {reason}": 'Non è stato possibile scattare la foto. {reason}',
  "Couldn't take the video. {reason}": 'Non è stato possibile girare il video. {reason}',
  'Delete this exchange?': 'Eliminare questo scambio?',
  'Delete this moment?': 'Eliminare questo momento?',
  'Deleted that moment.': 'Momento eliminato.',
  'Deleted. The chat’s summary is being written again without it.':
    'Eliminato. Il riassunto della chat viene riscritto senza di esso.',
  'Deleted. The chat’s summary was cleared, as it could have held it.':
    'Eliminato. Il riassunto della chat è stato cancellato, perché poteva contenerlo.',
  "Didn't work": 'Non è andata a buon fine',
  Document: 'Documento',
  'E-book': 'E-book',
  'Earlier conversation': 'Conversazione precedente',
  Editing: 'Modifica',
  'Editing a queued message: it waits until you send.':
    'Modifica di un messaggio in coda: attende finché non lo invii.',
  'Editing your last question: sending replaces it and its answer.':
    'Modifica dell’ultima domanda: inviandola sostituisce la domanda e la sua risposta.',
  'Email it': 'Invia per e-mail',
  File: 'File',
  'File {i} of {n}: {status}': 'File {i} di {n}: {status}',
  'From earlier in this chat, {day}: {quote}. Go to it':
    'Da prima in questa chat, {day}: {quote}. Vai lì',
  'From your memory · {label}': 'Dalla tua memoria · {label}',
  'Front camera': 'Fotocamera anteriore',
  'Getting ready, sends by itself': 'In preparazione, si invia da solo',
  'Getting ready…': 'In preparazione…',
  'Getting ready, about {n} s…': 'In preparazione, circa {n} s…',
  'Thinking…': 'Sto pensando…',
  'Loading the model…': 'Caricamento del modello…',
  'Loading model…': 'Caricamento del modello…',
  'Testing {chip} (first run only)…': 'Prova di {chip} (solo al primo avvio)…',
  'How can I help?': 'Come posso aiutarti?',
  'I couldn’t make the file.': 'Non sono riuscito a creare il file.',
  'I couldn’t read that to answer. Try sending it again.':
    'Non sono riuscito a leggerlo per rispondere. Prova a inviarlo di nuovo.',
  "I didn't catch that.": 'Non ho capito.',
  "I stopped to listen, but didn't catch what you said. Please say it again.":
    'Mi sono fermato per ascoltare, ma non ho capito cosa hai detto. Ripetilo, per favore.',
  'Instructions only: nothing around you is transcribed; say “Sidekick …” or hold the mic.':
    'Solo istruzioni: nulla di ciò che ti circonda viene trascritto; di’ «Sidekick …» o tieni premuto il microfono.',
  'Interrupted — check before trying again.': 'Interrotto: controlla prima di riprovare.',
  'It waits until this answer is finished': 'Attende che questa risposta sia finita',
  'Keep it': 'Conserva',
  'Let go to send, slide away to keep': 'Rilascia per inviare, scorri via per conservare',
  'Let go when done': 'Rilascia quando hai finito',
  'Listen is on with Instructions only: I wait for {wake} and nothing else around you is written down or kept. {ask}':
    'L’ascolto è attivo solo per le istruzioni: aspetto {wake} e nient’altro di ciò che ti circonda viene scritto o conservato. {ask}',
  'Listen is on: I write down what is said around you and keep it, with short notes of each conversation, in Memory (the menu at the top left). {ask} Anything else you say is kept, not answered.':
    'L’ascolto è attivo: scrivo ciò che si dice intorno a te e lo conservo, con brevi note di ogni conversazione, in Memoria (il menu in alto a sinistra). {ask} Tutto il resto che dici viene conservato, ma non ricevi risposta.',
  'Listen is on: what is said around you is shown here as it is heard, but not kept. {ask} Anything else you say is not answered.':
    'L’ascolto è attivo: ciò che si dice intorno a te viene mostrato qui mentre lo sento, ma non viene conservato. {ask} Tutto il resto che dici non riceve risposta.',
  'Listening paused. Tap to resume.': 'Ascolto in pausa. Tocca per riprendere.',
  'Listening {time}': 'Ascolto {time}',
  'Listening, tap when done': 'Sto ascoltando, tocca quando hai finito',
  'Listening. {hint}': 'Sto ascoltando. {hint}',
  'Long-press to select text': 'Tieni premuto per selezionare il testo',
  'Look it up online': 'Cercalo online',
  'Microphone permission is needed.': 'Serve il permesso per il microfono.',
  'New conversation, {gap}': 'Nuova conversazione, {gap}',
  Next: 'Prossimo',
  'No screenshot to save (the app on screen may block them).':
    'Nessuno screenshot da salvare (l’app sullo schermo potrebbe bloccarli).',
  'Not keeping video: storage is low. {cam}':
    'Video non conservato: lo spazio è quasi esaurito. {cam}',
  'Nothing heard yet.': 'Ancora niente di sentito.',
  'Nothing you say here is saved.': 'Nulla di ciò che dici qui viene salvato.',
  Notification: 'Notifica',
  'Off the record: nothing is saved. Leave it to save photos.':
    'Riservato: non viene salvato nulla. Esci per salvare le foto.',
  Offline: 'Offline',
  'Offline · no internet': 'Offline · nessun internet',
  'Offline: answers come only from this phone. Tap to allow online lookup.':
    'Offline: le risposte vengono solo da questo telefono. Tocca per consentire la ricerca online.',
  'Offline: no internet. Answers come only from this phone.':
    'Offline: nessun internet. Le risposte vengono solo da questo telefono.',
  'One-time setup': 'Configurazione una tantum',
  Online: 'Online',
  'Online: questions may be looked up on Wikipedia and DuckDuckGo. Tap to go offline.':
    'Online: le domande possono essere cercate su Wikipedia e DuckDuckGo. Tocca per passare offline.',
  'Only hear what I say to Sidekick': 'Ascolta solo ciò che dico a Sidekick',
  'Open saved facts': 'Apri i fatti salvati',
  'Open {title}': 'Apri {title}',
  'Opening the browser…': 'Apertura del browser…',
  'Opening the file…': 'Apertura del file…',
  'Opens in your browser': 'Si apre nel tuo browser',
  'Opens your email app with a draft saying the reason and what was asked for. You can change it before sending; the picture isn’t attached. Reports help make the picture tool safer.':
    'Apre la tua app di posta con una bozza che indica il motivo e cosa era stato chiesto. Puoi modificarla prima di inviare; l’immagine non è allegata. Le segnalazioni aiutano a rendere lo strumento per le immagini più sicuro.',
  PDF: 'PDF',
  'PDF · {name}': 'PDF · {name}',
  'Pause when done': 'Fai una pausa quando hai finito',
  'Paused while the phone is locked': 'In pausa mentre il telefono è bloccato',
  'Paused. {cam} is not filming': 'In pausa. {cam} non sta riprendendo',
  'Person {n}': 'Persona {n}',
  'Photo {name}': 'Foto {name}',
  Picture: 'Immagine',
  'Picture Sidekick drew': 'Immagine disegnata da Sidekick',
  'Picture from {time}': 'Immagine delle {time}',
  'Play video {name}': 'Riproduci il video {name}',
  'Play video {name}, {length}': 'Riproduci il video {name}, {length}',
  Queued: 'In coda',
  'Reading the recording': 'Lettura della registrazione',
  'Reading the screen…': 'Lettura dello schermo…',
  'Reading the video': 'Lettura del video',
  'Reading {name}…': 'Lettura di {name}…',
  'Reading {name}… {pct}%': 'Lettura di {name}… {pct}%',
  'Reading… {pct}%': 'Lettura… {pct}%',
  Recording: 'Registrazione',
  'Recording · {name}': 'Registrazione · {name}',
  'Remove {label}': 'Rimuovi {label}',
  'Report this picture': 'Segnala questa immagine',
  'Routine: {name}': 'Routine: {name}',
  'Saved photo': 'Foto salvata',
  'Saved photo with note: “{note}”': 'Foto salvata con nota: «{note}»',
  'Saved screenshot': 'Screenshot salvato',
  'Scheduling in {n} s': 'Programmazione tra {n} s',
  Screen: 'Schermo',
  'Search with Google Lens': 'Cerca con Google Lens',
  'Selected text · {text}': 'Testo selezionato · {text}',
  'Send now': 'Invia ora',
  'Send the report?': 'Inviare la segnalazione?',
  'Sending in {n} s': 'Invio tra {n} s',
  'Share as PDF': 'Condividi come PDF',
  'Share as a Word file': 'Condividi come file Word',
  'Share chat from here': 'Condividi la chat da qui',
  'Share the PDF anyway': 'Condividi comunque il PDF',
  'Share {name}': 'Condividi {name}',
  'Shared to Sidekick. Keep it to ask about later?':
    'Condiviso con Sidekick. Conservarlo per chiedere più tardi?',
  'Show what is heard, here': 'Mostra qui ciò che viene sentito',
  'Show {n} more': 'Mostra altri {n}',
  'Shows what was said before': 'Mostra ciò che è stato detto prima',
  "Sidekick couldn't read or save that just now. Try again.":
    'Sidekick non è riuscito a leggere o salvare questo adesso. Riprova.',
  'Sidekick downloads its AI once ({size}, best on Wi-Fi), then runs on this phone.':
    'Sidekick scarica la sua IA una sola volta ({size}, meglio con il Wi-Fi) e poi funziona su questo telefono.',
  'Sidekick needs your permission for that. You can allow it in Settings.':
    'Sidekick ha bisogno del tuo permesso per farlo. Puoi concederlo nelle impostazioni.',
  Slides: 'Diapositive',
  'Slowed down to save battery': 'Rallentato per risparmiare batteria',
  'Slowed down: the phone is short of memory': 'Rallentato: al telefono manca memoria',
  'Slowed down: the phone is warm': 'Rallentato: il telefono è caldo',
  'Some letters here can’t be shown in a PDF made on the phone (they would show as “?”). A Word file keeps every script.':
    'Alcune lettere qui non possono essere mostrate in un PDF creato sul telefono (apparirebbero come «?»). Un file Word mantiene ogni alfabeto.',
  'Something went wrong answering that. Try again.':
    'Qualcosa è andato storto nel rispondere. Riprova.',
  'Something went wrong. Try again.': 'Qualcosa è andato storto. Riprova.',
  'A file Sidekick needs arrived damaged or changed, so it was deleted. Try again, on Wi-Fi if you can.':
    'Un file necessario a Sidekick è arrivato danneggiato o modificato ed è stato eliminato. Riprova, se puoi con il Wi-Fi.',
  'Sorry, looking at the picture took too long on this phone, so I stopped. Please try again, or ask about the text in it.':
    'Scusa, guardare l’immagine ha richiesto troppo tempo su questo telefono, quindi mi sono fermato. Riprova, oppure chiedi del testo che contiene.',
  'Sorry, that took too long on this phone, so I stopped. Please try again.':
    'Scusa, ci è voluto troppo tempo su questo telefono, quindi mi sono fermato. Riprova.',
  'Sources · {n}': 'Fonti · {n}',
  Spreadsheet: 'Foglio di calcolo',
  'Stopped.': 'Interrotto.',
  'Stops listening and asks what you said': 'Smette di ascoltare e chiede ciò che hai detto',
  'Stops listening and sends what you said': 'Smette di ascoltare e invia ciò che hai detto',
  'Stops listening and sends what you said. It waits until this answer is finished.':
    'Smette di ascoltare e invia ciò che hai detto. Attende che questa risposta sia finita.',
  'Stops listening. Your words stay in the box to edit or send.':
    'Smette di ascoltare. Le tue parole restano nella casella, da modificare o inviare.',
  'Stops the answer being written': 'Ferma la scrittura della risposta',
  'Subject: {subject}': 'Oggetto: {subject}',
  Talk: 'Parla',
  'Tap Send when done': 'Tocca Invia quando hai finito',
  'Tap the mic when done': 'Tocca il microfono quando hai finito',
  'Tap to stop reading aloud. Long-press to select text':
    'Tocca per fermare la lettura ad alta voce. Tieni premuto per selezionare il testo',
  'Tap to talk, then tap Send. Or hold to talk and let go to send.':
    'Tocca per parlare, poi tocca Invia. Oppure tieni premuto per parlare e rilascia per inviare.',
  'Tell the developer this picture is harmful or wrong':
    'Segnala allo sviluppatore che questa immagine è dannosa o sbagliata',
  Text: 'Testo',
  'That app is no longer waiting for the text. Copy it instead.':
    'Quell’app non attende più il testo. Copialo invece.',
  "The AI didn't load. {reason}": 'L’IA non si è caricata. {reason}',
  'The answer is in Sidekick on your phone.': 'La risposta è in Sidekick sul tuo telefono.',
  'The photo that would be sent to Google Lens': 'La foto che verrebbe inviata a Google Lens',
  'The picture, the video of it and what was written down about it are removed from this phone.':
    'L’immagine, il suo video e ciò che è stato annotato vengono rimossi da questo telefono.',
  'The question and its answer leave the chat and memory.':
    'La domanda e la sua risposta escono dalla chat e dalla memoria.',
  'The question and its answer leave the chat and memory. If the chat’s running summary held it, the summary is written again from what is left.':
    'La domanda e la sua risposta escono dalla chat e dalla memoria. Se il riassunto della chat le conteneva, viene riscritto con ciò che resta.',
  'The video file is no longer on this phone, so it can’t be played here.':
    'Il file video non è più su questo telefono, quindi non può essere riprodotto qui.',
  "There isn't enough room on this phone. Free some space, then try again.":
    'Non c’è abbastanza spazio su questo telefono. Libera un po’ di spazio e riprova.',
  'Thought {n} s': 'Ha pensato {n} s',
  'To ask me something, say {wake} first, or use the mic or the keyboard.':
    'Per chiedermi qualcosa, di’ prima {wake}, oppure usa il microfono o la tastiera.',
  'To: {recipients}': 'A: {recipients}',
  Today: 'Oggi',
  'Transcribing…': 'Trascrizione…',
  'Turning it into text on this phone… {pct}%. You can leave the app; it carries on.':
    'Conversione in testo su questo telefono… {pct}%. Puoi uscire dall’app; continua da solo.',
  'Turning its speech into text on this phone… {pct}%. You can leave the app; it carries on.':
    'Conversione del parlato in testo su questo telefono… {pct}%. Puoi uscire dall’app; continua da solo.',
  'USB camera': 'Fotocamera USB',
  'Version {i} of {n}': 'Versione {i} di {n}',
  'Video still': 'Fotogramma del video',
  'Video · {name}': 'Video · {name}',
  'Voice chat ended: I heard nothing.': 'Chat vocale terminata: non ho sentito nulla.',
  'Voice {id}': 'Voce {id}',
  'Waiting for internet: sends by itself': 'In attesa di internet: si invia da solo',
  'Watching. {cam}': 'Osservando. {cam}',
  'Web page': 'Pagina web',
  'Web page · {name}': 'Pagina web · {name}',
  'What is wrong with it?': 'Cosa c’è che non va?',
  'Word document': 'Documento Word',
  Yesterday: 'Ieri',
  'Your note': 'La tua nota',
  Zip: 'Zip',
  'a video link': 'un link video',
  'answered in {n} s': 'ha risposto in {n} s',
  'at {time}': 'alle {time}',
  'just now': 'proprio ora',
  'low {temp}': 'min. {temp}',
  'not saved': 'non salvato',
  'not sent': 'non inviato',
  'yesterday at {time}': 'ieri alle {time}',
  '{action} in {app}': '{action} in {app}',
  '{a} and {b}': '{a} e {b}',
  '{day} at {time}': '{day} alle {time}',
  '{error} Close it with the ✕ to ask about something else.':
    '{error} Chiudilo con la ✕ per chiedere altro.',
  '{hours} {minutes} later': '{hours} {minutes} dopo',
  '{h} h later': '{h} h dopo',
  '{h} h {m} min later': '{h} h {m} min dopo',
  '{i} of {n} · {question}': '{i} di {n} · {question}',
  '{label} attached': '{label} allegata',
  '{label}, available in a moment': '{label}, disponibile tra un momento',
  '{label}. Hide the sources': '{label}. Nascondi le fonti',
  '{label}. Show the sources': '{label}. Mostra le fonti',
  '{lens} camera': 'Fotocamera {lens}',
  '{n} files': '{n} file',
  '{n} hours': '{n} ore',
  '{n} messages are waiting their turn.': '{n} messaggi aspettano il loro turno.',
  '{n} messages, up to the latest.': '{n} messaggi, fino all’ultimo.',
  '{n} min ago': '{n} min fa',
  '{n} min later': '{n} min dopo',
  '{n} minutes': '{n} minuti',
  '{n} minutes ago': '{n} minuti fa',
  '{reason}. {cam}': '{reason}. {cam}',
  '{span} later': '{span} dopo',
  '{status} · {n} s': '{status} · {n} s',
  '{type} · {name}': '{type} · {name}',
  '{who}, {when}: {text}': '{who}, {when}: {text}',
  '…and {n} more': '… e altri {n}',
  'Listening for “{phrase}”': 'In ascolto di «{phrase}»',
  '24 more European languages heard and translated into English (0.5 GB on Wi-Fi).':
    'Altre 24 lingue europee vengono ascoltate e tradotte in inglese (0,5 GB con il Wi-Fi).',
  '480p video (about 0.27 GB an hour) and fewer frames, for longer on one charge.':
    'Video a 480p (circa 0,27 GB all’ora) e meno fotogrammi, per durare di più con una carica.',
  'A SearXNG address (https) used for online lookups; empty for none.':
    'Un indirizzo SearXNG (https) usato per le ricerche online; vuoto per nessuno.',
  'A Sidekick keyboard with a microphone: tap it and speak to type in any app (switched on in the phone’s keyboard settings).':
    'Una tastiera Sidekick con microfono: toccalo e parla per scrivere in qualsiasi app (si attiva nelle impostazioni della tastiera del telefono).',
  'A card asks first each time Sidekick reads or uses another app or phone function; sending, sharing or deleting always asks, even when this is off.':
    'Una scheda chiede prima ogni volta che Sidekick legge o usa un’altra app o funzione del telefono; inviare, condividere o eliminare chiede sempre, anche se questa opzione è disattivata.',
  'A light tick on send, cancel and when listening starts.':
    'Un leggero tocco all’invio, all’annullamento e quando inizia l’ascolto.',
  'A plugged-in USB camera or the phone camera.':
    'Una fotocamera USB collegata o la fotocamera del telefono.',
  'A read-only copy of your contacts, for numbers and naming voices.':
    'Una copia di sola lettura dei tuoi contatti, per i numeri e per dare un nome alle voci.',
  'A searchable memory copy of events; asking about your calendar works without it.':
    'Una copia degli eventi nella memoria, con ricerca; chiedere del tuo calendario funziona anche senza.',
  'A shortcut with that name in the Shortcuts app':
    'Un comando rapido con quel nome nell’app Comandi rapidi',
  'Add a folder (the folder picker opens) or remove one by name.':
    'Aggiungi una cartella (si apre il selettore di cartelle) o rimuovine una per nome.',
  'Add a photo folder (the folder picker opens) or remove one by name.':
    'Aggiungi una cartella di foto (si apre il selettore di cartelle) o rimuovine una per nome.',
  'Add and change events': 'Aggiungi e modifica eventi',
  'Add files (the file picker opens) or remove one by name.':
    'Aggiungi file (si apre il selettore di file) o rimuovine uno per nome.',
  'Add the Ask Sidekick tile.': 'Aggiungi il riquadro «Chiedi a Sidekick».',
  'Add the Sidekick widget.': 'Aggiungi il widget di Sidekick.',
  'Add the place you are at now, or remove one by name.':
    'Aggiungi il luogo in cui sei adesso o rimuovine uno per nome.',
  'After a 5 s countdown, at once, or ask first.':
    'Dopo un conto alla rovescia di 5 s, subito o chiedendo prima.',
  'After you tap the mic, stop listening when you pause for a few seconds.':
    'Dopo aver toccato il microfono, smette di ascoltare quando fai una pausa di qualche secondo.',
  'Alarms and timers': 'Sveglie e timer',
  'All memories, people, facts, photos, video, settings and models.':
    'Tutti i ricordi, le persone, i fatti, le foto, i video, le impostazioni e i modelli.',
  'An encrypted backup file to keep, and restoring from one.':
    'Un file di backup cifrato da conservare e il ripristino da uno.',
  'An iPhone doesn’t let an app read the sound of another app or of a call, so I can’t subtitle what the phone is playing. Live captions can show what the microphone hears, so play it out loud next to the phone.':
    'Un iPhone non permette a un’app di leggere l’audio di un’altra app o di una chiamata, quindi non posso sottotitolare ciò che il telefono sta riproducendo. I sottotitoli in tempo reale possono mostrare ciò che sente il microfono: riproducilo ad alta voce vicino al telefono.',
  'Android asks before Sidekick may read what the phone is playing. You said no, so subtitles are off. Tap Start to be asked again.':
    'Android chiede il permesso prima che Sidekick possa leggere ciò che il telefono sta riproducendo. Hai detto no, quindi i sottotitoli sono disattivati. Tocca Avvia per essere interpellato di nuovo.',
  'Android gives the phone’s playing sound only to apps with the microphone permission. Allow the microphone for Sidekick, then tap Start.':
    'Android fornisce l’audio riprodotto dal telefono solo alle app con il permesso del microfono. Consenti il microfono a Sidekick, poi tocca Avvia.',
  'Android only': 'Solo Android',
  'Android’s Alarms & reminders permission, so nothing runs late.':
    'Il permesso «Sveglie e promemoria» di Android, così nulla parte in ritardo.',
  'Answer about birthdays': 'Rispondi sui compleanni',
  'Answer about your steps, distance, sleep, heart rate and workouts from the phone’s health data.':
    'Rispondi su passi, distanza, sonno, battito cardiaco e allenamenti usando i dati di salute del telefono.',
  'Answer about your steps, distance, sleep, heart rate and workouts from the phone’s health data. Read when you ask; nothing is stored or sent.':
    'Rispondi su passi, distanza, sonno, battito cardiaco e allenamenti usando i dati di salute del telefono. Letti quando chiedi; nulla viene salvato o inviato.',
  'Answer from your calendar and add or change events after you confirm.':
    'Rispondi dal tuo calendario e aggiungi o modifica eventi dopo la tua conferma.',
  'Apple Health permission for each kind of data (asked the first time)':
    'Permesso di Apple Salute per ogni tipo di dati (richiesto la prima volta)',
  'Apple Home didn’t give me your home. Allow Sidekick under Settings → Privacy & Security → HomeKit, and check the home is set up in the Home app.':
    'Apple Casa non mi ha fornito la tua casa. Consenti Sidekick in Impostazioni → Privacy e sicurezza → HomeKit e controlla che la casa sia configurata nell’app Casa.',
  'Apple Home refused that.': 'Apple Casa lo ha rifiutato.',
  'Ask me, allow, or Wi-Fi only.': 'Chiedermi, consentire o solo Wi-Fi.',
  'Audio for listening back (about 7 MB an hour of speech).':
    'Audio da riascoltare (circa 7 MB per ora di parlato).',
  'Back up to Google Drive': 'Backup su Google Drive',
  'Battery, storage and phone status': 'Batteria, spazio e stato del telefono',
  'Battery, storage, memory, what is switched on (Bluetooth, Wi-Fi, sound, display), steps and screen time when you ask; read or copy the clipboard; ring the phone when you can’t find it.':
    'Batteria, spazio, memoria, cosa è attivo (Bluetooth, Wi-Fi, suono, schermo), passi e tempo di utilizzo quando chiedi; leggere o copiare gli appunti; far suonare il telefono quando non lo trovi.',
  'Calendar permission (asked the first time)':
    'Permesso per il calendario (richiesto la prima volta)',
  'Call someone after you tap Call.': 'Chiama qualcuno dopo che tocchi Chiama.',
  'Call straight away (no dialler step)': 'Chiama subito (senza passare dal tastierino)',
  'Camera frames remembered each second.': 'Fotogrammi della fotocamera ricordati ogni secondo.',
  'Camera, headphone or phone microphone.':
    'Microfono della fotocamera, delle cuffie o del telefono.',
  'Captions need a newer version of the app.':
    'I sottotitoli richiedono una versione più recente dell’app.',
  'Save, change and delete contacts (you confirm each one)':
    'Salva, modifica ed elimina contatti (confermi ciascuno)',
  'Contacts permission (asked the first time)':
    'Permesso per i contatti (richiesto la prima volta)',
  'Control playback': 'Controlla la riproduzione',
  'Copy all your data to a folder you choose.':
    'Copia tutti i tuoi dati in una cartella a tua scelta.',
  'Delete what Sidekick learned of how you sound; it learns it again from your next questions.':
    'Elimina ciò che Sidekick ha imparato su come suoni; lo reimpara dalle tue prossime domande.',
  'Delete what was read from your photos; it is read again, newest first.':
    'Elimina ciò che è stato letto dalle tue foto; viene riletto, partendo dalle più recenti.',
  'Do Not Disturb': 'Non disturbare',
  'Do Not Disturb access and "Modify system settings" (asked the first time)':
    'Accesso a «Non disturbare» e «Modifica impostazioni di sistema» (richiesto la prima volta)',
  'Download better AI models on Wi-Fi while charging and switch automatically.':
    'Scarica modelli di IA migliori con il Wi-Fi durante la ricarica e passa automaticamente.',
  'Email (Gmail)': 'E-mail (Gmail)',
  Event: 'Evento',
  'Events you ask for: added after a 5 s countdown, at once, or ask first (messages, emails and calls always wait for your tap).':
    'Eventi che chiedi: aggiunti dopo un conto alla rovescia di 5 s, subito o chiedendo prima (messaggi, e-mail e chiamate aspettano sempre il tuo tocco).',
  'Every remembered position and the town names on memories.':
    'Ogni posizione ricordata e i nomi delle località sui ricordi.',
  'Everything from the last few minutes or hours, or from between two times.':
    'Tutto degli ultimi minuti od ore, o tra due orari.',
  'Everything from the last hour.': 'Tutto dell’ultima ora.',
  'Everything from today.': 'Tutto di oggi.',
  'Everything kept from notes, folders, calendar, contacts or notifications.':
    'Tutto ciò che è conservato da note, cartelle, calendario, contatti o notifiche.',
  'Face ID or the iPhone’s passcode to open Sidekick.':
    'Face ID o il codice dell’iPhone per aprire Sidekick.',
  'Face, fingerprint or the phone’s PIN to open Sidekick.':
    'Volto, impronta o PIN del telefono per aprire Sidekick.',
  'Find my phone (rings for 30 s)': 'Trova il mio telefono (suona per 30 s)',
  'Find numbers and email addresses for the people you name, and change or delete a contact after you confirm.':
    'Trova numeri e indirizzi e-mail delle persone che nomini e modifica o elimina un contatto dopo la tua conferma.',
  'Find photos and screenshots by what they show and the words in them.':
    'Trova foto e screenshot da ciò che mostrano e dalle parole che contengono.',
  'Frees 0.7 GB; pictures already made stay.': 'Libera 0,7 GB; le immagini già create restano.',
  'Google Tasks': 'Google Tasks',
  'Google could not be reached. Check the internet and try again.':
    'Impossibile raggiungere Google. Controlla internet e riprova.',
  'Google does not recognise this build of Sidekick (its app name and signing key are not registered for Google sign-in), so it cannot connect. Builds from the store can.':
    'Google non riconosce questa versione di Sidekick (il nome dell’app e la chiave di firma non sono registrati per l’accesso con Google), quindi non può connettersi. Le versioni dello store possono.',
  'Google sign-in failed, so it stays off.':
    'Accesso con Google non riuscito, quindi resta disattivato.',
  'Google sign-in is not available on this phone.':
    'L’accesso con Google non è disponibile su questo telefono.',
  'Google sign-in is not set up in this build.':
    'L’accesso con Google non è configurato in questa versione.',
  'Google sign-in was cancelled, so it stays off.':
    'Accesso con Google annullato, quindi resta disattivato.',
  'Headphones or the phone speaker.': 'Cuffie o altoparlante del telefono.',
  Health: 'Salute',
  'Health Connect, and its permission for each kind of data (asked the first time)':
    'Health Connect e il suo permesso per ogni tipo di dati (richiesto la prima volta)',
  'Higher reads small text better but answers more slowly.':
    'Più alto legge meglio il testo piccolo ma risponde più lentamente.',
  'How fast answers are spoken, 50% to 200%.':
    'Quanto velocemente vengono dette le risposte, dal 50% al 200%.',
  'I couldn’t reach Apple Home. Open the Home app and check the home and its hub (Apple TV or HomePod) are online.':
    'Non sono riuscito a raggiungere Apple Casa. Apri l’app Casa e controlla che la casa e il suo hub (Apple TV o HomePod) siano online.',
  'I couldn’t reach your Home Assistant box. Check that the phone is on your home Wi-Fi and the address in Settings → Connections → Smart home is right.':
    'Non sono riuscito a raggiungere il tuo Home Assistant. Controlla che il telefono sia sul Wi-Fi di casa e che l’indirizzo in Impostazioni → Connessioni → Casa intelligente sia corretto.',
  'In driving and walking mode, say who is calling and answer or decline when you say so.':
    'In modalità guida e camminata, dice chi sta chiamando e risponde o rifiuta quando lo dici.',
  'Keep photos you ask about, so later questions can look again.':
    'Conserva le foto su cui fai domande, così le domande successive possono riguardarle.',
  'Keep the text of other apps’ notifications.':
    'Conserva il testo delle notifiche delle altre app.',
  'Keep transcripts of what is said around you while listening.':
    'Conserva le trascrizioni di ciò che si dice intorno a te durante l’ascolto.',
  'Keep your Sidekick to-dos and reminders in step with Google Tasks, both ways.':
    'Mantieni le tue cose da fare e i promemoria di Sidekick allineati con Google Tasks, in entrambe le direzioni.',
  'Keep your Sidekick to-dos and reminders in step with Google Tasks, both ways. Sends only the to-do titles, dates and done state.':
    'Mantieni le tue cose da fare e i promemoria di Sidekick allineati con Google Tasks, in entrambe le direzioni. Vengono inviati solo i titoli, le date e lo stato di completamento.',
  'Languages whose speech model is kept for interpreting.':
    'Lingue il cui modello vocale viene conservato per l’interprete.',
  'Lets Sidekick add, read, tick off, change and delete reminders in the iPhone’s Reminders app; asked the first time you need it.':
    'Consente a Sidekick di aggiungere, leggere, spuntare, modificare ed eliminare promemoria nell’app Promemoria dell’iPhone; richiesto la prima volta che serve.',
  'Lets Sidekick change a contact’s number, email, name or company and delete a contact, each only after you confirm on a card; asked the first time you need it.':
    'Consente a Sidekick di modificare numero, e-mail, nome o azienda di un contatto ed eliminare un contatto, sempre solo dopo la tua conferma su una scheda; richiesto la prima volta che serve.',
  'Lets Sidekick change the screen brightness when you ask.':
    'Consente a Sidekick di cambiare la luminosità dello schermo quando lo chiedi.',
  'Lets Sidekick find and show your photos when you ask.':
    'Consente a Sidekick di trovare e mostrare le tue foto quando lo chiedi.',
  'Lets Sidekick find the number or email of a person you name.':
    'Consente a Sidekick di trovare il numero o l’e-mail di una persona che nomini.',
  'Lets Sidekick read and answer your messages and control music.':
    'Consente a Sidekick di leggere e rispondere ai tuoi messaggi e controllare la musica.',
  'Lets Sidekick read your calendar and change events after you confirm.':
    'Consente a Sidekick di leggere il tuo calendario e modificare eventi dopo la tua conferma.',
  'Lets Sidekick say where you are and what is near.':
    'Consente a Sidekick di dire dove sei e cosa c’è vicino.',
  'Lets Sidekick see how long each app was open, for screen time.':
    'Consente a Sidekick di vedere per quanto tempo è rimasta aperta ogni app, per il tempo di utilizzo.',
  'Lets Sidekick show reminders and answers that were waiting.':
    'Consente a Sidekick di mostrare promemoria e risposte che erano in attesa.',
  'Lets Sidekick start a call itself, after you confirm on a card.':
    'Consente a Sidekick di avviare da solo una chiamata, dopo la tua conferma su una scheda.',
  'Lets Sidekick switch Do Not Disturb on and off when you ask.':
    'Consente a Sidekick di attivare e disattivare «Non disturbare» quando lo chiedi.',
  'Listen is on: it keeps what it usually keeps. These captions are not saved unless you tap Keep.':
    'L’ascolto è attivo: conserva ciò che conserva di solito. Questi sottotitoli non vengono salvati a meno che tu non tocchi Conserva.',
  'Listening pauses every day between the start and end times.':
    'L’ascolto va in pausa ogni giorno tra l’ora di inizio e quella di fine.',
  'Location track, named places and parking, kept on the phone.':
    'Traccia della posizione, luoghi con nome e parcheggio, conservati sul telefono.',
  'Look things up on Wikipedia and DuckDuckGo (sends only the question).':
    'Cerca su Wikipedia e DuckDuckGo (viene inviata solo la domanda).',
  'Look up contacts': 'Cerca contatti',
  'Make Sidekick the assistant this phone opens, in place of the built-in one.':
    'Rendi Sidekick l’assistente che questo telefono apre, al posto di quello integrato.',
  'Maps and directions': 'Mappe e indicazioni',
  'Media & Apple Music (asked the first time)':
    'Contenuti multimediali e Apple Music (richiesto la prima volta)',
  'Media & Apple Music, for songs in your music library (asked the first time)':
    'Contenuti multimediali e Apple Music, per i brani della tua libreria musicale (richiesto la prima volta)',
  Messages: 'Messaggi',
  'Microphone permission is needed for captions.':
    'Serve il permesso del microfono per i sottotitoli.',
  'Microphone permission is needed for captions. Android won’t ask again: allow it in the phone’s settings.':
    'Serve il permesso del microfono per i sottotitoli. Android non lo chiederà di nuovo: consentilo nelle impostazioni del telefono.',
  'Minutes away before the lock asks again.':
    'Minuti di assenza prima che il blocco venga richiesto di nuovo.',
  'Motion & Fitness for steps (asked the first time)':
    'Movimento e fitness per i passi (richiesto la prima volta)',
  'Music and media': 'Musica e media',
  'No photo reading on battery below this level.':
    'Nessuna lettura delle foto con batteria sotto questo livello.',
  'Not possible on iPhone: Apple doesn’t allow it':
    'Non possibile su iPhone: Apple non lo consente',
  'Notes of each conversation heard with Listen on.':
    'Note di ogni conversazione sentita con l’ascolto attivo.',
  'Notes you type for Sidekick to remember.': 'Note che scrivi perché Sidekick le ricordi.',
  'Nothing to subtitle.': 'Niente da sottotitolare.',
  'Notification access for reading and replying': 'Accesso alle notifiche per leggere e rispondere',
  'Older memories are deleted automatically.':
    'I ricordi più vecchi vengono eliminati automaticamente.',
  'Only keep other people’s speech after they agree; Automatic follows the local law.':
    'Conserva il parlato degli altri solo dopo il loro consenso; Automatico segue la legge locale.',
  'Open Sidekick on screen, then try again.': 'Apri Sidekick sullo schermo, poi riprova.',
  'Open Wi-Fi, Bluetooth, data and airplane switches':
    'Apri gli interruttori di Wi-Fi, Bluetooth, dati e modalità aereo',
  'Open apps by name': 'Apri le app per nome',
  'Open apps, torch, each volume, the ringer, Do Not Disturb, brightness, auto-rotate, the screen timeout, and "play X on Spotify".':
    'Apre app, torcia, ogni volume, la suoneria, «Non disturbare», luminosità, rotazione automatica, il timeout dello schermo e «riproduci X su Spotify».',
  'Open apps, torch, each volume, the ringer, Do Not Disturb, brightness, auto-rotate, the screen timeout, and "play X on Spotify". Wi-Fi, Bluetooth, mobile data and airplane mode open their switch: Android doesn’t let apps flip them.':
    'Apre app, torcia, ogni volume, la suoneria, «Non disturbare», luminosità, rotazione automatica, il timeout dello schermo e «riproduci X su Spotify». Wi-Fi, Bluetooth, dati mobili e modalità aereo aprono il loro interruttore: Android non permette alle app di cambiarli.',
  'Open directions': 'Apri le indicazioni',
  'Open the common apps by name, the torch and the screen brightness, and "play X on Spotify" or "on YouTube": the app opens at the search, and a song from your music library plays at once. iPhone lets apps change nothing else of the phone or see which apps are installed; asked for another switch, Sidekick says where it is.':
    'Apre le app comuni per nome, la torcia e la luminosità dello schermo, e «riproduci X su Spotify» o «su YouTube»: l’app si apre sulla ricerca e un brano della tua libreria musicale parte subito. L’iPhone non permette alle app di cambiare altro del telefono né di vedere quali app sono installate; se chiedi un altro interruttore, Sidekick dice dove si trova.',
  'Order a ride (Uber with the destination set; Bolt, Lyft, FREENOW open ready), navigate with Waze, and search YouTube, Spotify, Amazon, the Play Store, Maps or the web.':
    'Ordina un passaggio (Uber con la destinazione impostata; Bolt, Lyft, FREENOW si aprono pronti), naviga con Waze e cerca su YouTube, Spotify, Amazon, Play Store, Mappe o il web.',
  'Order a ride (Uber with the destination set; Bolt, Lyft, FREENOW open ready), navigate with Waze, and search YouTube, Spotify, Amazon, the Play Store, Maps or the web. You finish in that app.':
    'Ordina un passaggio (Uber con la destinazione impostata; Bolt, Lyft, FREENOW si aprono pronti), naviga con Waze e cerca su YouTube, Spotify, Amazon, Play Store, Mappe o il web. Finisci in quell’app.',
  'Order a ride (Uber with the destination set; Lyft opens ready), navigate with Waze, and search YouTube, Spotify, Amazon, Maps or the web.':
    'Ordina un passaggio (Uber con la destinazione impostata; Lyft si apre pronto), naviga con Waze e cerca su YouTube, Spotify, Amazon, Mappe o il web.',
  'Order a ride (Uber with the destination set; Lyft opens ready), navigate with Waze, and search YouTube, Spotify, Amazon, Maps or the web. You finish in that app.':
    'Ordina un passaggio (Uber con la destinazione impostata; Lyft si apre pronto), naviga con Waze e cerca su YouTube, Spotify, Amazon, Mappe o il web. Finisci in quell’app.',
  'Other apps': 'Altre app',
  'Phone controls': 'Controlli del telefono',
  'Phone info': 'Info sul telefono',
  'Phone permission for straight-away calls (asked the first time)':
    'Permesso del telefono per le chiamate immediate (richiesto la prima volta)',
  'Photos you take in Sidekick also go to the phone’s own photos.':
    'Le foto che scatti in Sidekick vanno anche nelle foto del telefono.',
  'Physical activity for steps and Usage access for screen time (asked the first time)':
    'Attività fisica per i passi e accesso all’utilizzo per il tempo di utilizzo (richiesti la prima volta)',
  'Pick which photos Sidekick may see (the phone’s own picker opens).':
    'Scegli quali foto Sidekick può vedere (si apre il selettore del telefono).',
  "Play from your music library, and play, pause, skip and say what's playing in Apple's Music app.":
    'Riproduci dalla tua libreria musicale e riproduci, metti in pausa, salta e di’ cosa sta suonando nell’app Musica di Apple.',
  "Play from your music library, and play, pause, skip and say what's playing in Apple's Music app. Other apps can't be controlled on iPhone.":
    'Riproduci dalla tua libreria musicale e riproduci, metti in pausa, salta e di’ cosa sta suonando nell’app Musica di Apple. Le altre app non si possono controllare su iPhone.',
  'Play songs, albums and podcasts by name': 'Riproduci brani, album e podcast per nome',
  "Play, pause, skip, jump ahead or back, and tell you what's playing.":
    'Riproduci, metti in pausa, salta, vai avanti o indietro e ti dice cosa sta suonando.',
  'Propose to-dos, events and reminders from what is said (each waits for approval).':
    'Propone cose da fare, eventi e promemoria da ciò che viene detto (ognuno attende la tua approvazione).',
  'RSS or Atom feeds (https) read for news questions.':
    'Feed RSS o Atom (https) letti per le domande sulle notizie.',
  'Read a message aloud and wait for yes before it sends.':
    'Legge un messaggio ad alta voce e attende un sì prima di inviarlo.',
  'Read and copy the clipboard': 'Leggere e copiare gli appunti',
  'Read documents, spreadsheets and PDFs in folders and files you pick.':
    'Legge documenti, fogli di calcolo e PDF nelle cartelle e nei file che scegli.',
  'Read health data when asked': 'Leggere i dati sulla salute quando richiesto',
  'Read my calendar': 'Leggere il mio calendario',
  'Read new messages as they arrive.': 'Legge i nuovi messaggi appena arrivano.',
  'Read new messages when asked': 'Leggere i nuovi messaggi quando richiesto',
  'Read new photos a little at a time on battery too (off: only while charging).':
    'Legge le nuove foto un po’ alla volta anche a batteria (disattivato: solo in carica).',
  'Read notifications when asked': 'Leggere le notifiche quando richiesto',
  'Read texts and send them directly (when Sidekick is your assistant)':
    'Leggere gli SMS e inviarli direttamente (quando Sidekick è il tuo assistente)',
  'Read your notifications to you when you ask.': 'Ti legge le notifiche quando lo chiedi.',
  'Read your notifications to you when you ask. Nothing is kept unless you turn on the memory source.':
    'Ti legge le notifiche quando lo chiedi. Non viene conservato nulla a meno che tu non attivi la fonte di memoria.',
  'Read, search and draft mail in your own mailbox (IMAP and SMTP); Android only.':
    'Legge, cerca e scrive bozze di posta nella tua casella (IMAP e SMTP); solo Android.',
  'Reads what this phone plays, on the phone; nothing is saved unless you tap Keep. Calls, and apps that block capture (most paid video and music apps), stay silent here. Use split screen to watch while you read.':
    'Legge ciò che riproduce questo telefono, sul telefono; non viene salvato nulla a meno che tu non tocchi Conserva. Le chiamate e le app che bloccano l’acquisizione (la maggior parte delle app video e musica a pagamento) restano mute qui. Usa lo schermo diviso per guardare mentre leggi.',
  'Recent frames looked at for a question.': 'Fotogrammi recenti guardati per una domanda.',
  'Recommended for this phone, or a fixed model.':
    'Consigliato per questo telefono, oppure un modello fisso.',
  Reminder: 'Promemoria',
  'Reply from Sidekick (through the notification)': 'Rispondere da Sidekick (tramite la notifica)',
  Rides: 'Passaggi',
  'Rolling camera video (about 0.5 GB an hour).':
    'Video continuo della fotocamera (circa 0,5 GB all’ora).',
  'Run my automations by name': 'Eseguire le mie automazioni per nome',
  'Run your own Tasker tasks by name.': 'Esegue le tue attività Tasker per nome.',
  'Run your own shortcuts from the Shortcuts app by name.':
    'Esegue i tuoi comandi rapidi dall’app Comandi rapidi per nome.',
  'Say answers out loud.': 'Dì le risposte ad alta voce.',
  'Say what is about to be added and wait for yes.':
    'Dì cosa sta per essere aggiunto e attendi un sì.',
  "Say what's playing": 'Dire cosa sta suonando',
  'Screen brightness, rotation and timeout': 'Luminosità, rotazione e timeout dello schermo',
  'Screen time per app': 'Tempo di utilizzo per app',
  'Search and Waze': 'Ricerca e Waze',
  'Send emails from Sidekick': 'Inviare e-mail da Sidekick',
  'Send emails you approve from your Gmail account.':
    'Invia dal tuo account Gmail le e-mail che approvi.',
  'Send emails you approve from your Gmail account. Sidekick cannot read your mail.':
    'Invia dal tuo account Gmail le e-mail che approvi. Sidekick non può leggere la tua posta.',
  'Set alarms and timers': 'Impostare sveglie e timer',
  'Set alarms and timers in your Clock app.': 'Imposta sveglie e timer nell’app Orologio.',
  'Show what is said on the main screen while listening (display only).':
    'Mostra ciò che viene detto sulla schermata principale durante l’ascolto (solo visualizzazione).',
  'Shown here only. Nothing is saved unless you tap Keep.':
    'Mostrato solo qui. Non viene salvato nulla a meno che tu non tocchi Conserva.',
  'Sign in with Google': 'Accedi con Google',
  'Sign in with Google the first time you send': 'Accedi con Google la prima volta che invii',
  'Small app fixes on Wi-Fi, without an App Store update.':
    'Piccole correzioni dell’app con il Wi-Fi, senza un aggiornamento dall’App Store.',
  'Small app updates on Wi-Fi; off means the app never contacts Expo.':
    'Piccoli aggiornamenti dell’app con il Wi-Fi; disattivato significa che l’app non contatta mai Expo.',
  'Space left free for the phone.': 'Spazio lasciato libero per il telefono.',
  'Speech Recognition permission is needed for captions.':
    'Serve il permesso di riconoscimento vocale per i sottotitoli.',
  'Speech models are not downloaded yet.': 'I modelli vocali non sono ancora stati scaricati.',
  'Spoken answers, read-back and bigger buttons when driving or walking.':
    'Risposte parlate, rilettura e pulsanti più grandi quando guidi o cammini.',
  'Spoken answers, read-back and bigger buttons.':
    'Risposte parlate, rilettura e pulsanti più grandi.',
  'Start directions in your maps app.': 'Avvia le indicazioni nella tua app di mappe.',
  'Steps (from the phone’s step counter)': 'Passi (dal contapassi del telefono)',
  'Still frames from the camera.': 'Fotogrammi fissi dalla fotocamera.',
  'Stop reading new photos and files for now.': 'Smetti per ora di leggere nuove foto e file.',
  'Subtitles for playing audio need Android 10 or later.':
    'I sottotitoli per l’audio in riproduzione richiedono Android 10 o successivo.',
  'Subtitles for what the phone is playing need Android 10 or later. Live captions can show what the microphone hears instead.':
    'I sottotitoli di ciò che riproduce il telefono richiedono Android 10 o successivo. I sottotitoli in tempo reale possono invece mostrare ciò che sente il microfono.',
  'Subtitles: {from} → {to}': 'Sottotitoli: {from} → {to}',
  'Subtitles: {name}': 'Sottotitoli: {name}',
  'Suggest saving facts about health, beliefs, sexuality, politics or money.':
    'Suggerisce di salvare fatti su salute, credenze, sessualità, politica o denaro.',
  'Suggest the local language when you are in another country, and get it on Wi-Fi.':
    'Suggerisce la lingua locale quando sei in un altro paese e la scarica con il Wi-Fi.',
  'Switch lights, heating and other devices through Apple Home (iPhone) or your own Home Assistant box on your Wi-Fi.':
    'Controlla luci, riscaldamento e altri dispositivi tramite Apple Casa (iPhone) o il tuo Home Assistant sul tuo Wi-Fi.',
  'Sync with Google Tasks': 'Sincronizza con Google Tasks',
  'Tasker, with Preferences → Misc → Allow External Access turned on':
    'Tasker, con Preferenze → Varie → Consenti accesso esterno attivato',
  'Tell me with a notification when a task finishes or needs me while Sidekick is not open.':
    'Avvisami con una notifica quando un’attività finisce o ha bisogno di me mentre Sidekick non è aperto.',
  'That address answered, but not as Home Assistant. Check the address in Settings → Connections → Smart home.':
    'Quell’indirizzo ha risposto, ma non come Home Assistant. Controlla l’indirizzo in Impostazioni → Connessioni → Casa intelligente.',
  'The address and access token of your Home Assistant box; entered on the Smart home page.':
    'L’indirizzo e il token di accesso del tuo Home Assistant; inseriti nella pagina Casa intelligente.',
  'The language of the app’s text and of answers; Recommended follows the phone.':
    'La lingua dei testi dell’app e delle risposte; Consigliato segue il telefono.',
  'The live camera keeps remembering with the screen off.':
    'La fotocamera in tempo reale continua a ricordare con lo schermo spento.',
  'The natural voice or the phone’s own voice.': 'La voce naturale o la voce del telefono.',
  'The optional 0.7 GB model for making pictures; its terms are shown first.':
    'Il modello opzionale da 0,7 GB per creare immagini; le sue condizioni vengono mostrate prima.',
  'The servers, user name and app password of your mailbox; entered on the Mail page.':
    'I server, il nome utente e la password per app della tua casella; inseriti nella pagina Posta.',
  'The small pictures that stay after stills are deleted.':
    'Le piccole immagini che restano dopo l’eliminazione dei fotogrammi fissi.',
  'The {language} speech model isn’t on this phone yet. Open the interpreter for {language} once to download it, then come back.':
    'Il modello vocale per {language} non è ancora su questo telefono. Apri una volta l’interprete per {language} per scaricarlo, poi torna qui.',
  'Things Sidekick does by itself; pause, resume or delete one by name.':
    'Cose che Sidekick fa da solo; metti in pausa, riprendi o elimina una per nome.',
  'Time each chip again on the next question and use the fastest.':
    'Misura di nuovo ogni chip alla prossima domanda e usa il più veloce.',
  'To-do': 'Da fare',
  Torch: 'Torcia',
  'Use memories but save nothing until you leave it (or restart).':
    'Usa i ricordi ma non salva nulla finché non esci (o riavvii).',
  'Volume and ringer': 'Volume e suoneria',
  'What you say to start a question.': 'Ciò che dici per iniziare una domanda.',
  'WhatsApp, Messages, Telegram, Signal: read new messages, reply from the chat, start new conversations.':
    'WhatsApp, Messaggi, Telegram, Signal: leggi i nuovi messaggi, rispondi dalla chat, avvia nuove conversazioni.',
  'When listening pauses (24-hour time).': 'Quando l’ascolto va in pausa (formato 24 ore).',
  'When listening starts again (24-hour time).': 'Quando l’ascolto riprende (formato 24 ore).',
  'Where new notes are kept: in Sidekick, or handed to a notes app on your phone.':
    'Dove vengono conservate le nuove note: in Sidekick o passate a un’app di note sul telefono.',
  'Where new reminders and to-dos are kept: Sidekick’s own list, or the iPhone’s Reminders app.':
    'Dove vengono conservati i nuovi promemoria e le cose da fare: l’elenco di Sidekick o l’app Promemoria dell’iPhone.',
  'Where the phone was while Sidekick was open, kept on the phone.':
    'Dove si trovava il telefono mentre Sidekick era aperto, conservato sul telefono.',
  'Which side of the phone films.': 'Quale lato del telefono riprende.',
  'Who called and missed calls (when Sidekick is your assistant)':
    'Chi ha chiamato e chiamate perse (quando Sidekick è il tuo assistente)',
  'With other people: nothing around you is transcribed or kept.':
    'Con altre persone: nulla di ciò che ti circonda viene trascritto o conservato.',
  'Write new messages (opens the app ready to send)':
    'Scrivere nuovi messaggi (apre l’app pronta per l’invio)',
  'Write what each stored frame shows while idle, so later questions work.':
    'Scrive ciò che mostra ogni fotogramma salvato quando è inattivo, così le domande successive funzionano.',
  'Your Home Assistant box refused that.': 'Il tuo Home Assistant l’ha rifiutato.',
  'Your Home Assistant box refused the access token. Make a new long-lived access token there and enter it in Settings → Connections → Smart home.':
    'Il tuo Home Assistant ha rifiutato il token di accesso. Creane uno nuovo a lunga durata lì e inseriscilo in Impostazioni → Connessioni → Casa intelligente.',
  'Your automations': 'Le tue automazioni',
  today: 'oggi',
  tomorrow: 'domani',
  yesterday: 'ieri',
  'Search the web': 'Cerca sul web',
  'Ask Sidekick about this page': 'Chiedi a Sidekick di questa pagina',
  'Tap a result and I will read it for you.': 'Tocca un risultato e lo leggerò per te.',
  'Reading this page for your question…': 'Sto leggendo questa pagina per la tua domanda…',
  'This page asks for a check. You can complete it here yourself, or close this window and carry on without the web answer.':
    'Questa pagina chiede una verifica. Puoi completarla tu qui, oppure chiudere questa finestra e continuare senza la risposta dal web.',
  'This page asks for a check. Go back and open another result.':
    'Questa pagina chiede una verifica. Torna indietro e apri un altro risultato.',
  'Your question about this page': 'La tua domanda su questa pagina',
  'Sidekick reads a page only when you tap this, on your phone.':
    'Sidekick legge una pagina solo quando tocchi qui, sul tuo telefono.',
  'There is nothing to open.': 'Non c’è niente da aprire.',
  'There is nothing to read on this page. Open another page.':
    'Non c’è nulla da leggere in questa pagina. Apri un’altra pagina.',
  'I could not read this page. Try again, or open another.':
    'Non sono riuscito a leggere questa pagina. Riprova o aprine un’altra.',
  Back: 'Indietro',
  Forward: 'Avanti',
  Reload: 'Ricarica',
  Loading: 'Caricamento',
  'Open in your browser': 'Apri nel tuo browser',
  'Working hours': 'Orario di lavoro',
  'Working hours start': 'Inizio orario di lavoro',
  'Working hours end': 'Fine orario di lavoro',
  'Free time in your calendar is looked for within these hours on weekdays.':
    'Il tempo libero nel calendario viene cercato in questo orario nei giorni feriali.',
  'When your working day starts (24-hour time).':
    'Quando inizia la tua giornata di lavoro (formato 24 ore).',
  'When your working day ends (24-hour time).':
    'Quando finisce la tua giornata di lavoro (formato 24 ore).',
  'Call from {name}': 'Chiamata da {name}',
  'Someone is calling': 'Qualcuno sta chiamando',
  'Say who’s calling': 'Dire chi chiama',
  'Says the caller’s name aloud when the phone rings, never during another call.':
    'Dice ad alta voce il nome di chi chiama quando il telefono squilla, mai durante un’altra chiamata.',
  'Picture credit: {credit}. Opens its page': 'Crediti dell’immagine: {credit}. Apre la sua pagina',
  'Picture: {title}': 'Immagine: {title}',
  'Pictures in answers': 'Immagini nelle risposte',
  'Show the picture of the Wikipedia article an answer used, with its author and licence (Online lookup on; off saves data).':
    'Mostra l’immagine dell’articolo di Wikipedia usato da una risposta, con autore e licenza (ricerca online attiva; disattivato risparmia dati).',
  'The live camera is off, so I can’t see anything right now. Tap the camera button to take a photo, or switch Seeing on in Context (top right), then ask again.':
    'La fotocamera dal vivo è spenta, quindi ora non vedo nulla. Tocca il pulsante della fotocamera per scattare una foto, oppure attiva «Vista» in «Contesto» (in alto a destra), poi chiedi di nuovo.',
  'Switch Seeing on in Context (top right) to turn the camera on.':
    'Attiva «Vista» in «Contesto» (in alto a destra) per accendere la fotocamera.',
  'Switch Seeing on in Context (top right) so I can see.':
    'Attiva «Vista» in «Contesto» (in alto a destra) perché io possa vedere.',
  'On iPhone the live camera works while Sidekick is open: switch Seeing on in Context (top right), then ask what it sees or ask it to watch for something. iPhone apps can’t film in the background, so nothing is recorded while it is closed and there is no video; what the camera saw while open is kept as pictures in your memory (not while Off the record). A photo you take is kept if Remember photos is on.':
    'Su iPhone la fotocamera dal vivo funziona mentre Sidekick è aperto: attiva «Vista» in «Contesto» (in alto a destra), poi chiedi che cosa vede o chiedile di tenere d’occhio qualcosa. Le app per iPhone non possono filmare in background, quindi non viene registrato nulla mentre è chiusa e non c’è alcun video; ciò che la fotocamera ha visto mentre era aperta resta come immagini nella tua memoria (non con «Riservato»). Una foto che scatti viene conservata se «Ricorda le foto» è attivo.',
  'This iPhone has too little memory to watch with the camera while I answer. Ask what I see instead, with Seeing on in Context.':
    'Questo iPhone ha troppa poca memoria per tenere d’occhio qualcosa con la fotocamera mentre rispondo. Chiedi invece che cosa vedo, con «Vista» attivo in «Contesto».',
  'I won’t help find where a private person lives, or other private details about someone. I haven’t searched for it.':
    'Non aiuto a scoprire dove abita una persona privata né a trovare altri dati privati di qualcuno. Non ho cercato nulla.',
  'I couldn’t check that search, so I haven’t sent it. Please ask again.':
    'Non sono riuscito a controllare questa ricerca, quindi non l’ho inviata. Chiedimelo di nuovo.',
  'That isn’t saved on this phone, and it isn’t something the web would have, so I haven’t searched for it.':
    'Non è salvato su questo telefono e non è qualcosa che si trova su internet, quindi non l’ho cercato.',
  'Saved on this phone: “{note}”': 'Salvato su questo telefono: «{note}»',
  'I won’t search for that.': 'Non farò questa ricerca.',
  'For well-known people, I could answer with the Wikipedia download in Settings → Offline knowledge.':
    'Per le persone note, potrei rispondere con il download di Wikipedia in Impostazioni → Conoscenza offline.',
  '{name} is in your contacts, with no address saved.':
    '{name} è nei tuoi contatti, ma senza un indirizzo salvato.',
  'It won’t go back by itself at {time}. Switch it back yourself, or ask me for a reminder.':
    'Non tornerà come prima da solo alle {time}. Reimpostalo tu o chiedimi un promemoria.',
  'Your phone hides what some notifications say from me ({apps}). Open the app to read them.':
    'Il telefono mi nasconde il contenuto di alcune notifiche ({apps}). Apri l’app per leggerle.',
  'every day': 'ogni giorno',
  'Monday to Friday': 'dal lunedì al venerdì',
  'every month': 'ogni mese',
  'every year': 'ogni anno',
  'every month on day {n}': 'ogni mese, il giorno {n}',
  'every week: {day}': 'ogni settimana: {day}',
  'first {when}': 'la prima volta {when}',
  'Sends {when}': 'Invio: {when}',
  'Set up this routine?': 'Impostare questa routine?',
  'until {when}': 'fino a {when}',
  '(or its last day)': '(o l’ultimo giorno)',
  'no day or time, so I won’t remind you': 'senza giorno né ora, quindi non te lo ricorderò',
  'This version of Sidekick can’t see your call history.':
    'Questa versione di Sidekick non può vedere la cronologia delle chiamate.',
  'With notification access, under Settings → Connections → Notifications, I can read out missed-call notifications. Your Phone app has the full list.':
    'Con l’accesso alle notifiche (Impostazioni → Connessioni → Notifiche) posso leggerti le notifiche delle chiamate perse. L’elenco completo è nell’app Telefono.',
  'I see no notification from your phone app that answers this. Your Phone app has the full list.':
    'Non vedo notifiche dell’app telefono che rispondano a questo. L’elenco completo è nell’app Telefono.',
  'Your phone app’s notifications show:': 'Le notifiche dell’app telefono mostrano:',
  'This version of Sidekick can’t see your call history, so I can’t tell who rang last. Tell me who to call.':
    'Questa versione di Sidekick non può vedere la cronologia delle chiamate, quindi non so chi ha chiamato per ultimo. Dimmi chi chiamare.',
  'Sidekick can get things wrong. Check anything important.':
    'Sidekick può sbagliare. Controlla tutto ciò che è importante.',
};

export default table;
