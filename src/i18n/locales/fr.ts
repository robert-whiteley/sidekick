/** French. English text → its translation; see ../index.ts. Kept in the order of the English text. */
const table: Record<string, string> = {
  'Here is the picture.': 'Voici l’image.',
  'No alarm is set.': 'Aucune alarme n’est réglée.',
  'The download has stalled. Sidekick keeps trying.':
    'Le téléchargement est bloqué. Sidekick continue d’essayer.',
  'To set one, say the time.': 'Pour en régler une, dites l’heure.',
  'I didn’t do that: nothing was set, sent or changed. Try saying it another way.':
    'Je ne l’ai pas fait : rien n’a été réglé, envoyé ni modifié. Essayez de le dire autrement.',
  'Nothing was set, sent or changed.': 'Rien n’a été réglé, envoyé ni modifié.',
  'About the answer before:': 'À propos de la réponse précédente :',
  'Correction: your camera’s memory has pictures, and I didn’t look at them for this answer. Ask what the camera saw and I will.':
    'Correction : la mémoire de la caméra contient des images, et je ne les ai pas regardées pour cette réponse. Demandez ce que la caméra a vu et je les regarderai.',
  'Correction: I didn’t do that. Nothing was set, sent or changed.':
    'Correction : je ne l’ai pas fait. Rien n’a été réglé, envoyé ni modifié.',
  '1. Here, send a backup straight to the new phone with Quick Share, AirDrop or a cable. Sidekick uploads nothing; the file only goes online if you pick an online app.':
    '1. Ici, envoyez une sauvegarde directement au nouveau téléphone avec Quick Share, AirDrop ou un câble. Sidekick n’envoie rien en ligne ; le fichier ne passe par Internet que si vous choisissez une appli en ligne.',
  '2. On the new phone, install Sidekick and finish its set-up.':
    '2. Sur le nouveau téléphone, installez Sidekick et terminez sa configuration.',
  '3. There, save the received file to Files, use “Restore from a file” below, and type your passphrase. It works between Android and iPhone.':
    '3. Là-bas, enregistrez le fichier reçu dans Fichiers, utilisez « Restaurer depuis un fichier » ci-dessous et saisissez votre phrase secrète. Cela marche entre Android et iPhone.',
  '3. There, share the received file to Sidekick, or use “Restore from a file” below, and type your passphrase. It works between Android and iPhone.':
    '3. Là-bas, partagez le fichier reçu avec Sidekick, ou utilisez « Restaurer depuis un fichier » ci-dessous, et saisissez votre phrase secrète. Cela marche entre Android et iPhone.',
  'A backup is one encrypted file with your chat, memories, people and their voices, facts, notes, reminders, routines, settings, photos and audio. Messages waiting to send are in it too: after a restore each one is a draft, sent only if you tap Send. It needs no account.':
    'Une sauvegarde est un seul fichier chiffré avec votre discussion, vos souvenirs, les personnes et leurs voix, les faits, les notes, les rappels, les routines, les réglages, les photos et l’audio. Les messages en attente d’envoi y sont aussi : après une restauration, chacun est un brouillon, envoyé seulement si vous touchez Envoyer. Aucun compte n’est nécessaire.',
  'The export is not encrypted. Voiceprints, passwords, keys and sign-ins are not in it.':
    'L’export n’est pas chiffré. Il ne contient ni empreintes vocales, ni mots de passe, ni clés, ni connexions aux comptes.',
  'Google Drive backup waits until you set a passphrase. Nothing is uploaded without one.':
    'La sauvegarde Google Drive attend que tu définisses une phrase secrète. Rien n’est envoyé sans elle.',
  'Delete the older backups that are not encrypted?':
    'Supprimer les anciennes sauvegardes non chiffrées ?',
  'They are deleted from your Google Drive for good. The app can’t restore them; on a computer they can still be opened and read.':
    'Elles sont supprimées définitivement de ton Google Drive. L’app ne peut pas les restaurer ; sur un ordinateur, on peut encore les ouvrir et les lire.',
  'Deleted from Google Drive.': 'Supprimées de Google Drive.',
  'Not all of them could be deleted. Try again, or delete them in Drive.':
    'Certaines n’ont pas pu être supprimées. Réessaie, ou supprime-les dans Drive.',
  'A backup needs a passphrase: only encrypted backups go to Google Drive. Until you set one, nothing is uploaded.':
    'Une sauvegarde a besoin d’une phrase secrète : seules des sauvegardes chiffrées vont sur Google Drive. Tant que tu n’en as pas défini, rien n’est envoyé.',
  'Write the passphrase down. If you forget it, nobody can recover it and the backups can’t be opened.':
    'Note la phrase secrète. Si tu l’oublies, personne ne peut la retrouver et les sauvegardes ne pourront pas être ouvertes.',
  'Set a passphrase': 'Définir une phrase secrète',
  'Backups from before are still in your Google Drive, not encrypted. They stay there unless you delete them.':
    'Des sauvegardes d’avant sont encore dans ton Google Drive, non chiffrées. Elles y restent si tu ne les supprimes pas.',
  'Delete the older backups': 'Supprimer les anciennes sauvegardes',
  'An encrypted backup of everything, to your Google Drive.':
    'Une sauvegarde chiffrée de tout sur ton Google Drive.',
  'Save an encrypted backup to your Google Drive, under a passphrase you choose. Sidekick can only see the backup files it made.':
    'Enregistrer une sauvegarde chiffrée dans ton Google Drive, avec une phrase secrète que tu choisis. Sidekick ne voit que les fichiers de sauvegarde qu’il a créés.',
  'Save an encrypted backup to your Google Drive, under a passphrase you choose.':
    'Enregistrer une sauvegarde chiffrée dans ton Google Drive, avec une phrase secrète que tu choisis.',
  'This was waiting to send when your backup was made. It has not been sent.':
    'Ce message était en attente d’envoi quand votre sauvegarde a été faite. Il n’a pas été envoyé.',
  'A passphrase is set. It is kept in this phone’s secure keystore so backups can be made without typing it; a restore always asks for it.':
    'Une phrase secrète est définie. Elle est gardée dans le trousseau sécurisé de ce téléphone pour faire des sauvegardes sans la saisir ; une restauration la demande toujours.',
  'AI model': 'Modèle d’IA',
  About: 'À propos',
  'About Sidekick': 'À propos de Sidekick',
  'About them': 'À son sujet',
  'About you': 'À votre sujet',
  'Add a routine': 'Ajouter une routine',
  'Adding calendar events': 'Ajout d’événements au calendrier',
  Advanced: 'Avancé',
  'Alarms and timers: Set alarms and timers':
    'Alarmes et minuteurs : Régler des alarmes et des minuteurs',
  'Also save photos I take to the phone’s gallery':
    'Enregistrer aussi mes photos dans la galerie du téléphone',
  'Always allow for this': 'Toujours autoriser pour ceci',
  'Always allowed': 'Toujours autorisé',
  'Read without a card each time. Remove one to be asked again.':
    'Lu sans carte à chaque fois. Retirez-en un pour qu’on vous redemande.',
  'Ask again before reading {source}': 'Redemander avant de lire {source}',
  'Always keep free for the phone': 'Toujours garder libre pour le téléphone',
  'Answer calls by voice': 'Répondre aux appels à la voix',
  'App lock': 'Verrouillage de l’appli',
  'App lock asks again': 'Le verrouillage redemande',
  'Apps Sidekick can use': 'Applis que Sidekick peut utiliser',
  'Ask Sidekick': 'Demander à Sidekick',
  'Ask about it': 'Poser une question dessus',
  'Ask about “{subject}”': 'Question sur « {subject} »',
  'Asked of them': 'Ce qu’on leur a demandé',
  Assistant: 'Assistant',
  'At least {count} characters; several words are best. Write it down: without it a backup can’t be opened, and nobody can reset it.':
    'Au moins {count} caractères ; plusieurs mots, c’est mieux. Notez-la : sans elle, une sauvegarde ne peut pas être ouverte, et personne ne peut la réinitialiser.',
  'Attach a file': 'Joindre un fichier',
  'Auto-pause': 'Pause automatique',
  'Back up': 'Sauvegarder',
  'Back up to Google Drive now': 'Sauvegarder sur Google Drive maintenant',
  Backup: 'Sauvegarde',
  'Backup and restore': 'Sauvegarde et restauration',
  'Better models': 'Meilleurs modèles',
  Calendar: 'Calendrier',
  'Calendar permission': 'Autorisation du calendrier',
  'Calendar: Add and change events': 'Calendrier : Ajouter et modifier des événements',
  'Calendar: Read my calendar': 'Calendrier : Lire mon calendrier',
  Camera: 'Caméra',
  'Camera & audio': 'Caméra et audio',
  'Camera memory': 'Mémoire de la caméra',
  Cancel: 'Annuler',
  'Change passphrase': 'Changer la phrase secrète',
  'Choose a folder for the backup…': 'Choisissez un dossier pour la sauvegarde…',
  'Choose a model': 'Choisir un modèle',
  'Choose the backup file…': 'Choisissez le fichier de sauvegarde…',
  'Choose which photos': 'Choisir les photos',
  'Close camera': 'Fermer la caméra',
  'Close the answer': 'Fermer la réponse',
  'Collecting your data…': 'Collecte de vos données…',
  Connection: 'Connexion',
  Connections: 'Connexions',
  'Consent mode': 'Mode de consentement',
  Contacts: 'Contacts',
  'Contacts permission': 'Autorisation des contacts',
  'Contacts: Answer about birthdays': 'Contacts : Répondre sur les anniversaires',
  'Contacts: Save, change and delete contacts (you confirm each one)':
    'Contacts : Enregistrer, modifier et supprimer des contacts (vous confirmez chacun)',
  'Contacts: Look up contacts': 'Contacts : Rechercher des contacts',
  'Conversation notes': 'Notes de conversation',
  'Delete everything': 'Tout supprimer',
  'Delete location history': 'Supprimer l’historique des lieux',
  'Delete one source': 'Supprimer une source',
  'Delete the last hour': 'Supprimer la dernière heure',
  'Delete the picture model': 'Supprimer le modèle d’images',
  'Delete today': 'Supprimer aujourd’hui',
  'Describe camera frames': 'Décrire les images de la caméra',
  'Do Not Disturb access': 'Accès à Ne pas déranger',
  Download: 'Télécharger',
  'Download the picture model': 'Télécharger le modèle d’images',
  Downloaded: 'Téléchargé',
  'Downloading from Google Drive…': 'Téléchargement depuis Google Drive…',
  Downloads: 'Téléchargements',
  'Draft text': 'Texte du brouillon',
  'Draw pictures on this phone.': 'Dessiner des images sur ce téléphone.',
  'Driving and walking mode': 'Mode conduite et marche',
  'Email (Gmail): Send emails from Sidekick':
    'E-mail (Gmail) : Envoyer des e-mails depuis Sidekick',
  'Encrypting… keep Sidekick open.': 'Chiffrement… gardez Sidekick ouvert.',
  'Exact reminder and routine times': 'Heures exactes des rappels et des routines',
  'Export everything': 'Tout exporter',
  Feedback: 'Commentaires',
  'Folders and files': 'Dossiers et fichiers',
  Forecast: 'Prévision',
  'Forget my voice': 'Oublier ma voix',
  'Forget passphrase on this phone': 'Oublier la phrase secrète sur ce téléphone',
  'Frames per question': 'Images par question',
  'Frames per second': 'Images par seconde',
  'Get quick fixes': 'Recevoir des correctifs rapides',
  'Google Drive backup': 'Sauvegarde Google Drive',
  'Google Drive backup: Back up to Google Drive':
    'Sauvegarde Google Drive : Sauvegarder sur Google Drive',
  'Google Tasks: Sync with Google Tasks': 'Google Tasks : Synchroniser avec Google Tasks',
  'Got it': 'Compris',
  'Hands-free': 'Mains libres',
  'Health: Read health data when asked': 'Santé : Lire les données de santé sur demande',
  'Home-screen widget': 'Widget d’écran d’accueil',
  'How Sidekick talks, listens and answers.': 'Comment Sidekick parle, écoute et répond.',
  'Image detail': 'Détail de l’image',
  'Inputs and outputs': 'Entrées et sorties',
  'Instructions only': 'Instructions seulement',
  'Interpreter languages': 'Langues de l’interprète',
  Keep: 'Conserver',
  'Keep camera stills for': 'Conserver les images de la caméra pendant',
  'Keep conversation audio for': 'Conserver l’audio des conversations pendant',
  'Low-power camera': 'Caméra basse consommation',
  'Keep filming when the phone is locked': 'Continuer à filmer quand le téléphone est verrouillé',
  'Keep memories for': 'Conserver les souvenirs pendant',
  'Keep periods': 'Durées de conservation',
  'Keep video for': 'Conserver la vidéo pendant',
  Language: 'Langue',
  Languages: 'Langues',
  'Offline knowledge': 'Savoir hors ligne',
  'Wikipedia, travel guides, a dictionary and places on this phone, for answers without internet.':
    'Wikipédia, guides de voyage, un dictionnaire et des lieux sur ce téléphone, pour répondre sans internet.',
  'Language packs': 'Packs de langues',
  'Language packs when travelling': 'Packs de langues en voyage',
  'Languages Sidekick can speak and hear without internet.':
    'Langues que Sidekick peut parler et comprendre sans internet.',
  'Languages your iPhone can speak and hear without internet.':
    'Langues que votre iPhone peut parler et comprendre sans internet.',
  'When you travel': 'En voyage',
  'Large downloads on mobile data': 'Gros téléchargements en données mobiles',
  Licences: 'Licences',
  'Live camera on. Tap to stop.': 'Caméra en direct activée. Touchez pour arrêter.',
  'Live conversation notes': 'Notes de conversation en direct',
  Location: 'Lieu',
  'Looking in Google Drive…': 'Recherche dans Google Drive…',
  'Lowest battery for reading': 'Batterie minimale pour la lecture',
  'Make pictures': 'Créer des images',
  'Maps and directions: Open directions': 'Cartes et itinéraires : Ouvrir un itinéraire',
  'Measure the AI chip again': 'Mesurer à nouveau la puce d’IA',
  Memory: 'Mémoire',
  'Messages: Read new messages when asked': 'Messages : Lire les nouveaux messages sur demande',
  'Messages: Read texts and send them directly (when Sidekick is your assistant)':
    'Messages : Lire les SMS et les envoyer directement (quand Sidekick est votre assistant)',
  'Messages: Reply from Sidekick (through the notification)':
    'Messages : Répondre depuis Sidekick (via la notification)',
  'Messages: Write new messages (opens the app ready to send)':
    'Messages : Écrire de nouveaux messages (ouvre l’appli, prêt à envoyer)',
  Microphone: 'Micro',
  Model: 'Modèle',
  'Modify system settings': 'Modifier les paramètres système',
  'Move to a new phone': 'Passer à un nouveau téléphone',
  'Music and media: Control playback': 'Musique et médias : Contrôler la lecture',
  "Music and media: Say what's playing": 'Musique et médias : Dire ce qui est en lecture',
  'Mute this answer': 'Couper le son de cette réponse',
  Name: 'Nom',
  'News feeds': 'Flux d’actualités',
  'Next version': 'Version suivante',
  'No encrypted backups in Google Drive yet. Backups made before a passphrase was set can’t be restored in the app.':
    'Pas encore de sauvegardes chiffrées dans Google Drive. Les sauvegardes faites avant la phrase secrète ne peuvent pas être restaurées dans l’appli.',
  'Not in it: the AI models (they download again), video, sign-ins, the location history and the places you named (a memory still says where it was made), and the folders you picked for Phone search (pick them again after a restore).':
    'Non inclus : les modèles d’IA (ils se retéléchargent), la vidéo, les connexions aux comptes, l’historique des positions et les lieux que vous avez nommés (un souvenir indique toujours où il a été créé), et les dossiers choisis pour la recherche sur le téléphone (choisissez-les à nouveau après une restauration).',
  'Not now': 'Pas maintenant',
  'Not on iPhone yet.': 'Pas encore sur iPhone.',
  Note: 'Note',
  Notes: 'Notes',
  'Notes and recaps': 'Notes et récapitulatifs',
  'Notification access': 'Accès aux notifications',
  Notifications: 'Notifications',
  'Notifications: Read notifications when asked':
    'Notifications : Lire les notifications sur demande',
  'Off the record': 'Confidentiel',
  'On this phone': 'Sur ce téléphone',
  'Online lookup': 'Recherche en ligne',
  'Open chat': 'Ouvrir la discussion',
  'Opening and checking the backup…': 'Ouverture et vérification de la sauvegarde…',
  'Other apps: Rides': 'Autres applis : Trajets',
  'Other apps: Search and Waze': 'Autres applis : Recherche et Waze',
  Passphrase: 'Phrase secrète',
  'Passphrase again': 'Phrase secrète, à nouveau',
  'Passphrase of this backup': 'Phrase secrète de cette sauvegarde',
  'Passphrase set. Write it down somewhere safe.':
    'Phrase secrète définie. Notez-la dans un endroit sûr.',
  'Pause reading': 'Mettre la lecture en pause',
  People: 'Personnes',
  'Permission to change contacts': 'Autorisation de modifier les contacts',
  Person: 'Personne',
  'Phone assistant': 'Assistant du téléphone',
  'Phone calls: Call straight away (no dialler step)':
    'Appels : Appeler tout de suite (sans passer par le clavier)',
  'Phone calls: Who called and missed calls (when Sidekick is your assistant)':
    'Appels : Qui a appelé et appels manqués (quand Sidekick est votre assistant)',
  'Phone camera': 'Caméra du téléphone',
  'Phone controls: Do Not Disturb': 'Commandes du téléphone : Ne pas déranger',
  'Phone controls: Open Wi-Fi, Bluetooth, data and airplane switches':
    'Commandes du téléphone : Ouvrir les réglages Wi-Fi, Bluetooth, données et mode avion',
  'Phone controls: Open apps by name': 'Commandes du téléphone : Ouvrir des applis par leur nom',
  'Phone controls: Play songs, albums and podcasts by name':
    'Commandes du téléphone : Lire des titres, albums et podcasts par leur nom',
  'Phone controls: Screen brightness, rotation and timeout':
    'Commandes du téléphone : Luminosité de l’écran, rotation et délai de veille',
  'Phone controls: Torch': 'Commandes du téléphone : Lampe torche',
  'Phone controls: Volume and ringer': 'Commandes du téléphone : Volume et sonnerie',
  'Phone features': 'Fonctions du téléphone',
  'Phone info: Battery, storage and phone status':
    'Infos du téléphone : Batterie, stockage et état du téléphone',
  'Phone info: Find my phone (rings for 30 s)':
    'Infos du téléphone : Trouver mon téléphone (sonne 30 s)',
  'Phone info: Read and copy the clipboard':
    'Infos du téléphone : Lire et copier le presse-papiers',
  'Phone info: Screen time per app': 'Infos du téléphone : Temps d’écran par appli',
  'Phone info: Steps (from the phone’s step counter)':
    'Infos du téléphone : Pas (du podomètre du téléphone)',
  'Phone search': 'Recherche sur le téléphone',
  Photo: 'Photo',
  'Photo folders': 'Dossiers de photos',
  Photos: 'Photos',
  'Photos you ask about.': 'Les photos sur lesquelles vous posez des questions.',
  'Photos, folders and files Sidekick may search.':
    'Photos, dossiers et fichiers que Sidekick peut parcourir.',
  'Pick a part': 'Choisir une partie',
  'Picked files': 'Fichiers choisis',
  'Picked folders': 'Dossiers choisis',
  'Places where listening pauses': 'Lieux où l’écoute se met en pause',
  'Previous version': 'Version précédente',
  Privacy: 'Confidentialité',
  'Privacy policy': 'Politique de confidentialité',
  'Quick Settings tile': 'Bloc Réglages rapides',
  'Quick ways to ask': 'Façons rapides de demander',
  'Quiet hours': 'Heures calmes',
  'Quiet hours end': 'Fin des heures calmes',
  'Quiet hours start': 'Début des heures calmes',
  'Read aloud': 'Lire à voix haute',
  'Read back before sending': 'Relire avant d’envoyer',
  'Read new messages aloud': 'Lire les nouveaux messages à voix haute',
  'Read photos on battery': 'Lire les photos sur batterie',
  Reading: 'Lecture',
  'Recent conversations': 'Conversations récentes',
  Recommended: 'Recommandé',
  'Remember conversations': 'Mémoriser les conversations',
  'Remember photos': 'Mémoriser les photos',
  'Remember where I was': 'Mémoriser où j’étais',
  Reminders: 'Rappels',
  'Reminders permission': 'Autorisation des rappels',
  'Remove screenshot': 'Retirer la capture d’écran',
  'Remove the photo index': 'Supprimer l’index des photos',
  'Replace in the app': 'Remplacer dans l’appli',
  'Replace what is on this phone?': 'Remplacer ce qui est sur ce téléphone ?',
  Reset: 'Réinitialiser',
  Restore: 'Restaurer',
  'Restore from Google Drive': 'Restaurer depuis Google Drive',
  'Restore from a file': 'Restaurer depuis un fichier',
  'Restore this backup': 'Restaurer cette sauvegarde',
  'Restored {rows} items and {files} files. Restarting Sidekick…':
    '{rows} éléments et {files} fichiers restaurés. Redémarrage de Sidekick…',
  'Restored {rows} items and 1 file. Restarting Sidekick…':
    '{rows} éléments et 1 fichier restaurés. Redémarrage de Sidekick…',
  'Restored. Close Sidekick and open it again to see your data.':
    'Restauré. Fermez Sidekick et rouvrez-le pour voir vos données.',
  'Restoring replaces the chat, memories, people, notes, reminders and settings Sidekick holds on this phone with the backup. This can’t be undone.':
    'La restauration remplace la discussion, les souvenirs, les personnes, les notes, les rappels et les réglages que Sidekick garde sur ce téléphone par la sauvegarde. C’est irréversible.',
  'Restoring replaces what Sidekick holds on this phone with the backup, then restarts Sidekick. Backups from an older version of the app can be restored.':
    'La restauration remplace ce que Sidekick garde sur ce téléphone par la sauvegarde, puis redémarre Sidekick. Les sauvegardes d’une version plus ancienne de l’appli peuvent être restaurées.',
  'Restoring…': 'Restauration…',
  Retry: 'Réessayer',
  Routines: 'Routines',
  Save: 'Enregistrer',
  'Save a backup file': 'Enregistrer un fichier de sauvegarde',
  'Save sheet': 'Enregistrer la feuille',
  Saved: 'Enregistré',
  'Screenshot. Drag a box over the part to ask about.':
    'Capture d’écran. Tracez un cadre sur la partie à interroger.',
  'Scroll to the latest message': 'Aller au dernier message',
  'Search folders I choose': 'Chercher dans les dossiers que je choisis',
  'Search my photos': 'Chercher dans mes photos',
  Send: 'Envoyer',
  'Send a backup to another phone': 'Envoyer une sauvegarde à un autre téléphone',
  Sending: 'Envoi',
  'Set a passphrase first.': 'Définissez d’abord une phrase secrète.',
  'Set passphrase': 'Définir la phrase secrète',
  Settings: 'Réglages',
  Share: 'Partager',
  'Show conversation': 'Afficher la conversation',
  Sidekick: 'Sidekick',
  'Smart home': 'Maison connectée',
  'Smart home connection': 'Connexion à la maison connectée',
  Mail: 'E-mail',
  'Mail connection': 'Connexion e-mail',
  Sound: 'Son',
  'Speak answers': 'Dire les réponses à voix haute',
  'Speech speed': 'Vitesse de la voix',
  Speed: 'Vitesse',
  'Speed test': 'Test de vitesse',
  Stop: 'Arrêter',
  'Stop asking about this': 'Ne plus poser de questions dessus',
  'Stop dictating': 'Arrêter la dictée',
  'Stop listening by itself when I pause': 'Arrêter l’écoute tout seul quand je fais une pause',
  'Spoken answers off. Tap to turn on.': 'Réponses vocales désactivées. Touchez pour les activer.',
  'Spoken answers on. Tap to mute.': 'Réponses vocales activées. Touchez pour couper le son.',
  'Stop speaking and mute answers': 'Arrêter la voix et couper les réponses vocales',
  'Show the whole answer': 'Afficher toute la réponse',
  'Stop reading aloud': 'Arrêter la lecture à voix haute',
  Storage: 'Stockage',
  'Suggest follow-ups': 'Proposer des suites',
  'Suggest private facts': 'Proposer des faits privés',
  'Take photo': 'Prendre une photo',
  'Technical options most people never need.':
    'Options techniques dont la plupart des gens n’ont jamais besoin.',
  Terms: 'Conditions',
  'That passphrase doesn’t open this backup. Check it and try again.':
    'Cette phrase secrète n’ouvre pas cette sauvegarde. Vérifiez-la et réessayez.',
  'The backup file is damaged or incomplete. Nothing was changed.':
    'Le fichier de sauvegarde est endommagé ou incomplet. Rien n’a été modifié.',
  'The passphrase was removed from this phone. Earlier backups still need it.':
    'La phrase secrète a été retirée de ce téléphone. Les sauvegardes précédentes en ont toujours besoin.',
  'The phone couldn’t read or write the file. Nothing was changed.':
    'Le téléphone n’a pas pu lire ou écrire le fichier. Rien n’a été modifié.',
  'The phone’s apps Sidekick can use for you.':
    'Les applis du téléphone que Sidekick peut utiliser pour vous.',
  'The two don’t match yet.': 'Les deux ne correspondent pas encore.',
  'There is not enough free storage on the phone for this.':
    'Il n’y a pas assez d’espace libre sur le téléphone pour cela.',
  'Things Sidekick does by itself.': 'Ce que Sidekick fait de lui-même.',
  'This backup was made by a newer Sidekick. Update the app, then restore.':
    'Cette sauvegarde a été faite par un Sidekick plus récent. Mettez l’appli à jour, puis restaurez.',
  'This file is not a Sidekick backup.': 'Ce fichier n’est pas une sauvegarde Sidekick.',
  'This version of the app can’t do backups yet. Update Sidekick from the store.':
    'Cette version de l’appli ne sait pas encore faire de sauvegardes. Mettez Sidekick à jour depuis le store.',
  Timeline: 'Chronologie',
  'Try again': 'Réessayer',
  'Understand other languages around me': 'Comprendre les autres langues autour de moi',
  'Usage access': 'Accès aux données d’utilisation',
  'Use this part': 'Utiliser cette partie',
  'Version, what’s new, privacy policy and feedback.':
    'Version, nouveautés, politique de confidentialité et commentaires.',
  'Vibrate on send and listen': 'Vibrer à l’envoi et à l’écoute',
  Voice: 'Voix',
  'Voice for answers': 'Voix des réponses',
  'Voice typing keyboard': 'Clavier de saisie vocale',
  'Wake word': 'Mot d’activation',
  'What Sidekick did': 'Ce que Sidekick a fait',
  'What Sidekick remembers about you.': 'Ce que Sidekick retient à votre sujet.',
  'What is kept, what goes online, and deleting.':
    'Ce qui est conservé, ce qui va en ligne, et la suppression.',
  'What the camera and microphone remember.': 'Ce que la caméra et le micro retiennent.',
  'What this phone can and can’t do.': 'Ce que ce téléphone peut et ne peut pas faire.',
  'What uses space and how long things are kept.':
    'Ce qui prend de la place et combien de temps les choses sont gardées.',
  'What was said': 'Ce qui a été dit',
  "What's new": 'Nouveautés',
  'Where notes go': 'Où vont les notes',
  'Where reminders go': 'Où vont les rappels',
  'You choose the folder. Keep the file somewhere other than this phone.':
    'Vous choisissez le dossier. Gardez le fichier ailleurs que sur ce téléphone.',
  'Your automations: Run my automations by name':
    'Vos automatisations : Lancer mes automatisations par leur nom',
  'Your data': 'Vos données',
  'Your data sources': 'Vos sources de données',
  'Your own search server': 'Votre propre serveur de recherche',
  'Ask before using other apps': "Demander avant d'utiliser d'autres applis",
  'Keep small pictures for': 'Garder les petites images pendant',
  'Location permission': 'Autorisation de localisation',
  'Notifications permission': 'Autorisation des notifications',
  'Permission to start calls': 'Autorisation de lancer des appels',
  'Photos permission': 'Autorisation des photos',
  'Apps Sidekick may read': 'Apps que Sidekick peut lire',
  'Stop filming': 'Arrêter le film',
  'Delete a stretch of time': 'Supprimer une période',
  '{n} s': '{n} s',
  '{n} min': '{n} min',
  'About {time}': 'Environ {time}',
  'Finding it on your phone': 'Recherche sur le téléphone',
  Writing: 'Rédaction',
  'Looking it up': 'Recherche',
  'Working it out': 'Calcul',
  'Setting it up': 'Mise en place',
  'Working on it': 'En cours',
  'Waiting for its turn': 'Attend son tour',
  'Needs you': 'A besoin de vous',
  'Done in {time}': 'Terminé en {time}',
  'Stopped when the app closed': 'Arrêté à la fermeture de l’app',
  'Could not finish': 'N’a pas pu aboutir',
  Stopped: 'Arrêté',
  'A step did not work': 'Une étape n’a pas fonctionné',
  'Switching to your chat…': 'Je passe à ton chat…',
  'Finishing a task step, then answering…': 'Je termine une étape de tâche, puis je réponds…',
  'Run again': 'Relancer',
  Done: 'Terminé',
  Failed: 'Échec',
  Running: 'En cours',
  Tasks: 'Tâches',
  'Nothing running. Ask for something with several steps and it runs here.':
    'Rien en cours. Demandez quelque chose en plusieurs étapes et cela s’exécutera ici.',
  'Notify me about tasks': 'Me prévenir pour les tâches',
  'Tasks, {n} open': 'Tâches, {n} ouvertes',
  'Draft ready': 'Brouillon prêt',
  'Could be downloaded': 'Peut être téléchargé',
  'Voice chat': 'Chat vocal',
  'Stop voice chat': 'Arrêter le chat vocal',
  'Voice chat: listening': 'Chat vocal : j’écoute',
  Mute: 'Couper le micro',
  Unmute: 'Réactiver le micro',
  'Voice chat: muted': 'Chat vocal : micro coupé',
  'Voice chat: speaking': 'Chat vocal : je parle',
  'Voice chat: thinking': 'Chat vocal : je réfléchis',
  'Talk back and forth: I listen, answer out loud and listen again':
    'Parler à tour de rôle : j’écoute, je réponds à voix haute et j’écoute de nouveau',
  'Opens the camera full screen to take one photo':
    'Ouvre l’appareil photo en plein écran pour une photo',
  Context: 'Contexte',
  'Context: hearing on, seeing off': 'Contexte : écoute activée, vue désactivée',
  'Context: hearing off, seeing on': 'Contexte : écoute désactivée, vue activée',
  'Context: hearing on, seeing on': 'Contexte : écoute activée, vue activée',
  'Context: hearing off, seeing off': 'Contexte : écoute désactivée, vue désactivée',
  'Context: seeing on': 'Contexte : vue activée',
  'Context: seeing off': 'Contexte : vue désactivée',
  'Context is how Sidekick understands what is going on around you.':
    'Le contexte, c’est la façon dont Sidekick comprend ce qui se passe autour de vous.',
  Hearing: 'Écoute',
  'Listens for your wake word and remembers what is said around you.':
    'Guette votre mot d’activation et retient ce qui se dit autour de vous.',
  Seeing: 'Vue',
  'Looks through the camera and remembers what it sees.':
    'Regarde par la caméra et retient ce qu’elle voit.',
  'All of it stays on this phone. Nothing is uploaded.':
    'Tout reste sur ce téléphone. Rien n’est envoyé.',
  'Seeing is on: I keep looking through the camera and remember what I see, until you switch it off in Context. The camera at the bottom takes just one photo.':
    'La vue est activée : je continue de regarder par la caméra et je retiens ce que je vois, jusqu’à ce que vous la désactiviez dans Contexte. L’appareil photo en bas ne prend qu’une photo.',
  More: 'Plus',
  'Live captions': 'Sous-titres en direct',
  'What Sidekick remembers: you, people, notes, timeline.':
    'Ce dont Sidekick se souvient : vous, les personnes, les notes, la chronologie.',
  'Subtitles of speech or phone sound on screen, right now. Not saved like Context.':
    'Sous-titres à l’écran de la parole ou du son du téléphone, à l’instant. Non conservés comme le contexte.',
  'Nothing in this chat is saved while it is on':
    'Tant que c’est activé, rien de ce chat n’est enregistré',
  'A recording is still being saved': 'Un enregistrement est encore en cours de sauvegarde',
  'Ask off the record': 'Demander hors enregistrement',
  Close: 'Fermer',
  'Go offline': 'Passer hors ligne',
  'Handing this to a task, about {time}.': 'Je confie cela à une tâche, environ {time}.',
  Leave: 'Quitter',
  'Leave off the record?': 'Quitter le mode hors enregistrement ?',
  'Leave voice chat?': 'Quitter la discussion vocale ?',
  'Off the record · {time}': 'Hors enregistrement · {time}',
  'Off the record. Nothing here is saved.': 'Hors enregistrement. Rien n’est enregistré ici.',
  'Off the record: not saved, and gone when you leave':
    'Hors enregistrement : rien n’est gardé, et tout disparaît en quittant',
  'Online tasks are still running. Go offline and stop them?':
    'Des tâches en ligne sont encore en cours. Passer hors ligne et les arrêter ?',
  'Opens the photos full screen': 'Ouvre les photos en plein écran',
  'Opens the task': 'Ouvre la tâche',
  'Photo {n} of {total}': 'Photo {n} sur {total}',
  'Something is still running here. Leaving ends this chat and nothing from it is kept.':
    'Quelque chose est encore en cours ici. Quitter met fin à cette discussion et rien n’est conservé.',
  Task: 'Tâche',
  'Task: {name}': 'Tâche : {name}',
  'The answer being given will stop.': 'La réponse en cours sera arrêtée.',
  'Turn off': 'Désactiver',
  'Turning Context off now can cut it short. Turn it off anyway?':
    'Désactiver Contexte maintenant peut couper l’enregistrement. Le désactiver quand même ?',
  '{n} photos': '{n} photos',
  'Delete this moment': 'Supprimer ce moment',
  'Not this one': 'Pas celui-ci',
  Brightness: 'Luminosité',
  'Choose from the gallery': 'Choisir dans la galerie',
  'Flash off': 'Flash désactivé',
  'Flash on': 'Flash activé',
  'Flash when it is dark': 'Flash en cas de faible luminosité',
  'Grid lines': 'Grille',
  Light: 'Lampe',
  'Photo mode': 'Mode photo',
  'Recording {time}': 'Enregistrement {time}',
  Retake: 'Reprendre',
  'Self-timer off': 'Retardateur désactivé',
  'Self-timer {n} seconds': 'Retardateur {n} secondes',
  'Start filming': 'Lancer le film',
  'Telephoto camera': 'Téléobjectif',
  'The photo waits for you to use it or retake it. Hold to save it to memory with a voice note instead.':
    'La photo attend que vous l’utilisiez ou la repreniez. Maintenez pour l’enregistrer en mémoire avec une note vocale.',
  'The photo you took': 'La photo prise',
  'Use photo': 'Utiliser la photo',
  'Use the back camera': 'Utiliser la caméra arrière',
  'Use the front camera': 'Utiliser la caméra avant',
  Video: 'Vidéo',
  'Video mode': 'Mode vidéo',
  'Wide camera': 'Objectif ultra grand-angle',
  'Zoom {zoom}': 'Zoom {zoom}',
  'Drag a box over the part you want to ask about.':
    'Faites glisser un cadre sur la partie qui vous intéresse.',
  'Let Sidekick read the text on your screen?':
    'Autoriser Sidekick à lire le texte de votre écran ?',
  'Sidekick uses Android’s Accessibility service to read the text shown on your screen, including text from other apps, such as messages, web pages and emails, when you ask it a question like “what’s on my screen?” or “summarise this”. It does this only when you ask. It does not tap, type or change anything in other apps, and it does not take screenshots with this service.':
    'Sidekick utilise le service d’accessibilité d’Android pour lire le texte affiché à l’écran, y compris celui d’autres applications (messages, pages web, e-mails), quand vous lui posez une question comme « qu’y a-t-il sur mon écran ? » ou « résume ça ». Il ne le fait que lorsque vous le demandez. Il ne touche, ne tape et ne modifie rien dans les autres applications, et ce service ne fait pas de captures d’écran.',
  'The text is read and answered on your phone by Sidekick’s on-device model. It is not sent to us or to anyone else, and Sidekick has no servers. It is kept only until you close the answer (up to 2 hours for “recent screens”; you can clear it any time). Some apps hide their text from every app that is not a screen reader; Sidekick will not see that. You can exclude apps in Settings, and switch this off any time in Android’s Accessibility settings.':
    'Le texte est lu et traité sur votre téléphone par le modèle de Sidekick. Il n’est envoyé ni à nous ni à personne d’autre, et Sidekick n’a pas de serveurs. Il n’est conservé que jusqu’à la fermeture de la réponse (jusqu’à 2 heures pour les « écrans récents » ; vous pouvez l’effacer à tout moment). Certaines applications cachent leur texte à toute application qui n’est pas un lecteur d’écran ; Sidekick ne le verra pas. Vous pouvez exclure des applications dans les réglages et désactiver ce service à tout moment dans les réglages d’accessibilité d’Android.',
  'This is not an accessibility tool. Android will warn that the service can “see what’s on your screen”. That is correct: it can see it, and this is the only way Sidekick uses that access.':
    'Ce n’est pas un outil d’accessibilité. Android vous avertira que le service peut « voir ce qui s’affiche sur votre écran ». C’est exact : il peut le voir, et c’est la seule façon dont Sidekick utilise cet accès.',
  'Agree and continue': 'Accepter et continuer',
  'Let Sidekick remember what you see on screen?':
    'Autoriser Sidekick à retenir ce que vous voyez à l’écran ?',
  'Sidekick can also remember the text you see in apps, so you can search it later (“what did Sam say about the book?”). While this is on, it reads the text of each screen you look at, not only when you ask. It keeps it on this phone, encrypted, for 7 days (you choose), skips password fields and the apps you exclude, and deletes it when you tell it to.':
    'Sidekick peut aussi retenir le texte que vous voyez dans les applications, pour que vous puissiez le chercher plus tard (« qu’a dit Sam à propos du livre ? »). Tant que c’est activé, il lit le texte de chaque écran que vous regardez, et pas seulement quand vous demandez. Il le garde sur ce téléphone, chiffré, pendant 7 jours (à vous de choisir), ignore les champs de mot de passe et les applications exclues, et l’efface quand vous le demandez.',
  'It is not included in backups or in Export everything unless you turn that on. Nothing is sent anywhere. This is off until you agree below.':
    'Il n’est pas inclus dans les sauvegardes ni dans « Tout exporter » sauf si vous l’activez. Rien n’est envoyé ailleurs. C’est désactivé tant que vous n’acceptez pas ci-dessous.',
  'Turn it on in Android': 'Activer dans Android',
  'Android opens its Accessibility settings. Find Sidekick (under Downloaded apps or Installed apps), turn it on and confirm. Android will warn you; that is the warning explained on the last screen.':
    'Android ouvre ses réglages d’accessibilité. Trouvez Sidekick (sous « Applications téléchargées » ou « Applications installées »), activez-le et confirmez. Android vous avertira ; c’est l’avertissement expliqué sur l’écran précédent.',
  'Open Android settings': 'Ouvrir les réglages d’Android',
  'Reading {n} of {m}': 'Lecture {n} sur {m}',
  'Back a bit': 'Un peu en arrière',
  'Resume reading aloud': 'Reprendre la lecture à voix haute',
  'Pause reading aloud': 'Mettre la lecture à voix haute en pause',
  'Skip ahead': 'Passer en avant',
  'Remember this': 'À retenir',
  Erase: 'Effacer',
  'There is no photo to erase from. Ask Sidekick about a photo, then tap “Brush over it”.':
    'Aucune photo à retoucher. Pose une question à Sidekick sur une photo, puis touche « Brush over it ».',
  '1 day': '1 jour',
  '1 download takes about {size} on this phone. {free} is free.':
    '1 téléchargement occupe environ {size} sur ce téléphone. {free} sont libres.',
  '1 memory': '1 souvenir',
  '1 screen kept.': '1 écran conservé.',
  'A note needs some words.': 'Une note doit contenir quelques mots.',
  'A one-time download of {size}; you can leave the app while it runs.':
    'Un téléchargement unique de {size} ; vous pouvez quitter l’app pendant ce temps.',
  'About 1 minute left': 'Environ 1 minute restante',
  'About {h} h {m} min left': 'Environ {h} h {m} min restantes',
  'About {n} minutes left': 'Environ {n} minutes restantes',
  'Action items are offered as follow-ups in Memory › To-dos; nothing is used until you approve it.':
    'Les actions à faire sont proposées comme suivis dans Mémoire › À faire ; rien n’est utilisé tant que vous ne l’avez pas approuvé.',
  Add: 'Ajouter',
  'Add Documents': 'Ajouter Documents',
  'Add Quick Settings tile': 'Ajouter la tuile des réglages rapides',
  'Add a time for this reminder first.': 'Ajoutez d’abord une heure pour ce rappel.',
  'Add an app (package name)': 'Ajouter une app (nom du paquet)',
  'Add another folder': 'Ajouter un autre dossier',
  'Add another photo folder': 'Ajouter un autre dossier de photos',
  'Add camera photos': 'Ajouter les photos de l’appareil photo',
  'Add feed': 'Ajouter un flux',
  'Add files': 'Ajouter des fichiers',
  'Add files from Downloads': 'Ajouter des fichiers depuis Téléchargements',
  'Add home-screen widget': 'Ajouter un widget à l’écran d’accueil',
  'Add one in Settings › Accessibility › Spoken Content › Voices.':
    'Ajoutez-en une dans Réglages › Accessibilité › Contenu énoncé › Voix.',
  'Add screenshots': 'Ajouter des captures d’écran',
  'Address of your Home Assistant box': 'Adresse de votre boîtier Home Assistant',
  'Adds this routine': 'Ajoute cette routine',
  'Agree and download ({size} GB)': 'Accepter et télécharger ({size} Go)',
  'Agreed to notes: what they say is remembered.':
    'A accepté les notes : ce que la personne dit est mémorisé.',
  Allow: 'Autoriser',
  'Allow exact reminder times': 'Autoriser les heures de rappel exactes',
  'Allow location': 'Autoriser la localisation',
  'Allow only some photos': 'Autoriser seulement certaines photos',
  'Allow the rest': 'Autoriser le reste',
  'Allow ticked': 'Autoriser les cases cochées',
  'Allow {name}': 'Autoriser {name}',
  'Allow “Sidekick memory” in the phone’s settings':
    'Autoriser « Mémoire de Sidekick » dans les réglages du téléphone',
  Allowed: 'Autorisé',
  'An assistant that sees and hears what you do, remembers it, and answers questions about it.':
    'Un assistant qui voit et entend ce que vous faites, s’en souvient et répond aux questions à ce sujet.',
  'An assistant you ask by voice or text. Show it a photo or tell it something, and it remembers and answers questions about it.':
    'Un assistant à qui vous parlez ou écrivez. Montrez-lui une photo ou dites-lui quelque chose : il s’en souvient et répond aux questions.',
  'Anything to remember about {name}': 'Quelque chose à retenir sur {name}',
  'Apple Home is blocked for Sidekick: allow it under Settings → Privacy & Security → HomeKit.':
    'Apple Maison est bloqué pour Sidekick : autorisez-le dans Réglages → Confidentialité et sécurité → HomeKit.',
  'Apple Home: the first time you ask, iPhone asks whether Sidekick may use your home. Commands go from this iPhone to your accessories through Apple Home and nowhere else.':
    'Apple Maison : la première fois, l’iPhone demande si Sidekick peut utiliser votre maison. Les commandes vont de cet iPhone à vos accessoires via Apple Maison, et nulle part ailleurs.',
  Approve: 'Approuver',
  'Apps that are never read': 'Apps jamais lues',
  'Ask Sidekick to draw something and it makes the picture on this phone.':
    'Demandez à Sidekick de dessiner quelque chose et il crée l’image sur ce téléphone.',
  'Ask about this': 'Poser une question à ce sujet',
  'Ask about, summarise or translate what is on your screen, from the tile, widget or voice':
    'Posez des questions, résumez ou traduisez ce qui est à l’écran, depuis la tuile, le widget ou la voix',
  'Ask “what’s on my screen?”, “summarise this” or “translate this”, pull out dates, addresses and tracking numbers, have a reply drafted, or hear a page read aloud, from the Read my screen tile, the widget or by voice, without making Sidekick your phone’s assistant. It only reads: it never taps, types or changes anything in other apps, takes no screenshots, and nothing leaves your phone.':
    'Demandez « qu’y a-t-il sur mon écran ? », « résume ça » ou « traduis ça », extrayez des dates, des adresses et des numéros de suivi, faites rédiger une réponse ou écoutez une page à voix haute, depuis la tuile Lire mon écran, le widget ou la voix, sans faire de Sidekick l’assistant de votre téléphone. Il ne fait que lire : il ne touche, ne saisit et ne modifie jamais rien dans les autres apps, ne fait aucune capture d’écran, et rien ne quitte votre téléphone.',
  'Audio no longer kept': 'Audio plus conservé',
  Available: 'Disponible',
  'Back 5 seconds': 'Reculer de 5 secondes',
  'Back to moment': 'Retour au moment',
  'Back up now': 'Sauvegarder maintenant',
  'Backed up to Google Drive.': 'Sauvegardé sur Google Drive.',
  'Backing up…': 'Sauvegarde en cours…',
  'Backup failed; see the chat.': 'Échec de la sauvegarde ; voir le chat.',
  'Being tracked': 'Suivi en cours',
  'Brush over what to remove, a little wider than it, then tap Erase.':
    'Passez le pinceau sur ce qu’il faut retirer, un peu plus large, puis touchez Effacer.',
  'By downloading you agree to the terms below.':
    'En téléchargeant, vous acceptez les conditions ci-dessous.',
  'Calendar permission was not given.': 'L’autorisation du calendrier n’a pas été accordée.',
  'Captions could not start.': 'Impossible de démarrer les sous-titres.',
  'Checking…': 'Vérification…',
  'Choose a folder for the export…': 'Choisissez un dossier pour l’export…',
  'Choose a screenshot': 'Choisir une capture d’écran',
  'Choose in the screen that opened, then come back.':
    'Choisissez dans l’écran qui s’est ouvert, puis revenez.',
  'Close captions': 'Fermer les sous-titres',
  'Close this tip': 'Fermer cette astuce',
  'Connected. Smart home is on.': 'Connecté. La maison connectée est activée.',
  'Contacts permission was not given.': 'L’autorisation des contacts n’a pas été accordée.',
  'Contrast: high': 'Contraste : élevé',
  'Contrast: normal': 'Contraste : normal',
  'Couldn’t keep that.': 'Impossible de conserver cela.',
  'Couldn’t open settings.': 'Impossible d’ouvrir les réglages.',
  'Couldn’t open the calendar.': 'Impossible d’ouvrir le calendrier.',
  'Couldn’t open the photo.': 'Impossible d’ouvrir la photo.',
  'Couldn’t open the picker.': 'Impossible d’ouvrir le sélecteur.',
  'Couldn’t read that time': 'Impossible de lire cette heure',
  Delete: 'Supprimer',
  'Delete all': 'Tout supprimer',
  'Delete all screen memories': 'Supprimer tous les souvenirs d’écran',
  'Delete all screen memories?': 'Supprimer tous les souvenirs d’écran ?',
  'Delete memory': 'Supprimer le souvenir',
  'Delete this note': 'Supprimer cette note',
  'Delete this place?': 'Supprimer ce lieu ?',
  'Delete this row': 'Supprimer cette ligne',
  'Delete {name}': 'Supprimer {name}',
  'Delete {name} and everything they said': 'Supprimer {name} et tout ce que cette personne a dit',
  'Delete {name}?': 'Supprimer {name} ?',
  Dismiss: 'Ignorer',
  'Done speaking': 'J’ai fini de parler',
  'Done: if it isn’t right, undo or brush a bit wider.':
    'Terminé : si ce n’est pas bon, annulez ou passez un peu plus large.',
  'Download now': 'Télécharger maintenant',
  'Download progress': 'Progression du téléchargement',
  'Download {size} now on mobile data, or wait for Wi-Fi?':
    'Télécharger {size} maintenant en données mobiles, ou attendre le Wi-Fi ?',
  'Downloading the picture model': 'Téléchargement du modèle d’images',
  'Downloading {name}': 'Téléchargement de {name}',
  'Due {when}': 'Échéance {when}',
  'Each chip is timed on your next question.':
    'Chaque puce est chronométrée à votre prochaine question.',
  Edit: 'Modifier',
  Email: 'E-mail',
  'English ⇄ {name}': 'Anglais ⇄ {name}',
  'Erase more': 'Effacer davantage',
  'Every weekday at 8am brief me': 'Chaque jour ouvré à 8 h, fais-moi un point',
  'Everything Sidekick did for you, newest first. Nothing is kept here while you are off the record.':
    'Tout ce que Sidekick a fait pour vous, le plus récent d’abord. Rien n’est conservé ici en mode confidentiel.',
  'Everything works with no internet, even in airplane mode. Only web search goes online, and only if you turn it on.':
    'Tout fonctionne sans internet, même en mode avion. Seule la recherche web passe par internet, et seulement si vous l’activez.',
  'Export everything first': 'Tout exporter d’abord',
  '1 file could not be read and is not in it.': '1 fichier n’a pas pu être lu et n’y figure pas.',
  '{n} files could not be read and are not in it.':
    '{n} fichiers n’ont pas pu être lus et n’y figurent pas.',
  'Export stopped. Nothing was saved.': 'Export arrêté. Rien n’a été enregistré.',
  'There is not enough free storage for the export, so nothing was saved. Free some space or pick another folder, then try again.':
    'Il n’y a pas assez d’espace libre pour l’export, rien n’a donc été enregistré. Libérez de l’espace ou choisissez un autre dossier, puis réessayez.',
  'The export could not be written, so nothing was saved. Try again, or pick another folder.':
    'L’export n’a pas pu être écrit, rien n’a donc été enregistré. Réessayez ou choisissez un autre dossier.',
  'Stopping the export…': 'Arrêt de l’export…',
  'Exporting: {done} of {total} files.': 'Export : {done} fichiers sur {total}.',
  'Keep Sidekick open until it is done: in the background the phone may pause or end the export.':
    'Gardez Sidekick ouvert jusqu’à la fin : en arrière-plan, le téléphone peut suspendre ou interrompre l’export.',
  'Stop the export': 'Arrêter l’export',
  'The last export was cut off because Sidekick was closed. Export again. If its folder has a file that ends in “.part”, delete that file.':
    'Le dernier export a été interrompu parce que Sidekick a été fermé. Relancez l’export. Si le dossier contient un fichier qui se termine par « .part », supprimez-le.',
  'Stopped. Nothing was changed.': 'Arrêté. Rien n’a été modifié.',
  'Saving the backup in the folder…': 'Enregistrement de la sauvegarde dans le dossier…',
  'Exported {n} files to “{folder}”.': '{n} fichiers exportés vers « {folder} ».',
  'Exported 1 file to “{folder}”.': '1 fichier exporté vers « {folder} ».',
  'Filling it in…': 'Remplissage…',
  'Find Sidekick under Downloaded apps or Installed apps and switch it on. If the switch is greyed out because Sidekick was installed from a file, open Sidekick’s App info, tap the three dots and choose Allow restricted settings, then try again.':
    'Trouvez Sidekick sous Apps téléchargées ou Apps installées et activez-le. Si le commutateur est grisé parce que Sidekick a été installé depuis un fichier, ouvrez les infos de l’app Sidekick, touchez les trois points, choisissez Autoriser les paramètres soumis à restrictions, puis réessayez.',
  'Follow-ups': 'Suivis',
  'Forward 5 seconds': 'Avancer de 5 secondes',
  'Full screen': 'Plein écran',
  'Get voice': 'Obtenir la voix',
  'Getting Sidekick ready': 'Préparation de Sidekick',
  'Getting {name} speech ({mb} MB)': 'Récupération de la voix {name} ({mb} Mo)',
  'Has not agreed to notes. With consent mode on, what they say is not kept.':
    'N’a pas accepté les notes. Avec le mode consentement activé, ce que la personne dit n’est pas conservé.',
  Hide: 'Masquer',
  'High contrast, off': 'Contraste élevé, désactivé',
  'High contrast, on': 'Contraste élevé, activé',
  'How Sidekick works': 'Comment fonctionne Sidekick',
  'If one of these is a person, rename them and they go back in the list.':
    'Si l’une d’elles est une personne, renommez-la et elle revient dans la liste.',
  'Include in backups and Export everything': 'Inclure dans les sauvegardes et Tout exporter',
  'Is this {name}?': 'Est-ce {name} ?',
  'It is switched on.': 'Il est activé.',
  "It's a small AI that runs on your phone, so it isn't an expert on deep specifics and can get things wrong. Check anything important.":
    'C’est une petite IA qui tourne sur votre téléphone ; elle n’est donc pas experte des détails pointus et peut se tromper. Vérifiez tout ce qui est important.',
  'Its limits': 'Ses limites',
  'Just freed {size} of old media.': '{size} de vieux médias viennent d’être libérés.',
  'Keep less so it fits': 'Conserver moins pour que cela tienne',
  'Keep screen memories for': 'Conserver les souvenirs d’écran pendant',
  'Keep these captions as a note': 'Conserver ces sous-titres comme note',
  'Kept in Notes': 'Conservé dans Notes',
  'Kept in Sidekick since {when}; edit it, delete it or send it to a notes app.':
    'Conservée dans Sidekick depuis {when} ; modifiez-la, supprimez-la ou envoyez-la vers une app de notes.',
  'Keyboard settings': 'Réglages du clavier',
  Kind: 'Type',
  'Language packs use {size} on this phone. {free} free.':
    'Les packs de langue occupent {size} sur ce téléphone. {free} libres.',
  'Larger text': 'Texte plus grand',
  'Last backup: {when}.': 'Dernière sauvegarde : {when}.',
  'Last heard {when}.': 'Dernière écoute : {when}.',
  'Less than a minute left': 'Moins d’une minute restante',
  'Listening back…': 'Réécoute…',
  'Listening…': 'Écoute…',
  'Load more': 'Charger plus',
  'Location isn’t allowed for Sidekick yet.':
    'La localisation n’est pas encore autorisée pour Sidekick.',
  'Location unknown. Allow location for Sidekick, start listening, then try again.':
    'Position inconnue. Autorisez la localisation pour Sidekick, lancez l’écoute, puis réessayez.',
  'Long-lived access token': 'Jeton d’accès longue durée',
  'Long-press the home screen, tap Widgets and pick Sidekick.':
    'Appuyez longuement sur l’écran d’accueil, touchez Widgets et choisissez Sidekick.',
  'Make Sidekick the phone’s assistant': 'Faire de Sidekick l’assistant du téléphone',
  'Make the token in Home Assistant: your profile, Security, Long-lived access tokens. The address and token are kept in this phone’s secure keystore and are not in exports or backups.':
    'Créez le jeton dans Home Assistant : votre profil, Sécurité, Jetons d’accès longue durée. L’adresse et le jeton sont conservés dans le stockage sécurisé de ce téléphone et ne figurent ni dans les exports ni dans les sauvegardes.',
  'Memories ({n})': 'Souvenirs ({n})',
  'Messages and notifications': 'Messages et notifications',
  'Music and video': 'Musique et vidéo',
  'Name, e.g. Work': 'Nom, p. ex. Travail',
  'Named automatically (they said their name).':
    'Nommée automatiquement (la personne a dit son nom).',
  'Needs a full https:// address.': 'Nécessite une adresse https:// complète.',
  'Needs a full https:// address; not used.':
    'Nécessite une adresse https:// complète ; non utilisée.',
  'Needs: {needs}': 'Nécessite : {needs}',
  'Never read, and never remembered. Starts with password managers, banks and payment, and health apps; remove any you want, add more by package name.':
    'Jamais lues, jamais mémorisées. Au départ : gestionnaires de mots de passe, banques et paiement, apps de santé ; retirez celles que vous voulez, ajoutez-en par nom de paquet.',
  'New name for {name}': 'Nouveau nom pour {name}',
  'New note': 'Nouvelle note',
  'New routine': 'Nouvelle routine',
  'News feed address': 'Adresse du flux d’actualités',
  No: 'Non',
  'No account, no cloud. Nothing you say, show or type is sent to anyone.':
    'Pas de compte, pas de cloud. Rien de ce que vous dites, montrez ou saisissez n’est envoyé à qui que ce soit.',
  'No apps yet.': 'Pas encore d’apps.',
  'No facts saved yet.': 'Aucun fait enregistré pour l’instant.',
  'No follow-ups yet.': 'Pas encore de suivis.',
  'No notes with those words.': 'Aucune note avec ces mots.',
  'No notes yet.': 'Pas encore de notes.',
  'No saved photos yet. Photos you ask about are kept here.':
    'Pas encore de photos enregistrées. Les photos sur lesquelles vous posez des questions sont conservées ici.',
  'No time': 'Pas d’heure',
  'No voices yet. They appear as Sidekick hears people.':
    'Pas encore de voix. Elles apparaissent quand Sidekick entend des personnes.',
  'None yet.': 'Aucune pour l’instant.',
  'Not allowed. The phone will not ask again: open its settings to allow it.':
    'Non autorisé. Le téléphone ne redemandera pas : ouvrez ses réglages pour l’autoriser.',
  'Not allowed. You can allow it later in Settings → Connections, or when you ask for it.':
    'Non autorisé. Vous pourrez l’autoriser plus tard dans Réglages → Connexions, ou quand vous en ferez la demande.',
  'Not available in this version of Sidekick.': 'Non disponible dans cette version de Sidekick.',
  'Not available on this phone': 'Non disponible sur ce téléphone',
  'Not backed up yet.': 'Pas encore sauvegardé.',
  'Not found.': 'Introuvable.',
  'Not tracked yet': 'Pas encore suivi',
  'Notes you write here or ask Sidekick to keep.':
    'Notes que vous écrivez ici ou que Sidekick doit conserver.',
  'Nothing kept yet. Share something to Sidekick from any app, or use a button above.':
    'Rien de conservé pour l’instant. Partagez quelque chose vers Sidekick depuis n’importe quelle app, ou utilisez un bouton ci-dessus.',
  'Nothing kept.': 'Rien de conservé.',
  'Nothing remembered yet.': 'Rien de mémorisé pour l’instant.',
  'Nothing remembered yet. What Sidekick sees, hears or is told to remember shows up here, by day.':
    'Rien de mémorisé pour l’instant. Ce que Sidekick voit, entend ou doit retenir apparaît ici, jour par jour.',
  'Nothing to allow: it opens your email app.':
    'Rien à autoriser : cela ouvre votre app de messagerie.',
  'Nothing to allow: it opens your music app.':
    'Rien à autoriser : cela ouvre votre app de musique.',
  'Nothing to allow: the phone starts the call after you confirm.':
    'Rien à autoriser : le téléphone lance l’appel après votre confirmation.',
  'Nothing yet. Ask Sidekick to add an event or set an alarm and it shows here.':
    'Rien pour l’instant. Demandez à Sidekick d’ajouter un événement ou de régler une alarme et cela apparaîtra ici.',
  'Nothing yet. When you say e.g. “{name}, can you send the report by Friday?” it shows here.':
    'Rien pour l’instant. Quand vous dites par exemple « {name}, peux-tu envoyer le rapport d’ici vendredi ? », cela apparaît ici.',
  'Notifications are off for Sidekick, so results show only in the chat.':
    'Les notifications sont désactivées pour Sidekick ; les résultats n’apparaissent donc que dans le chat.',
  'Notifications are off for Sidekick, so this reminder will not alert you.':
    'Les notifications sont désactivées pour Sidekick ; ce rappel ne vous alertera donc pas.',
  OK: 'OK',
  'Off by default, with its own agreement. When on, Sidekick keeps the text of what you look at, encrypted on this phone, so you can ask “what was that article I read about …?” or “what was that number?”. Passwords, codes and card numbers are never kept.':
    'Désactivé par défaut, avec son propre accord. Quand il est activé, Sidekick conserve le texte de ce que vous regardez, chiffré sur ce téléphone, pour que vous puissiez demander « quel était cet article que j’ai lu sur … ? » ou « quel était ce numéro ? ». Les mots de passe, codes et numéros de carte ne sont jamais conservés.',
  'Off the record: shown here only, and can’t be kept.':
    'Confidentiel : affiché ici seulement, et ne peut pas être conservé.',
  'Off. Nothing is read.': 'Désactivé. Rien n’est lu.',
  'Off: screen memories stay on this phone only. On: they go into Drive backups and exports like everything else.':
    'Désactivé : les souvenirs d’écran restent uniquement sur ce téléphone. Activé : ils vont dans les sauvegardes Drive et les exports comme tout le reste.',
  'Off: turn on “Back up to Google Drive” in Connections.':
    'Désactivé : activez « Sauvegarder sur Google Drive » dans Connexions.',
  'Offline knowledge uses {size} on this phone. {free} free.':
    'Les connaissances hors ligne occupent {size} sur ce téléphone. {free} libres.',
  'Offline packs are not on the iPhone yet.':
    'Les packs hors ligne ne sont pas encore sur l’iPhone.',
  'On iPhone the speakers can’t be told apart, and captions stop when you leave this screen.':
    'Sur iPhone, les locuteurs ne sont pas distingués, et les sous-titres s’arrêtent quand vous quittez cet écran.',
  'On iPhone: {list}': 'Sur iPhone : {list}',
  'On. Sidekick reads the text on your screen only when you ask.':
    'Activé. Sidekick lit le texte de votre écran uniquement quand vous le demandez.',
  'Only kept facts are used in answers.':
    'Seuls les faits conservés sont utilisés dans les réponses.',
  Open: 'Ouvrir',
  'Open Android’s Accessibility settings': 'Ouvrir les réglages d’accessibilité d’Android',
  'Open full screen': 'Ouvrir en plein écran',
  'Open in {app}': 'Ouvrir dans {app}',
  'Open notes': 'Ouvrir les notes',
  'Open phone settings': 'Ouvrir les réglages du téléphone',
  'Open settings': 'Ouvrir les réglages',
  'Open storage settings': 'Ouvrir les réglages de stockage',
  'Opens a draft in your email app, with only the app version and phone model added.':
    'Ouvre un brouillon dans votre app de messagerie, avec seulement la version de l’app et le modèle du téléphone ajoutés.',
  'Opens it in its app': 'L’ouvre dans son app',
  'Opens the choices': 'Ouvre les choix',
  'Optional files that let Sidekick look things up without the internet, and quickly with it. Nothing is downloaded until you tap Download. They are used only on this phone.':
    'Fichiers facultatifs qui permettent à Sidekick de chercher sans internet, et plus vite avec. Rien n’est téléchargé tant que vous ne touchez pas Télécharger. Ils ne servent que sur ce téléphone.',
  'Otherwise Android may deliver reminders late.':
    'Sinon, Android peut afficher les rappels en retard.',
  'Paste the token': 'Collez le jeton',
  'Paste what I copied': 'Coller ce que j’ai copié',
  Pause: 'Pause',
  'Pause 1 hour': 'Pause d’1 heure',
  'Pause 15 minutes': 'Pause de 15 minutes',
  'Pause listening here': 'Suspendre l’écoute ici',
  'Paused. Nothing is read until you resume.': 'En pause. Rien n’est lu avant que vous repreniez.',
  'Phone assistant settings': 'Réglages de l’assistant du téléphone',
  'Phone calls': 'Appels téléphoniques',
  'Photo no longer kept': 'Photo plus conservée',
  'Photo. Drag over what to remove.': 'Photo. Faites glisser sur ce qu’il faut retirer.',
  'Pick a picture or a screenshot.': 'Choisissez une image ou une capture d’écran.',
  Play: 'Lire',
  'Play the recording': 'Lire l’enregistrement',
  'Press and hold any setting to ask about it.':
    'Appuyez longuement sur un réglage pour poser une question à son sujet.',
  'Pull down Quick Settings, tap the pencil and drag “Ask Sidekick” in.':
    'Abaissez les réglages rapides, touchez le crayon et faites glisser « Demander à Sidekick ».',
  'Read the screen text': 'Lire le texte de l’écran',
  'Read them again now': 'Les relire maintenant',
  'Reading calendar': 'Lecture du calendrier',
  'Reading contacts': 'Lecture des contacts',
  'Reading the clipboard is off. Turn it on in Settings, Connections.':
    'La lecture du presse-papiers est désactivée. Activez-la dans Réglages, Connexions.',
  'Recommended for this phone: {model}': 'Recommandé pour ce téléphone : {model}',
  Reject: 'Refuser',
  'Remember what I see on screen': 'Mémoriser ce que je vois à l’écran',
  "Remembering what you saw and heard, reminders, drafting messages and emails, and telling you about what's in front of you.":
    'Se souvenir de ce que vous avez vu et entendu, rappels, rédaction de messages et d’e-mails, et vous décrire ce qui se trouve devant vous.',
  "Remembering what you told it and showed it, reminders, calendar events, and telling you about what's in your photos.":
    'Se souvenir de ce que vous lui avez dit et montré, rappels, événements de calendrier, et vous décrire ce qui se trouve sur vos photos.',
  Remove: 'Retirer',
  'Remove file {name}': 'Retirer le fichier {name}',
  'Remove folder {name}': 'Retirer le dossier {name}',
  'Remove from this phone': 'Retirer de ce téléphone',
  'Remove photo folder {name}': 'Retirer le dossier de photos {name}',
  Rename: 'Renommer',
  'Rename {name}': 'Renommer {name}',
  Resume: 'Reprendre',
  Routine: 'Routine',
  'Runs on your phone, with no account and no tracking.':
    'Fonctionne sur votre téléphone, sans compte et sans suivi.',
  'Save and check': 'Enregistrer et vérifier',
  'Save notes': 'Enregistrer les notes',
  'Save wake word': 'Enregistrer le mot d’activation',
  'Saved (type to replace)': 'Enregistré (saisissez pour remplacer)',
  'Saved.': 'Enregistré.',
  'Say it': 'Le dire',
  'Say “remember that…” to save a fact.': 'Dites « souviens-toi que… » pour enregistrer un fait.',
  'Say “this is home” where you are to name a place.':
    'Dites « c’est la maison » là où vous êtes pour nommer un lieu.',
  'Says it again': 'Le répète',
  'Screen memory': 'Mémoire de l’écran',
  'SearXNG server address': 'Adresse du serveur SearXNG',
  'Search notes': 'Rechercher dans les notes',
  'Send feedback': 'Envoyer des commentaires',
  Show: 'Afficher',
  'Show more': 'Afficher plus',
  'Showing what the microphone hears. Switch to what the phone plays':
    'Affiche ce que le micro entend. Passer à ce que joue le téléphone',
  'Showing what the phone plays. Switch to the microphone':
    'Affiche ce que joue le téléphone. Passer au micro',
  'Sidekick doesn’t know your voice yet; it learns it from your next spoken questions.':
    'Sidekick ne connaît pas encore votre voix ; il l’apprend à partir de vos prochaines questions orales.',
  'Sidekick hit a problem on this screen. Nothing you saved is lost.':
    'Sidekick a rencontré un problème sur cet écran. Rien de ce que vous avez enregistré n’est perdu.',
  'Sidekick is locked': 'Sidekick est verrouillé',
  'Sidekick is ready: choose above, then it opens.':
    'Sidekick est prêt : choisissez ci-dessus, puis il s’ouvre.',
  'Sidekick is your phone’s assistant.': 'Sidekick est l’assistant de votre téléphone.',
  'Sidekick needs {size} more free space on this phone.':
    'Sidekick a besoin de {size} d’espace libre en plus sur ce téléphone.',
  'Sidekick uses {used} · {free} free on the phone':
    'Sidekick utilise {used} · {free} libres sur le téléphone',
  'Smaller text': 'Texte plus petit',
  Someone: 'Quelqu’un',
  'Something to keep': 'Quelque chose à conserver',
  'Something went wrong': 'Une erreur s’est produite',
  'Source: microphone': 'Source : micro',
  'Source: phone audio': 'Source : audio du téléphone',
  'Speak English': 'Parler en anglais',
  'Speak {name}': 'Parler en {name}',
  Start: 'Démarrer',
  'Start again from the suggested list': 'Repartir de la liste suggérée',
  'Start subtitles': 'Démarrer les sous-titres',
  'Start with when: "Every day at 6pm …", "Whenever Sam messages me, …" or "When a notification about my parcel arrives, …".':
    'Commencez par le quand : « Tous les jours à 18 h … », « Dès que Sam m’écrit, … » ou « Quand une notification sur mon colis arrive, … ».',
  'Starting…': 'Démarrage…',
  'Stop excluding {app}': 'Ne plus exclure {app}',
  'Stop subtitles': 'Arrêter les sous-titres',
  'Stop the recording': 'Arrêter l’enregistrement',
  'Storage used by kind': 'Stockage utilisé par type',
  'Subtitles are off.': 'Les sous-titres sont désactivés.',
  'Subtitles could not start. Tap Start to try again.':
    'Impossible de démarrer les sous-titres. Touchez Démarrer pour réessayer.',
  'Suggested (approve, edit or dismiss)': 'Suggestions (approuver, modifier ou ignorer)',
  'Suggested from what you said (only used once you approve)':
    'Suggéré d’après ce que vous avez dit (utilisé seulement une fois approuvé)',
  'Suggested {kind}': 'Suggestion : {kind}',
  'Switch lights, heating and other devices by asking, through Apple Home on this iPhone, or through your own Home Assistant box on your Wi-Fi (the box is used when you enter one).':
    'Commandez lumières, chauffage et autres appareils en le demandant, via Apple Maison sur cet iPhone ou via votre propre boîtier Home Assistant sur votre Wi-Fi (le boîtier est utilisé quand vous en indiquez un).',
  'Switch lights, heating and other devices by asking, through your own Home Assistant box on your Wi-Fi.':
    'Commandez lumières, chauffage et autres appareils en le demandant, via votre propre boîtier Home Assistant sur votre Wi-Fi.',
  'Switch on “Sidekick voice typing” in the list that opens.':
    'Activez « Saisie vocale Sidekick » dans la liste qui s’ouvre.',
  'Take back in phone settings': 'Reprendre dans les réglages du téléphone',
  'Tap one to add it.': 'Touchez-en une pour l’ajouter.',
  'That is not an address. Use the one you open Home Assistant with in your browser.':
    'Ce n’est pas une adresse. Utilisez celle avec laquelle vous ouvrez Home Assistant dans votre navigateur.',
  'The address and token were removed from this phone.':
    'L’adresse et le jeton ont été retirés de ce téléphone.',
  'The lines were deleted.': 'Les lignes ont été supprimées.',
  'The passphrase could not be kept on this phone.':
    'La phrase secrète n’a pas pu être conservée sur ce téléphone.',
  'The picture model is on this phone ({size} GB).':
    'Le modèle d’images est sur ce téléphone ({size} Go).',
  'The wake word can\'t be empty. Keeping "{word}".':
    'Le mot d’activation ne peut pas être vide. « {word} » est conservé.',
  'The {name} voice isn’t downloaded, so it can’t be spoken offline. Translations are still shown.':
    'La voix {name} n’est pas téléchargée ; elle ne peut donc pas être prononcée hors ligne. Les traductions restent affichées.',
  'There is nothing copied.': 'Rien n’a été copié.',
  'They do not fit.': 'Ils ne tiennent pas.',
  'Things they say about themselves (“I live in Leeds”) are suggested here.':
    'Ce que la personne dit d’elle-même (« J’habite à Leeds ») est suggéré ici.',
  'Things you share, copy, pick as a screenshot or say are kept on this phone. Ask about them in the chat. Dates in them can become reminders you approve here.':
    'Ce que vous partagez, copiez, choisissez comme capture d’écran ou dites est conservé sur ce téléphone. Posez des questions à ce sujet dans le chat. Les dates qu’ils contiennent peuvent devenir des rappels que vous approuvez ici.',
  'This can’t be undone.': 'Cette action est irréversible.',
  'This iPhone can’t hear {name} offline. You can still speak; your words are shown and spoken in {name}.':
    'Cet iPhone ne peut pas comprendre {name} hors ligne. Vous pouvez quand même parler ; vos mots sont affichés et prononcés en {name}.',
  'This note was deleted.': 'Cette note a été supprimée.',
  'This person was deleted.': 'Cette personne a été supprimée.',
  'This phone': 'Ce téléphone',
  'This phone has no {name} voice, so translations are shown but not spoken.':
    'Ce téléphone n’a pas de voix {name} ; les traductions sont affichées mais pas prononcées.',
  'Tick what you want. The phone asks about each one only when you tap Allow. Anything else asks the first time you need it. Every time Sidekick uses another app, a card asks first; you can change that in Settings.':
    'Cochez ce que vous voulez. Le téléphone ne pose la question pour chacun que lorsque vous touchez Autoriser. Tout le reste demande la première fois que c’est nécessaire. À chaque fois que Sidekick utilise une autre app, une carte demande d’abord ; vous pouvez le changer dans Réglages.',
  Title: 'Titre',
  'To hear {name}, Sidekick needs a {mb} MB download once (then it works offline). You can still speak; they can reply after it is in.':
    'Pour comprendre {name}, Sidekick a besoin d’un téléchargement unique de {mb} Mo (ensuite, cela fonctionne hors ligne). Vous pouvez quand même parler ; la réponse sera possible une fois terminé.',
  'To-dos and reminders': 'Tâches et rappels',
  'Together your choices use about {total} in the long run (anything kept for ever counted for a year); {room} is free for them.':
    'Vos choix utiliseront ensemble environ {total} à long terme (ce qui est conservé à vie compte pour un an) ; {room} sont libres pour eux.',
  'Translating text needs nothing: Sidekick does it itself. Interpreting a conversation needs a speech model for the other person’s language. Languages that share a model are one download, and the phone’s own voice for a language is installed separately.':
    'Traduire du texte ne demande rien : Sidekick le fait lui-même. Interpréter une conversation demande un modèle vocal pour la langue de l’interlocuteur. Les langues qui partagent un modèle sont un seul téléchargement, et la voix du téléphone pour une langue s’installe séparément.',
  'Translating…': 'Traduction…',
  'Turn an app off and Sidekick never reads, keeps or summarises its notifications, and cannot reply to or clear them. Notifications an app marks as private on the lock screen, and authenticator and password apps, are left alone. Apps appear here after they first post a notification.':
    'Désactivez une app et Sidekick ne lira, ne conservera ni ne résumera jamais ses notifications, et ne pourra ni y répondre ni les effacer. Les notifications qu’une app marque comme privées sur l’écran de verrouillage, ainsi que les apps d’authentification et de mots de passe, sont ignorées. Les apps apparaissent ici après leur première notification.',
  'Turn on': 'Activer',
  'Turn on voice typing keyboard': 'Activer le clavier de saisie vocale',
  'Type {word} to confirm': 'Saisissez {word} pour confirmer',
  Undo: 'Annuler',
  Unlock: 'Déverrouiller',
  'Up to {n} feeds.': 'Jusqu’à {n} flux.',
  'Use all Recommended values': 'Utiliser toutes les valeurs recommandées',
  'Use contact {name}': 'Utiliser le contact {name}',
  'Use {name}': 'Utiliser {name}',
  'Version {v}': 'Version {v}',
  'Video position': 'Position de la vidéo',
  'Wait for Wi-Fi': 'Attendre le Wi-Fi',
  'Waiting for Wi-Fi…': 'En attente du Wi-Fi…',
  'Waiting for an internet connection…': 'En attente d’une connexion internet…',
  'Waiting for sound…': 'En attente de son…',
  'Waiting for you to turn it on in Android’s Accessibility settings.':
    'En attente que vous l’activiez dans les réglages d’accessibilité d’Android.',
  'Wake word set to "{word}".': 'Mot d’activation défini sur « {word} ».',
  What: 'Quoi',
  'What Sidekick does': 'Ce que fait Sidekick',
  'What is sent: your command, or a request for your device list, with the access token, to the address below and nowhere else. Nothing goes to any cloud. Unlocking a door, disarming an alarm or opening a garage always asks you to confirm first.':
    'Ce qui est envoyé : votre commande, ou une demande de la liste de vos appareils, avec le jeton d’accès, à l’adresse ci-dessous et nulle part ailleurs. Rien ne va vers un cloud. Déverrouiller une porte, désarmer une alarme ou ouvrir un garage demande toujours votre confirmation d’abord.',
  "What it's good at": 'Ce en quoi il est bon',
  'What should Sidekick be able to use?': 'Que doit pouvoir utiliser Sidekick ?',
  'What the camera saw': 'Ce que la caméra a vu',
  'When, e.g. “next Tuesday at 3” (optional)':
    'Quand, p. ex. « mardi prochain à 15 h » (facultatif)',
  'While it is on, Android shows a notice that the service can see what is on your screen, and Sidekick shows a notification with a Pause button. Some apps hide their text from every app that is not a screen reader; Sidekick cannot read those.':
    'Tant qu’il est activé, Android affiche un avis indiquant que le service peut voir ce qui est à l’écran, et Sidekick affiche une notification avec un bouton Pause. Certaines apps cachent leur texte à toute app qui n’est pas un lecteur d’écran ; Sidekick ne peut pas les lire.',
  'Wikipedia text is CC BY-SA 4.0; news headlines from GDELT (gdeltproject.org) link to the publisher.':
    'Le texte de Wikipédia est sous CC BY-SA 4.0 ; les titres d’actualité de GDELT (gdeltproject.org) renvoient à l’éditeur.',
  'Working out time left…': 'Calcul du temps restant…',
  'Works offline': 'Fonctionne hors ligne',
  'Write a note': 'Écrire une note',
  'Write something to keep': 'Écrivez quelque chose à conserver',
  Yes: 'Oui',
  You: 'Vous',
  'You are off the record, so nothing can be kept right now.':
    'Vous êtes en mode confidentiel : rien ne peut être conservé pour le moment.',
  'Your data stays on your phone': 'Vos données restent sur votre téléphone',
  'Your iPhone has its own on-device speech and voices. Translating text needs nothing to download. Add a language’s dictation under Settings → General → Keyboard → Dictation and its voice under Accessibility → Spoken Content.':
    'Votre iPhone dispose de sa propre reconnaissance vocale et de voix sur l’appareil. Traduire du texte ne demande aucun téléchargement. Ajoutez la dictée d’une langue dans Réglages → Général → Clavier → Dictée et sa voix dans Accessibilité → Contenu énoncé.',
  'Your phone blocks this (Advanced Protection or a restriction), so it cannot be turned on.':
    'Votre téléphone bloque cela (protection avancée ou restriction), donc il ne peut pas être activé.',
  'Your places': 'Vos lieux',
  'Your routines ({n} of {max})': 'Vos routines ({n} sur {max})',
  'agreed to notes': 'a accepté les notes',
  'build {n}': 'build {n}',
  'call someone after you confirm on a card':
    'appeler quelqu’un après votre confirmation sur une carte',
  'failed.': 'a échoué.',
  'failed:': 'a échoué :',
  fast: 'rapide',
  'find a number or email when you say a name':
    'trouver un numéro ou un e-mail quand vous dites un nom',
  'find and show photos when you ask': 'trouver et montrer des photos quand vous le demandez',
  'last ran {when}': 'dernière exécution {when}',
  medium: 'moyen',
  'not available': 'non disponible',
  paused: 'en pause',
  photo: 'photo',
  'play songs and videos in your music apps':
    'lire des morceaux et des vidéos dans vos apps de musique',
  'read what you missed and answer messages after you confirm; show reminders':
    'lire ce que vous avez manqué et répondre aux messages après votre confirmation ; afficher les rappels',
  'say where you are and what is near': 'dire où vous êtes et ce qui se trouve à proximité',
  selected: 'sélectionné',
  slower: 'plus lent',
  'tell you what is coming up and add events after you confirm':
    'vous dire ce qui arrive et ajouter des événements après votre confirmation',
  to: 'à',
  'write an email in your email app, ready for you to send':
    'rédiger un e-mail dans votre app de messagerie, prêt à envoyer',
  '{name} is forgotten. This can’t be undone.': '{name} est oublié. Cette action est irréversible.',
  '{notes} notes, {files} passages read, {events} events, {notifications} notifications kept.':
    '{notes} notes, {files} passages lus, {events} événements, {notifications} notifications conservées.',
  '{n} days': '{n} jours',
  '{n} downloads take about {size} on this phone. {free} is free.':
    '{n} téléchargements occupent environ {size} sur ce téléphone. {free} sont libres.',
  '{n} kept screens will be deleted from this phone. This can’t be undone.':
    '{n} écrans conservés seront supprimés de ce téléphone. Cette action est irréversible.',
  '1 kept screen will be deleted from this phone. This can’t be undone.':
    '1 écran conservé sera supprimé de ce téléphone. Cette action est irréversible.',
  '{n} lines': '{n} lignes',
  '1 line': '1 ligne',
  '{n} memories': '{n} souvenirs',
  '{n} passages read.': '{n} passages lus.',
  '1 passage read.': '1 passage lu.',
  '{n} positions kept.': '{n} positions conservées.',
  '1 position kept.': '1 position conservée.',
  '{n} screens kept.': '{n} écrans conservés.',
  '{phone} · {speed} for AI': '{phone} · {speed} pour l’IA',
  '"{word}" can\'t be used as a wake word (unsupported letters). Keeping "{kept}".':
    '« {word} » ne peut pas servir de mot d’activation (lettres non prises en charge). « {kept} » est conservé.',
  'App password': 'Mot de passe d’application',
  'Ask Sidekick to read your newest mail, find a message, or write a draft, using your own mailbox.':
    'Demandez à Sidekick de lire votre courrier le plus récent, de trouver un message ou de rédiger un brouillon, avec votre propre boîte.',
  'Connected. Mail is on: ask about your mail in the chat.':
    'Connecté. Le courrier est activé : posez vos questions sur votre courrier dans le chat.',
  'Incoming mail server (IMAP)': 'Serveur de courrier entrant (IMAP)',
  'Mail works on Android only for now: this phone cannot connect a mailbox.':
    'Le courrier ne fonctionne que sur Android pour l’instant : ce téléphone ne peut pas connecter de boîte.',
  'Outgoing mail server (SMTP), if different':
    'Serveur de courrier sortant (SMTP), s’il est différent',
  'Paste the app password': 'Collez le mot de passe d’application',
  'Sidekick connects to the servers you type below and to nothing else, always encrypted, and only while you ask. Your mail is read on this phone and is not kept; the password stays in the secure keystore, not in exports or backups. Nothing is sent or saved to your mailbox until you tap Send or Save to Drafts on the card showing the mail.':
    'Sidekick se connecte uniquement aux serveurs que vous saisissez ci-dessous, toujours chiffré et seulement quand vous demandez. Votre courrier est lu sur ce téléphone et n’est pas conservé ; le mot de passe reste dans le coffre sécurisé, pas dans les exports ni les sauvegardes. Rien n’est envoyé ni enregistré dans votre boîte tant que vous n’appuyez pas sur Envoyer ou Enregistrer en brouillon sur la carte du courrier.',
  'The mail settings and password were removed from this phone.':
    'Les réglages du courrier et le mot de passe ont été supprimés de ce téléphone.',
  'Use an app password made in your mail account’s security page, not your main password. Port 993 (SSL/TLS) is used for incoming mail unless you add another, such as imap.example.org:993; outgoing uses 465, or add :587 for STARTTLS.':
    'Utilisez un mot de passe d’application créé dans la page de sécurité de votre compte de messagerie, pas votre mot de passe principal. Le port 993 (SSL/TLS) est utilisé pour le courrier entrant sauf si vous en ajoutez un autre, comme imap.example.org:993 ; le sortant utilise 465, ou ajoutez :587 pour STARTTLS.',
  'User name': 'Nom d’utilisateur',
  'your email address': 'votre adresse e-mail',
  '(auto)': '(auto)',
  '1 file': '1 fichier',
  '1 hour': '1 heure',
  '1 message is waiting its turn.': '1 message attend son tour.',
  '1 message, up to the latest.': '1 message, jusqu’au dernier.',
  '1 minute': '1 minute',
  '1 minute ago': 'il y a 1 minute',
  '1 photo': '1 photo',
  'A document, spreadsheet, picture, recording, video or any file to ask about':
    'Un document, un tableur, une image, un enregistrement, une vidéo ou n’importe quel fichier sur lequel poser une question',
  'A message can carry up to {n} photos and files.':
    'Un message peut contenir jusqu’à {n} photos et fichiers.',
  'About “{subject}”': 'À propos de « {subject} »',
  'Adding in {n} s': 'Ajout dans {n} s',
  'Saving in {n} s': 'Enregistrement dans {n} s',
  'Allow the camera to capture.': 'Autorise l’appareil photo à capturer.',
  'Answer ready': 'Réponse prête',
  'Answer: {text}': 'Réponse : {text}',
  'Answered in {n} s': 'Réponse en {n} s',
  'As a PDF': 'En PDF',
  'As text': 'En texte',
  'Ask anything, or tap the camera.': 'Pose une question ou touche l’appareil photo.',
  'Asked Sidekick': 'A interrogé Sidekick',
  'Asking about the part you picked': 'Question sur la partie choisie',
  'Asking about the shared picture': 'Question sur l’image partagée',
  'Asking about your screen': 'Question sur ton écran',
  'Asking about your screen (text only)': 'Question sur ton écran (texte seulement)',
  'At {time}': 'À {time}',
  'Attached: {name}': 'Joint : {name}',
  'Back camera': 'Caméra arrière',
  Call: 'Appeler',
  'Calling in {n} s': 'Appel dans {n} s',
  'Camera memory is off': 'La mémoire de la caméra est désactivée',
  'Camera permission is needed.': 'L’autorisation d’utiliser l’appareil photo est nécessaire.',
  Cancelled: 'Annulé',
  'Captured · keep holding to add a voice note':
    'Capturé · maintiens appuyé pour ajouter une note vocale',
  Copied: 'Copié',
  Copy: 'Copier',
  "Couldn't connect. Check your internet and try again.":
    'Connexion impossible. Vérifie ta connexion internet et réessaie.',
  "Couldn't cut that part out.": 'Impossible de découper cette partie.',
  "Couldn't hear you. {reason}": 'Je n’ai pas pu t’entendre. {reason}',
  "Couldn't keep that.": 'Impossible de le conserver.',
  "Couldn't open the file picker.": 'Impossible d’ouvrir le sélecteur de fichiers.',
  "Couldn't read the screen (the app on screen may block it, or Read the screen text is off in Settings).":
    'Impossible de lire l’écran (l’appli affichée peut le bloquer, ou « Lire le texte de l’écran » est désactivé dans les réglages).',
  "Couldn't save the sheet.": 'Impossible d’enregistrer la feuille.',
  "Couldn't save. {reason}": 'Enregistrement impossible. {reason}',
  "Couldn't start listening. {reason}": 'Impossible de commencer à écouter. {reason}',
  "Couldn't start the live camera.": 'Impossible de démarrer la caméra en direct.',
  "Couldn't take the photo. {reason}": 'Impossible de prendre la photo. {reason}',
  "Couldn't take the video. {reason}": 'Impossible de filmer la vidéo. {reason}',
  'Delete this exchange?': 'Supprimer cet échange ?',
  'Delete this moment?': 'Supprimer ce moment ?',
  'Deleted that moment.': 'Moment supprimé.',
  'Deleted. The chat’s summary is being written again without it.':
    'Supprimé. Le résumé de la conversation est réécrit sans cela.',
  'Deleted. The chat’s summary was cleared, as it could have held it.':
    'Supprimé. Le résumé de la conversation a été effacé, car il pouvait le contenir.',
  "Didn't work": 'Ça n’a pas marché',
  Document: 'Document',
  'E-book': 'Livre numérique',
  'Earlier conversation': 'Conversation précédente',
  Editing: 'Modification',
  'Editing a queued message: it waits until you send.':
    'Modification d’un message en attente : il attend que tu l’envoies.',
  'Editing your last question: sending replaces it and its answer.':
    'Modification de ta dernière question : l’envoi la remplace, ainsi que sa réponse.',
  'Email it': 'L’envoyer par e-mail',
  File: 'Fichier',
  'File {i} of {n}: {status}': 'Fichier {i} sur {n} : {status}',
  'From earlier in this chat, {day}: {quote}. Go to it':
    'Plus tôt dans cette conversation, {day} : {quote}. Y aller',
  'From your memory · {label}': 'De ta mémoire · {label}',
  'Front camera': 'Caméra avant',
  'Getting ready, sends by itself': 'En préparation, part tout seul',
  'Getting ready…': 'En préparation…',
  'Getting ready, about {n} s…': 'En préparation, environ {n} s…',
  'Thinking…': 'Réflexion…',
  'Loading the model…': 'Chargement du modèle…',
  'Loading model…': 'Chargement du modèle…',
  'Testing {chip} (first run only)…': 'Test de {chip} (au premier lancement seulement)…',
  'How can I help?': 'Comment puis-je t’aider ?',
  'I couldn’t make the file.': 'Je n’ai pas pu créer le fichier.',
  'I couldn’t read that to answer. Try sending it again.':
    'Je n’ai pas pu le lire pour répondre. Essaie de le renvoyer.',
  "I didn't catch that.": 'Je n’ai pas compris.',
  "I stopped to listen, but didn't catch what you said. Please say it again.":
    'Je me suis arrêté pour écouter, mais je n’ai pas compris ce que tu as dit. Répète, s’il te plaît.',
  'Instructions only: nothing around you is transcribed; say “Sidekick …” or hold the mic.':
    'Instructions seulement : rien autour de toi n’est transcrit ; dis « Sidekick … » ou maintiens le micro.',
  'Interrupted — check before trying again.': 'Interrompu — vérifie avant de réessayer.',
  'It waits until this answer is finished': 'Il attend la fin de cette réponse',
  'Keep it': 'Le garder',
  'Let go to send, slide away to keep': 'Relâche pour envoyer, glisse pour garder',
  'Let go when done': 'Relâche quand tu as fini',
  'Listen is on with Instructions only: I wait for {wake} and nothing else around you is written down or kept. {ask}':
    'Écoute activée, instructions seulement : j’attends {wake} et rien d’autre autour de toi n’est noté ni conservé. {ask}',
  'Listen is on: I write down what is said around you and keep it, with short notes of each conversation, in Memory (the menu at the top left). {ask} Anything else you say is kept, not answered.':
    'Écoute activée : je note ce qui se dit autour de toi et je le conserve, avec de courtes notes pour chaque conversation, dans Mémoire (le menu en haut à gauche). {ask} Tout le reste de ce que tu dis est conservé, sans réponse.',
  'Listen is on: what is said around you is shown here as it is heard, but not kept. {ask} Anything else you say is not answered.':
    'Écoute activée : ce qui se dit autour de toi s’affiche ici au fur et à mesure, mais n’est pas conservé. {ask} Tout le reste de ce que tu dis reste sans réponse.',
  'Listening paused. Tap to resume.': 'Écoute en pause. Touche pour reprendre.',
  'Listening {time}': 'Écoute {time}',
  'Listening, tap when done': 'J’écoute, touche quand tu as fini',
  'Listening. {hint}': 'J’écoute. {hint}',
  'Long-press to select text': 'Appui long pour sélectionner le texte',
  'Look it up online': 'Le chercher en ligne',
  'Microphone permission is needed.': 'L’autorisation d’utiliser le micro est nécessaire.',
  'New conversation, {gap}': 'Nouvelle conversation, {gap}',
  Next: 'Suivant',
  'No screenshot to save (the app on screen may block them).':
    'Aucune capture d’écran à enregistrer (l’appli affichée peut les bloquer).',
  'Not keeping video: storage is low. {cam}':
    'Vidéo non conservée : le stockage est presque plein. {cam}',
  'Nothing heard yet.': 'Rien entendu pour l’instant.',
  'Nothing you say here is saved.': 'Rien de ce que tu dis ici n’est enregistré.',
  Notification: 'Notification',
  'Off the record: nothing is saved. Leave it to save photos.':
    'Confidentiel : rien n’est conservé. Quitte ce mode pour enregistrer des photos.',
  Offline: 'Hors ligne',
  'Offline · no internet': 'Hors ligne · pas d’internet',
  'Offline: answers come only from this phone. Tap to allow online lookup.':
    'Hors ligne : les réponses viennent uniquement de ce téléphone. Touche pour autoriser la recherche en ligne.',
  'Offline: no internet. Answers come only from this phone.':
    'Hors ligne : pas d’internet. Les réponses viennent uniquement de ce téléphone.',
  'One-time setup': 'Configuration unique',
  Online: 'En ligne',
  'Online: questions may be looked up on Wikipedia and DuckDuckGo. Tap to go offline.':
    'En ligne : les questions peuvent être cherchées sur Wikipédia et DuckDuckGo. Touche pour passer hors ligne.',
  'Only hear what I say to Sidekick': 'N’entendre que ce que je dis à Sidekick',
  'Open saved facts': 'Ouvrir les faits enregistrés',
  'Open {title}': 'Ouvrir {title}',
  'Opening the browser…': 'Ouverture du navigateur…',
  'Opening the file…': 'Ouverture du fichier…',
  'Opens in your browser': 'S’ouvre dans ton navigateur',
  'Opens your email app with a draft saying the reason and what was asked for. You can change it before sending; the picture isn’t attached. Reports help make the picture tool safer.':
    'Ouvre ton appli e-mail avec un brouillon indiquant la raison et ce qui était demandé. Tu peux le modifier avant l’envoi ; l’image n’est pas jointe. Les signalements aident à rendre l’outil d’images plus sûr.',
  PDF: 'PDF',
  'PDF · {name}': 'PDF · {name}',
  'Pause when done': 'Fais une pause quand tu as fini',
  'Paused while the phone is locked': 'En pause pendant que le téléphone est verrouillé',
  'Paused. {cam} is not filming': 'En pause. {cam} ne filme pas',
  'Person {n}': 'Personne {n}',
  'Photo {name}': 'Photo {name}',
  Picture: 'Image',
  'Picture Sidekick drew': 'Image dessinée par Sidekick',
  'Picture from {time}': 'Image de {time}',
  'Play video {name}': 'Lire la vidéo {name}',
  'Play video {name}, {length}': 'Lire la vidéo {name}, {length}',
  Queued: 'En attente',
  'Reading the recording': 'Lecture de l’enregistrement',
  'Reading the screen…': 'Lecture de l’écran…',
  'Reading the video': 'Lecture de la vidéo',
  'Reading {name}…': 'Lecture de {name}…',
  'Reading {name}… {pct}%': 'Lecture de {name}… {pct} %',
  'Reading… {pct}%': 'Lecture… {pct} %',
  Recording: 'Enregistrement',
  'Recording · {name}': 'Enregistrement · {name}',
  'Remove {label}': 'Retirer {label}',
  'Report this picture': 'Signaler cette image',
  'Routine: {name}': 'Routine : {name}',
  'Saved photo': 'Photo enregistrée',
  'Saved photo with note: “{note}”': 'Photo enregistrée avec la note : « {note} »',
  'Saved screenshot': 'Capture d’écran enregistrée',
  'Scheduling in {n} s': 'Programmation dans {n} s',
  Screen: 'Écran',
  'Search with Google Lens': 'Rechercher avec Google Lens',
  'Selected text · {text}': 'Texte sélectionné · {text}',
  'Send now': 'Envoyer maintenant',
  'Send the report?': 'Envoyer le signalement ?',
  'Sending in {n} s': 'Envoi dans {n} s',
  'Share as PDF': 'Partager en PDF',
  'Share as a Word file': 'Partager en fichier Word',
  'Share chat from here': 'Partager la conversation à partir d’ici',
  'Share the PDF anyway': 'Partager quand même le PDF',
  'Share {name}': 'Partager {name}',
  'Shared to Sidekick. Keep it to ask about later?':
    'Partagé avec Sidekick. Le garder pour poser des questions plus tard ?',
  'Show what is heard, here': 'Afficher ici ce qui est entendu',
  'Show {n} more': 'Afficher {n} de plus',
  'Shows what was said before': 'Montre ce qui a été dit avant',
  "Sidekick couldn't read or save that just now. Try again.":
    'Sidekick n’a pas pu lire ou enregistrer cela à l’instant. Réessaie.',
  'Sidekick downloads its AI once ({size}, best on Wi-Fi), then runs on this phone.':
    'Sidekick télécharge son IA une seule fois ({size}, de préférence en Wi-Fi), puis fonctionne sur ce téléphone.',
  'Sidekick needs your permission for that. You can allow it in Settings.':
    'Sidekick a besoin de ton autorisation pour cela. Tu peux l’accorder dans les réglages.',
  Slides: 'Diapositives',
  'Slowed down to save battery': 'Ralenti pour économiser la batterie',
  'Slowed down: the phone is short of memory': 'Ralenti : le téléphone manque de mémoire',
  'Slowed down: the phone is warm': 'Ralenti : le téléphone est chaud',
  'Some letters here can’t be shown in a PDF made on the phone (they would show as “?”). A Word file keeps every script.':
    'Certaines lettres ne peuvent pas apparaître dans un PDF créé sur le téléphone (elles s’afficheraient comme « ? »). Un fichier Word conserve tous les alphabets.',
  'Something went wrong answering that. Try again.':
    'Un problème est survenu pendant la réponse. Réessaie.',
  'Something went wrong. Try again.': 'Un problème est survenu. Réessaie.',
  'A file Sidekick needs arrived damaged or changed, so it was deleted. Try again, on Wi-Fi if you can.':
    'Un fichier dont Sidekick a besoin est arrivé endommagé ou modifié et a été supprimé. Réessaie, en Wi-Fi si possible.',
  'Sorry, looking at the picture took too long on this phone, so I stopped. Please try again, or ask about the text in it.':
    'Désolé, regarder l’image a pris trop de temps sur ce téléphone, alors je me suis arrêté. Réessaie, ou pose une question sur le texte qu’elle contient.',
  'Sorry, that took too long on this phone, so I stopped. Please try again.':
    'Désolé, cela a pris trop de temps sur ce téléphone, alors je me suis arrêté. Réessaie.',
  'Sources · {n}': 'Sources · {n}',
  Spreadsheet: 'Tableur',
  'Stopped.': 'Arrêté.',
  'Stops listening and asks what you said':
    'Arrête l’écoute et pose ce que tu as dit comme question',
  'Stops listening and sends what you said': 'Arrête l’écoute et envoie ce que tu as dit',
  'Stops listening and sends what you said. It waits until this answer is finished.':
    'Arrête l’écoute et envoie ce que tu as dit. Il attend la fin de cette réponse.',
  'Stops listening. Your words stay in the box to edit or send.':
    'Arrête l’écoute. Tes mots restent dans le champ, pour les modifier ou les envoyer.',
  'Stops the answer being written': 'Arrête la rédaction de la réponse',
  'Subject: {subject}': 'Objet : {subject}',
  Talk: 'Parler',
  'Tap Send when done': 'Touche Envoyer quand tu as fini',
  'Tap the mic when done': 'Touche le micro quand tu as fini',
  'Tap to stop reading aloud. Long-press to select text':
    'Touche pour arrêter la lecture à voix haute. Appui long pour sélectionner le texte',
  'Tap to talk, then tap Send. Or hold to talk and let go to send.':
    'Touche pour parler, puis touche Envoyer. Ou maintiens pour parler et relâche pour envoyer.',
  'Tell the developer this picture is harmful or wrong':
    'Signaler au développeur que cette image est nuisible ou erronée',
  Text: 'Texte',
  'That app is no longer waiting for the text. Copy it instead.':
    'Cette appli n’attend plus le texte. Copie-le plutôt.',
  "The AI didn't load. {reason}": 'L’IA ne s’est pas chargée. {reason}',
  'The answer is in Sidekick on your phone.': 'La réponse est dans Sidekick sur ton téléphone.',
  'The photo that would be sent to Google Lens': 'La photo qui serait envoyée à Google Lens',
  'The picture, the video of it and what was written down about it are removed from this phone.':
    'L’image, sa vidéo et ce qui a été noté à son sujet sont supprimés de ce téléphone.',
  'The question and its answer leave the chat and memory.':
    'La question et sa réponse quittent la conversation et la mémoire.',
  'The question and its answer leave the chat and memory. If the chat’s running summary held it, the summary is written again from what is left.':
    'La question et sa réponse quittent la conversation et la mémoire. Si le résumé de la conversation les contenait, il est réécrit à partir de ce qui reste.',
  'The video file is no longer on this phone, so it can’t be played here.':
    'Le fichier vidéo n’est plus sur ce téléphone, il ne peut donc pas être lu ici.',
  "There isn't enough room on this phone. Free some space, then try again.":
    'Il n’y a pas assez de place sur ce téléphone. Libère de l’espace, puis réessaie.',
  'Thought {n} s': 'Réflexion {n} s',
  'To ask me something, say {wake} first, or use the mic or the keyboard.':
    'Pour me demander quelque chose, dis d’abord {wake}, ou utilise le micro ou le clavier.',
  'To: {recipients}': 'À : {recipients}',
  Today: 'Aujourd’hui',
  'Transcribing…': 'Transcription…',
  'Turning it into text on this phone… {pct}%. You can leave the app; it carries on.':
    'Conversion en texte sur ce téléphone… {pct} %. Tu peux quitter l’appli ; ça continue.',
  'Turning its speech into text on this phone… {pct}%. You can leave the app; it carries on.':
    'Conversion de la parole en texte sur ce téléphone… {pct} %. Tu peux quitter l’appli ; ça continue.',
  'USB camera': 'Caméra USB',
  'Version {i} of {n}': 'Version {i} sur {n}',
  'Video still': 'Image fixe de la vidéo',
  'Video · {name}': 'Vidéo · {name}',
  'Voice chat ended: I heard nothing.': 'Chat vocal terminé : je n’ai rien entendu.',
  'Voice {id}': 'Voix {id}',
  'Waiting for internet: sends by itself': 'En attente d’internet : part tout seul',
  'Watching. {cam}': 'Surveillance. {cam}',
  'Web page': 'Page web',
  'Web page · {name}': 'Page web · {name}',
  'What is wrong with it?': 'Qu’est-ce qui ne va pas ?',
  'Word document': 'Document Word',
  Yesterday: 'Hier',
  'Your note': 'Ta note',
  Zip: 'Zip',
  'a video link': 'un lien vidéo',
  'answered in {n} s': 'a répondu en {n} s',
  'at {time}': 'à {time}',
  'just now': 'à l’instant',
  'low {temp}': 'min. {temp}',
  'not saved': 'non enregistré',
  'not sent': 'non envoyé',
  'yesterday at {time}': 'hier à {time}',
  '{action} in {app}': '{action} dans {app}',
  '{a} and {b}': '{a} et {b}',
  '{day} at {time}': '{day} à {time}',
  '{error} Close it with the ✕ to ask about something else.':
    '{error} Ferme-le avec la ✕ pour poser une autre question.',
  '{hours} {minutes} later': '{hours} {minutes} plus tard',
  '{h} h later': '{h} h plus tard',
  '{h} h {m} min later': '{h} h {m} min plus tard',
  '{i} of {n} · {question}': '{i} sur {n} · {question}',
  '{label} attached': '{label} jointe',
  '{label}, available in a moment': '{label}, disponible dans un instant',
  '{label}. Hide the sources': '{label}. Masquer les sources',
  '{label}. Show the sources': '{label}. Afficher les sources',
  '{lens} camera': 'Caméra {lens}',
  '{n} files': '{n} fichiers',
  '{n} hours': '{n} heures',
  '{n} messages are waiting their turn.': '{n} messages attendent leur tour.',
  '{n} messages, up to the latest.': '{n} messages, jusqu’au dernier.',
  '{n} min ago': 'il y a {n} min',
  '{n} min later': '{n} min plus tard',
  '{n} minutes': '{n} minutes',
  '{n} minutes ago': 'il y a {n} minutes',
  '{reason}. {cam}': '{reason}. {cam}',
  '{span} later': '{span} plus tard',
  '{status} · {n} s': '{status} · {n} s',
  '{type} · {name}': '{type} · {name}',
  '{who}, {when}: {text}': '{who}, {when} : {text}',
  '…and {n} more': '… et {n} de plus',
  'Listening for “{phrase}”': 'J’écoute « {phrase} »',
  '24 more European languages heard and translated into English (0.5 GB on Wi-Fi).':
    '24 autres langues européennes sont entendues et traduites en anglais (0,5 Go en Wi-Fi).',
  '480p video (about 0.27 GB an hour) and fewer frames, for longer on one charge.':
    'Vidéo en 480p (environ 0,27 Go par heure) et moins d’images, pour tenir plus longtemps sur une charge.',
  'A SearXNG address (https) used for online lookups; empty for none.':
    'Une adresse SearXNG (https) pour les recherches en ligne ; vide pour aucune.',
  'A Sidekick keyboard with a microphone: tap it and speak to type in any app (switched on in the phone’s keyboard settings).':
    'Un clavier Sidekick avec micro : touche-le et parle pour écrire dans n’importe quelle appli (à activer dans les réglages du clavier du téléphone).',
  'A card asks first each time Sidekick reads or uses another app or phone function; sending, sharing or deleting always asks, even when this is off.':
    'Une carte demande d’abord chaque fois que Sidekick lit ou utilise une autre appli ou fonction du téléphone ; envoyer, partager ou supprimer demande toujours, même si cette option est désactivée.',
  'A light tick on send, cancel and when listening starts.':
    'Un léger tic à l’envoi, à l’annulation et au début de l’écoute.',
  'A plugged-in USB camera or the phone camera.':
    'Une caméra USB branchée ou l’appareil photo du téléphone.',
  'A read-only copy of your contacts, for numbers and naming voices.':
    'Une copie en lecture seule de tes contacts, pour les numéros et pour nommer les voix.',
  'A searchable memory copy of events; asking about your calendar works without it.':
    'Une copie des événements dans la mémoire, avec recherche ; interroger ton agenda fonctionne sans elle.',
  'A shortcut with that name in the Shortcuts app':
    'Un raccourci portant ce nom dans l’app Raccourcis',
  'Add a folder (the folder picker opens) or remove one by name.':
    'Ajouter un dossier (le sélecteur de dossiers s’ouvre) ou en retirer un par son nom.',
  'Add a photo folder (the folder picker opens) or remove one by name.':
    'Ajouter un dossier de photos (le sélecteur de dossiers s’ouvre) ou en retirer un par son nom.',
  'Add and change events': 'Ajouter et modifier des événements',
  'Add files (the file picker opens) or remove one by name.':
    'Ajouter des fichiers (le sélecteur de fichiers s’ouvre) ou en retirer un par son nom.',
  'Add the Ask Sidekick tile.': 'Ajouter la tuile « Demander à Sidekick ».',
  'Add the Sidekick widget.': 'Ajouter le widget Sidekick.',
  'Add the place you are at now, or remove one by name.':
    'Ajouter l’endroit où tu es en ce moment, ou en retirer un par son nom.',
  'After a 5 s countdown, at once, or ask first.':
    'Après un compte à rebours de 5 s, tout de suite, ou en demandant d’abord.',
  'After you tap the mic, stop listening when you pause for a few seconds.':
    'Après avoir touché le micro, l’écoute s’arrête quand tu fais une pause de quelques secondes.',
  'Alarms and timers': 'Alarmes et minuteurs',
  'All memories, people, facts, photos, video, settings and models.':
    'Tous les souvenirs, personnes, faits, photos, vidéos, réglages et modèles.',
  'An encrypted backup file to keep, and restoring from one.':
    'Un fichier de sauvegarde chiffré à conserver, et la restauration à partir d’un fichier.',
  'An iPhone doesn’t let an app read the sound of another app or of a call, so I can’t subtitle what the phone is playing. Live captions can show what the microphone hears, so play it out loud next to the phone.':
    'Un iPhone ne permet pas à une appli de lire le son d’une autre appli ou d’un appel ; je ne peux donc pas sous-titrer ce que le téléphone lit. Les sous-titres en direct peuvent afficher ce que le micro entend : lis-le à voix haute près du téléphone.',
  'Android asks before Sidekick may read what the phone is playing. You said no, so subtitles are off. Tap Start to be asked again.':
    'Android demande avant que Sidekick puisse lire ce que le téléphone lit. Tu as refusé, donc les sous-titres sont désactivés. Touche Démarrer pour qu’on te le redemande.',
  'Android gives the phone’s playing sound only to apps with the microphone permission. Allow the microphone for Sidekick, then tap Start.':
    'Android ne donne le son lu par le téléphone qu’aux applis ayant l’autorisation du micro. Autorise le micro pour Sidekick, puis touche Démarrer.',
  'Android only': 'Android uniquement',
  'Android’s Alarms & reminders permission, so nothing runs late.':
    'L’autorisation « Alarmes et rappels » d’Android, pour que rien ne soit en retard.',
  'Answer about birthdays': 'Répondre aux questions sur les anniversaires',
  'Answer about your steps, distance, sleep, heart rate and workouts from the phone’s health data.':
    'Répondre sur tes pas, ta distance, ton sommeil, ton rythme cardiaque et tes séances à partir des données de santé du téléphone.',
  'Answer about your steps, distance, sleep, heart rate and workouts from the phone’s health data. Read when you ask; nothing is stored or sent.':
    'Répondre sur tes pas, ta distance, ton sommeil, ton rythme cardiaque et tes séances à partir des données de santé du téléphone. Lues quand tu demandes ; rien n’est stocké ni envoyé.',
  'Answer from your calendar and add or change events after you confirm.':
    'Répondre à partir de ton agenda et ajouter ou modifier des événements après ta confirmation.',
  'Apple Health permission for each kind of data (asked the first time)':
    'Autorisation Santé d’Apple pour chaque type de données (demandée la première fois)',
  'Apple Home didn’t give me your home. Allow Sidekick under Settings → Privacy & Security → HomeKit, and check the home is set up in the Home app.':
    'Apple Maison ne m’a pas donné ta maison. Autorise Sidekick dans Réglages → Confidentialité et sécurité → HomeKit, et vérifie que la maison est configurée dans l’app Maison.',
  'Apple Home refused that.': 'Apple Maison a refusé cela.',
  'Ask me, allow, or Wi-Fi only.': 'Me demander, autoriser ou Wi-Fi seulement.',
  'Audio for listening back (about 7 MB an hour of speech).':
    'Audio pour réécouter (environ 7 Mo par heure de parole).',
  'Back up to Google Drive': 'Sauvegarder sur Google Drive',
  'Battery, storage and phone status': 'Batterie, stockage et état du téléphone',
  'Battery, storage, memory, what is switched on (Bluetooth, Wi-Fi, sound, display), steps and screen time when you ask; read or copy the clipboard; ring the phone when you can’t find it.':
    'Batterie, stockage, mémoire, ce qui est activé (Bluetooth, Wi-Fi, son, écran), pas et temps d’écran quand tu demandes ; lire ou copier le presse-papiers ; faire sonner le téléphone quand tu ne le trouves pas.',
  'Calendar permission (asked the first time)':
    'Autorisation d’accès à l’agenda (demandée la première fois)',
  'Call someone after you tap Call.': 'Appeler quelqu’un après que tu as touché Appeler.',
  'Call straight away (no dialler step)': 'Appeler directement (sans passer par le composeur)',
  'Camera frames remembered each second.': 'Images de la caméra mémorisées chaque seconde.',
  'Camera, headphone or phone microphone.': 'Micro de la caméra, du casque ou du téléphone.',
  'Captions need a newer version of the app.':
    'Les sous-titres nécessitent une version plus récente de l’appli.',
  'Save, change and delete contacts (you confirm each one)':
    'Enregistrer, modifier et supprimer des contacts (tu confirmes chacun)',
  'Contacts permission (asked the first time)':
    'Autorisation d’accès aux contacts (demandée la première fois)',
  'Control playback': 'Contrôler la lecture',
  'Copy all your data to a folder you choose.':
    'Copier toutes tes données dans un dossier de ton choix.',
  'Delete what Sidekick learned of how you sound; it learns it again from your next questions.':
    'Supprimer ce que Sidekick a appris de ta voix ; il l’apprend de nouveau avec tes prochaines questions.',
  'Delete what was read from your photos; it is read again, newest first.':
    'Supprimer ce qui a été lu dans tes photos ; c’est relu, les plus récentes d’abord.',
  'Do Not Disturb': 'Ne pas déranger',
  'Do Not Disturb access and "Modify system settings" (asked the first time)':
    'Accès à « Ne pas déranger » et « Modifier les réglages système » (demandé la première fois)',
  'Download better AI models on Wi-Fi while charging and switch automatically.':
    'Télécharger de meilleurs modèles d’IA en Wi-Fi pendant la charge et changer automatiquement.',
  'Email (Gmail)': 'E-mail (Gmail)',
  Event: 'Événement',
  'Events you ask for: added after a 5 s countdown, at once, or ask first (messages, emails and calls always wait for your tap).':
    'Événements que tu demandes : ajoutés après un compte à rebours de 5 s, tout de suite, ou en demandant d’abord (les messages, e-mails et appels attendent toujours ton geste).',
  'Every remembered position and the town names on memories.':
    'Chaque position mémorisée et les noms de ville sur les souvenirs.',
  'Everything from the last few minutes or hours, or from between two times.':
    'Tout ce qui date des dernières minutes ou heures, ou d’entre deux instants.',
  'Everything from the last hour.': 'Tout ce qui date de la dernière heure.',
  'Everything from today.': 'Tout ce qui date d’aujourd’hui.',
  'Everything kept from notes, folders, calendar, contacts or notifications.':
    'Tout ce qui est conservé des notes, dossiers, agenda, contacts ou notifications.',
  'Face ID or the iPhone’s passcode to open Sidekick.':
    'Face ID ou le code de l’iPhone pour ouvrir Sidekick.',
  'Face, fingerprint or the phone’s PIN to open Sidekick.':
    'Visage, empreinte ou code PIN du téléphone pour ouvrir Sidekick.',
  'Find my phone (rings for 30 s)': 'Retrouver mon téléphone (sonne 30 s)',
  'Find numbers and email addresses for the people you name, and change or delete a contact after you confirm.':
    'Trouver les numéros et adresses e-mail des personnes que tu nommes, et modifier ou supprimer un contact après ta confirmation.',
  'Find photos and screenshots by what they show and the words in them.':
    'Trouver des photos et des captures d’écran d’après ce qu’elles montrent et les mots qu’elles contiennent.',
  'Frees 0.7 GB; pictures already made stay.': 'Libère 0,7 Go ; les images déjà créées restent.',
  'Google Tasks': 'Google Tasks',
  'Google could not be reached. Check the internet and try again.':
    'Impossible de joindre Google. Vérifie ta connexion internet et réessaie.',
  'Google does not recognise this build of Sidekick (its app name and signing key are not registered for Google sign-in), so it cannot connect. Builds from the store can.':
    'Google ne reconnaît pas cette version de Sidekick (le nom de l’appli et la clé de signature ne sont pas enregistrés pour la connexion Google), elle ne peut donc pas se connecter. Les versions du store le peuvent.',
  'Google sign-in failed, so it stays off.':
    'La connexion Google a échoué, elle reste donc désactivée.',
  'Google sign-in is not available on this phone.':
    'La connexion Google n’est pas disponible sur ce téléphone.',
  'Google sign-in is not set up in this build.':
    'La connexion Google n’est pas configurée dans cette version.',
  'Google sign-in was cancelled, so it stays off.':
    'La connexion Google a été annulée, elle reste donc désactivée.',
  'Headphones or the phone speaker.': 'Casque ou haut-parleur du téléphone.',
  Health: 'Santé',
  'Health Connect, and its permission for each kind of data (asked the first time)':
    'Health Connect et son autorisation pour chaque type de données (demandée la première fois)',
  'Higher reads small text better but answers more slowly.':
    'Plus élevé lit mieux le petit texte, mais répond plus lentement.',
  'How fast answers are spoken, 50% to 200%.':
    'À quelle vitesse les réponses sont dites, de 50 % à 200 %.',
  'I couldn’t reach Apple Home. Open the Home app and check the home and its hub (Apple TV or HomePod) are online.':
    'Je n’ai pas pu joindre Apple Maison. Ouvre l’app Maison et vérifie que la maison et son centre de contrôle (Apple TV ou HomePod) sont en ligne.',
  'I couldn’t reach your Home Assistant box. Check that the phone is on your home Wi-Fi and the address in Settings → Connections → Smart home is right.':
    'Je n’ai pas pu joindre ton boîtier Home Assistant. Vérifie que le téléphone est sur ton Wi-Fi à la maison et que l’adresse dans Réglages → Connexions → Maison connectée est correcte.',
  'In driving and walking mode, say who is calling and answer or decline when you say so.':
    'En mode conduite et marche, dire qui appelle et décrocher ou refuser quand tu le dis.',
  'Keep photos you ask about, so later questions can look again.':
    'Garder les photos sur lesquelles tu poses des questions, pour que les questions suivantes puissent les revoir.',
  'Keep the text of other apps’ notifications.':
    'Garder le texte des notifications des autres applis.',
  'Keep transcripts of what is said around you while listening.':
    'Garder les transcriptions de ce qui se dit autour de toi pendant l’écoute.',
  'Keep your Sidekick to-dos and reminders in step with Google Tasks, both ways.':
    'Garder tes tâches et rappels Sidekick synchronisés avec Google Tasks, dans les deux sens.',
  'Keep your Sidekick to-dos and reminders in step with Google Tasks, both ways. Sends only the to-do titles, dates and done state.':
    'Garder tes tâches et rappels Sidekick synchronisés avec Google Tasks, dans les deux sens. Seuls les titres, les dates et l’état « fait » sont envoyés.',
  'Languages whose speech model is kept for interpreting.':
    'Langues dont le modèle vocal est conservé pour l’interprétation.',
  'Lets Sidekick add, read, tick off, change and delete reminders in the iPhone’s Reminders app; asked the first time you need it.':
    'Permet à Sidekick d’ajouter, lire, cocher, modifier et supprimer des rappels dans l’app Rappels de l’iPhone ; demandé la première fois que c’est nécessaire.',
  'Lets Sidekick change a contact’s number, email, name or company and delete a contact, each only after you confirm on a card; asked the first time you need it.':
    'Permet à Sidekick de modifier le numéro, l’e-mail, le nom ou la société d’un contact et de supprimer un contact, chaque fois après ta confirmation sur une carte ; demandé la première fois que c’est nécessaire.',
  'Lets Sidekick change the screen brightness when you ask.':
    'Permet à Sidekick de changer la luminosité de l’écran quand tu le demandes.',
  'Lets Sidekick find and show your photos when you ask.':
    'Permet à Sidekick de trouver et d’afficher tes photos quand tu le demandes.',
  'Lets Sidekick find the number or email of a person you name.':
    'Permet à Sidekick de trouver le numéro ou l’e-mail d’une personne que tu nommes.',
  'Lets Sidekick read and answer your messages and control music.':
    'Permet à Sidekick de lire et de répondre à tes messages et de contrôler la musique.',
  'Lets Sidekick read your calendar and change events after you confirm.':
    'Permet à Sidekick de lire ton agenda et de modifier des événements après ta confirmation.',
  'Lets Sidekick say where you are and what is near.':
    'Permet à Sidekick de dire où tu es et ce qui se trouve à proximité.',
  'Lets Sidekick see how long each app was open, for screen time.':
    'Permet à Sidekick de voir combien de temps chaque appli a été ouverte, pour le temps d’écran.',
  'Lets Sidekick show reminders and answers that were waiting.':
    'Permet à Sidekick d’afficher les rappels et réponses qui attendaient.',
  'Lets Sidekick start a call itself, after you confirm on a card.':
    'Permet à Sidekick de lancer lui-même un appel, après ta confirmation sur une carte.',
  'Lets Sidekick switch Do Not Disturb on and off when you ask.':
    'Permet à Sidekick d’activer et de désactiver « Ne pas déranger » quand tu le demandes.',
  'Listen is on: it keeps what it usually keeps. These captions are not saved unless you tap Keep.':
    'Écoute activée : elle conserve ce qu’elle conserve d’habitude. Ces sous-titres ne sont pas enregistrés sauf si tu touches Conserver.',
  'Listening pauses every day between the start and end times.':
    'L’écoute se met en pause chaque jour entre l’heure de début et l’heure de fin.',
  'Location track, named places and parking, kept on the phone.':
    'Historique de position, lieux nommés et stationnement, conservés sur le téléphone.',
  'Look things up on Wikipedia and DuckDuckGo (sends only the question).':
    'Chercher sur Wikipédia et DuckDuckGo (seule la question est envoyée).',
  'Look up contacts': 'Chercher des contacts',
  'Make Sidekick the assistant this phone opens, in place of the built-in one.':
    'Faire de Sidekick l’assistant que ce téléphone ouvre, à la place de celui intégré.',
  'Maps and directions': 'Cartes et itinéraires',
  'Media & Apple Music (asked the first time)': 'Médias et Apple Music (demandé la première fois)',
  'Media & Apple Music, for songs in your music library (asked the first time)':
    'Médias et Apple Music, pour les morceaux de ta médiathèque musicale (demandé la première fois)',
  Messages: 'Messages',
  'Microphone permission is needed for captions.':
    'L’autorisation du micro est nécessaire pour les sous-titres.',
  'Microphone permission is needed for captions. Android won’t ask again: allow it in the phone’s settings.':
    'L’autorisation du micro est nécessaire pour les sous-titres. Android ne redemandera pas : autorise-la dans les réglages du téléphone.',
  'Minutes away before the lock asks again.':
    'Minutes d’absence avant que le verrouillage redemande.',
  'Motion & Fitness for steps (asked the first time)':
    'Mouvement et forme pour les pas (demandé la première fois)',
  'Music and media': 'Musique et médias',
  'No photo reading on battery below this level.':
    'Pas de lecture des photos sur batterie en dessous de ce niveau.',
  'Not possible on iPhone: Apple doesn’t allow it':
    'Impossible sur iPhone : Apple ne le permet pas',
  'Notes of each conversation heard with Listen on.':
    'Notes de chaque conversation entendue avec l’écoute activée.',
  'Notes you type for Sidekick to remember.':
    'Notes que tu tapes pour que Sidekick s’en souvienne.',
  'Nothing to subtitle.': 'Rien à sous-titrer.',
  'Notification access for reading and replying': 'Accès aux notifications pour lire et répondre',
  'Older memories are deleted automatically.':
    'Les souvenirs plus anciens sont supprimés automatiquement.',
  'Only keep other people’s speech after they agree; Automatic follows the local law.':
    'Ne garder la parole des autres qu’avec leur accord ; Automatique suit la loi locale.',
  'Open Sidekick on screen, then try again.': 'Ouvre Sidekick à l’écran, puis réessaie.',
  'Open Wi-Fi, Bluetooth, data and airplane switches':
    'Ouvrir les commutateurs Wi-Fi, Bluetooth, données et mode avion',
  'Open apps by name': 'Ouvrir des applis par leur nom',
  'Open apps, torch, each volume, the ringer, Do Not Disturb, brightness, auto-rotate, the screen timeout, and "play X on Spotify".':
    'Ouvre des applis, la lampe torche, chaque volume, la sonnerie, « Ne pas déranger », la luminosité, la rotation automatique, la mise en veille de l’écran, et « joue X sur Spotify ».',
  'Open apps, torch, each volume, the ringer, Do Not Disturb, brightness, auto-rotate, the screen timeout, and "play X on Spotify". Wi-Fi, Bluetooth, mobile data and airplane mode open their switch: Android doesn’t let apps flip them.':
    'Ouvre des applis, la lampe torche, chaque volume, la sonnerie, « Ne pas déranger », la luminosité, la rotation automatique, la mise en veille de l’écran, et « joue X sur Spotify ». Le Wi-Fi, le Bluetooth, les données mobiles et le mode avion ouvrent leur commutateur : Android ne laisse pas les applis les basculer.',
  'Open directions': 'Ouvrir l’itinéraire',
  'Open the common apps by name, the torch and the screen brightness, and "play X on Spotify" or "on YouTube": the app opens at the search, and a song from your music library plays at once. iPhone lets apps change nothing else of the phone or see which apps are installed; asked for another switch, Sidekick says where it is.':
    'Ouvre les applis courantes par leur nom, la lampe torche et la luminosité de l’écran, et « joue X sur Spotify » ou « sur YouTube » : l’appli s’ouvre sur la recherche, et un morceau de ta médiathèque musicale se lance aussitôt. L’iPhone ne laisse les applis rien changer d’autre sur le téléphone ni voir quelles applis sont installées ; pour un autre réglage, Sidekick dit où il se trouve.',
  'Order a ride (Uber with the destination set; Bolt, Lyft, FREENOW open ready), navigate with Waze, and search YouTube, Spotify, Amazon, the Play Store, Maps or the web.':
    'Commander une course (Uber avec la destination renseignée ; Bolt, Lyft, FREENOW s’ouvrent prêts), naviguer avec Waze et chercher sur YouTube, Spotify, Amazon, le Play Store, Maps ou le web.',
  'Order a ride (Uber with the destination set; Bolt, Lyft, FREENOW open ready), navigate with Waze, and search YouTube, Spotify, Amazon, the Play Store, Maps or the web. You finish in that app.':
    'Commander une course (Uber avec la destination renseignée ; Bolt, Lyft, FREENOW s’ouvrent prêts), naviguer avec Waze et chercher sur YouTube, Spotify, Amazon, le Play Store, Maps ou le web. Tu termines dans cette appli.',
  'Order a ride (Uber with the destination set; Lyft opens ready), navigate with Waze, and search YouTube, Spotify, Amazon, Maps or the web.':
    'Commander une course (Uber avec la destination renseignée ; Lyft s’ouvre prêt), naviguer avec Waze et chercher sur YouTube, Spotify, Amazon, Maps ou le web.',
  'Order a ride (Uber with the destination set; Lyft opens ready), navigate with Waze, and search YouTube, Spotify, Amazon, Maps or the web. You finish in that app.':
    'Commander une course (Uber avec la destination renseignée ; Lyft s’ouvre prêt), naviguer avec Waze et chercher sur YouTube, Spotify, Amazon, Maps ou le web. Tu termines dans cette appli.',
  'Other apps': 'Autres applis',
  'Phone controls': 'Commandes du téléphone',
  'Phone info': 'Infos du téléphone',
  'Phone permission for straight-away calls (asked the first time)':
    'Autorisation du téléphone pour les appels immédiats (demandée la première fois)',
  'Photos you take in Sidekick also go to the phone’s own photos.':
    'Les photos que tu prends dans Sidekick vont aussi dans les photos du téléphone.',
  'Physical activity for steps and Usage access for screen time (asked the first time)':
    'Activité physique pour les pas et accès à l’utilisation pour le temps d’écran (demandés la première fois)',
  'Pick which photos Sidekick may see (the phone’s own picker opens).':
    'Choisis quelles photos Sidekick peut voir (le sélecteur du téléphone s’ouvre).',
  "Play from your music library, and play, pause, skip and say what's playing in Apple's Music app.":
    'Lire depuis ta médiathèque musicale, et lire, mettre en pause, passer et dire ce qui joue dans l’app Musique d’Apple.',
  "Play from your music library, and play, pause, skip and say what's playing in Apple's Music app. Other apps can't be controlled on iPhone.":
    'Lire depuis ta médiathèque musicale, et lire, mettre en pause, passer et dire ce qui joue dans l’app Musique d’Apple. Les autres applis ne peuvent pas être contrôlées sur iPhone.',
  'Play songs, albums and podcasts by name': 'Lire des morceaux, albums et podcasts par leur nom',
  "Play, pause, skip, jump ahead or back, and tell you what's playing.":
    'Lire, mettre en pause, passer, avancer ou reculer, et te dire ce qui joue.',
  'Propose to-dos, events and reminders from what is said (each waits for approval).':
    'Proposer des tâches, événements et rappels à partir de ce qui est dit (chacun attend ton accord).',
  'RSS or Atom feeds (https) read for news questions.':
    'Flux RSS ou Atom (https) lus pour les questions d’actualité.',
  'Read a message aloud and wait for yes before it sends.':
    'Lire un message à voix haute et attendre un oui avant de l’envoyer.',
  'Read and copy the clipboard': 'Lire et copier le presse-papiers',
  'Read documents, spreadsheets and PDFs in folders and files you pick.':
    'Lire les documents, tableurs et PDF des dossiers et fichiers que tu choisis.',
  'Read health data when asked': 'Lire les données de santé sur demande',
  'Read my calendar': 'Lire mon agenda',
  'Read new messages as they arrive.': 'Lire les nouveaux messages dès leur arrivée.',
  'Read new messages when asked': 'Lire les nouveaux messages sur demande',
  'Read new photos a little at a time on battery too (off: only while charging).':
    'Lire aussi les nouvelles photos petit à petit sur batterie (désactivé : seulement pendant la charge).',
  'Read notifications when asked': 'Lire les notifications sur demande',
  'Read texts and send them directly (when Sidekick is your assistant)':
    'Lire les SMS et les envoyer directement (quand Sidekick est ton assistant)',
  'Read your notifications to you when you ask.': 'Te lire tes notifications quand tu le demandes.',
  'Read your notifications to you when you ask. Nothing is kept unless you turn on the memory source.':
    'Te lire tes notifications quand tu le demandes. Rien n’est conservé sauf si tu actives la source de mémoire.',
  'Read, search and draft mail in your own mailbox (IMAP and SMTP); Android only.':
    'Lire, chercher et rédiger du courrier dans ta propre boîte (IMAP et SMTP) ; Android uniquement.',
  'Reads what this phone plays, on the phone; nothing is saved unless you tap Keep. Calls, and apps that block capture (most paid video and music apps), stay silent here. Use split screen to watch while you read.':
    'Lit ce que ce téléphone joue, sur le téléphone ; rien n’est enregistré sauf si tu touches Conserver. Les appels et les applis qui bloquent la capture (la plupart des applis vidéo et musique payantes) restent muets ici. Utilise l’écran partagé pour regarder pendant que tu lis.',
  'Recent frames looked at for a question.': 'Images récentes regardées pour une question.',
  'Recommended for this phone, or a fixed model.':
    'Recommandé pour ce téléphone, ou un modèle fixe.',
  Reminder: 'Rappel',
  'Reply from Sidekick (through the notification)':
    'Répondre depuis Sidekick (via la notification)',
  Rides: 'Courses',
  'Rolling camera video (about 0.5 GB an hour).':
    'Vidéo continue de la caméra (environ 0,5 Go par heure).',
  'Run my automations by name': 'Lancer mes automatisations par leur nom',
  'Run your own Tasker tasks by name.': 'Lancer tes propres tâches Tasker par leur nom.',
  'Run your own shortcuts from the Shortcuts app by name.':
    'Lancer tes propres raccourcis de l’app Raccourcis par leur nom.',
  'Say answers out loud.': 'Dire les réponses à voix haute.',
  'Say what is about to be added and wait for yes.':
    'Dire ce qui va être ajouté et attendre un oui.',
  "Say what's playing": 'Dire ce qui joue',
  'Screen brightness, rotation and timeout': 'Luminosité, rotation et mise en veille de l’écran',
  'Screen time per app': 'Temps d’écran par appli',
  'Search and Waze': 'Recherche et Waze',
  'Send emails from Sidekick': 'Envoyer des e-mails depuis Sidekick',
  'Send emails you approve from your Gmail account.':
    'Envoyer depuis ton compte Gmail les e-mails que tu approuves.',
  'Send emails you approve from your Gmail account. Sidekick cannot read your mail.':
    'Envoyer depuis ton compte Gmail les e-mails que tu approuves. Sidekick ne peut pas lire ton courrier.',
  'Set alarms and timers': 'Régler des alarmes et des minuteurs',
  'Set alarms and timers in your Clock app.':
    'Régler des alarmes et des minuteurs dans ton appli Horloge.',
  'Show what is said on the main screen while listening (display only).':
    'Afficher ce qui est dit sur l’écran principal pendant l’écoute (affichage seulement).',
  'Shown here only. Nothing is saved unless you tap Keep.':
    'Affiché ici seulement. Rien n’est enregistré sauf si tu touches Conserver.',
  'Sign in with Google': 'Se connecter avec Google',
  'Sign in with Google the first time you send': 'Se connecter avec Google au premier envoi',
  'Small app fixes on Wi-Fi, without an App Store update.':
    'Petits correctifs de l’appli en Wi-Fi, sans mise à jour de l’App Store.',
  'Small app updates on Wi-Fi; off means the app never contacts Expo.':
    'Petites mises à jour de l’appli en Wi-Fi ; désactivé signifie que l’appli ne contacte jamais Expo.',
  'Space left free for the phone.': 'Espace laissé libre pour le téléphone.',
  'Speech Recognition permission is needed for captions.':
    'L’autorisation de reconnaissance vocale est nécessaire pour les sous-titres.',
  'Speech models are not downloaded yet.': 'Les modèles vocaux ne sont pas encore téléchargés.',
  'Spoken answers, read-back and bigger buttons when driving or walking.':
    'Réponses parlées, relecture et boutons plus grands en conduisant ou en marchant.',
  'Spoken answers, read-back and bigger buttons.':
    'Réponses parlées, relecture et boutons plus grands.',
  'Start directions in your maps app.': 'Lancer l’itinéraire dans ton appli de cartes.',
  'Steps (from the phone’s step counter)': 'Pas (du compteur de pas du téléphone)',
  'Still frames from the camera.': 'Images fixes de la caméra.',
  'Stop reading new photos and files for now.':
    'Arrêter pour l’instant de lire les nouvelles photos et fichiers.',
  'Subtitles for playing audio need Android 10 or later.':
    'Les sous-titres de l’audio en lecture nécessitent Android 10 ou plus récent.',
  'Subtitles for what the phone is playing need Android 10 or later. Live captions can show what the microphone hears instead.':
    'Les sous-titres de ce que joue le téléphone nécessitent Android 10 ou plus récent. Les sous-titres en direct peuvent afficher à la place ce que le micro entend.',
  'Subtitles: {from} → {to}': 'Sous-titres : {from} → {to}',
  'Subtitles: {name}': 'Sous-titres : {name}',
  'Suggest saving facts about health, beliefs, sexuality, politics or money.':
    'Proposer d’enregistrer des faits sur la santé, les croyances, la sexualité, la politique ou l’argent.',
  'Suggest the local language when you are in another country, and get it on Wi-Fi.':
    'Proposer la langue locale quand tu es dans un autre pays, et la récupérer en Wi-Fi.',
  'Switch lights, heating and other devices through Apple Home (iPhone) or your own Home Assistant box on your Wi-Fi.':
    'Commander lumières, chauffage et autres appareils via Apple Maison (iPhone) ou ton propre boîtier Home Assistant sur ton Wi-Fi.',
  'Sync with Google Tasks': 'Synchroniser avec Google Tasks',
  'Tasker, with Preferences → Misc → Allow External Access turned on':
    'Tasker, avec Préférences → Divers → Autoriser l’accès externe activé',
  'Tell me with a notification when a task finishes or needs me while Sidekick is not open.':
    'Me prévenir par une notification quand une tâche se termine ou a besoin de moi alors que Sidekick n’est pas ouvert.',
  'That address answered, but not as Home Assistant. Check the address in Settings → Connections → Smart home.':
    'Cette adresse a répondu, mais pas comme Home Assistant. Vérifie l’adresse dans Réglages → Connexions → Maison connectée.',
  'The address and access token of your Home Assistant box; entered on the Smart home page.':
    'L’adresse et le jeton d’accès de ton boîtier Home Assistant ; saisis sur la page Maison connectée.',
  'The language of the app’s text and of answers; Recommended follows the phone.':
    'La langue des textes de l’appli et des réponses ; Recommandé suit le téléphone.',
  'The live camera keeps remembering with the screen off.':
    'La caméra en direct continue de mémoriser écran éteint.',
  'The natural voice or the phone’s own voice.':
    'La voix naturelle ou la voix propre du téléphone.',
  'The optional 0.7 GB model for making pictures; its terms are shown first.':
    'Le modèle facultatif de 0,7 Go pour créer des images ; ses conditions sont affichées d’abord.',
  'The servers, user name and app password of your mailbox; entered on the Mail page.':
    'Les serveurs, le nom d’utilisateur et le mot de passe d’application de ta boîte mail ; saisis sur la page Mail.',
  'The small pictures that stay after stills are deleted.':
    'Les petites images qui restent après la suppression des images fixes.',
  'The {language} speech model isn’t on this phone yet. Open the interpreter for {language} once to download it, then come back.':
    'Le modèle vocal pour {language} n’est pas encore sur ce téléphone. Ouvre une fois l’interprète pour {language} afin de le télécharger, puis reviens.',
  'Things Sidekick does by itself; pause, resume or delete one by name.':
    'Choses que Sidekick fait tout seul ; en mettre une en pause, la reprendre ou la supprimer par son nom.',
  'Time each chip again on the next question and use the fastest.':
    'Chronométrer de nouveau chaque puce à la prochaine question et utiliser la plus rapide.',
  'To-do': 'Tâche',
  Torch: 'Lampe torche',
  'Use memories but save nothing until you leave it (or restart).':
    'Utiliser les souvenirs mais ne rien enregistrer jusqu’à ce que tu quittes ce mode (ou redémarres).',
  'Volume and ringer': 'Volume et sonnerie',
  'What you say to start a question.': 'Ce que tu dis pour commencer une question.',
  'WhatsApp, Messages, Telegram, Signal: read new messages, reply from the chat, start new conversations.':
    'WhatsApp, Messages, Telegram, Signal : lire les nouveaux messages, répondre depuis la discussion, démarrer de nouvelles conversations.',
  'When listening pauses (24-hour time).': 'Quand l’écoute se met en pause (heure sur 24 h).',
  'When listening starts again (24-hour time).': 'Quand l’écoute reprend (heure sur 24 h).',
  'Where new notes are kept: in Sidekick, or handed to a notes app on your phone.':
    'Où sont conservées les nouvelles notes : dans Sidekick, ou confiées à une appli de notes de ton téléphone.',
  'Where new reminders and to-dos are kept: Sidekick’s own list, or the iPhone’s Reminders app.':
    'Où sont conservés les nouveaux rappels et tâches : la liste propre de Sidekick ou l’app Rappels de l’iPhone.',
  'Where the phone was while Sidekick was open, kept on the phone.':
    'Où se trouvait le téléphone pendant que Sidekick était ouvert, conservé sur le téléphone.',
  'Which side of the phone films.': 'Quel côté du téléphone filme.',
  'Who called and missed calls (when Sidekick is your assistant)':
    'Qui a appelé et appels manqués (quand Sidekick est ton assistant)',
  'With other people: nothing around you is transcribed or kept.':
    'Avec d’autres personnes : rien autour de toi n’est transcrit ni conservé.',
  'Write new messages (opens the app ready to send)':
    'Écrire de nouveaux messages (ouvre l’appli prête à envoyer)',
  'Write what each stored frame shows while idle, so later questions work.':
    'Écrire ce que montre chaque image enregistrée pendant l’inactivité, pour que les questions suivantes fonctionnent.',
  'Your Home Assistant box refused that.': 'Ton boîtier Home Assistant a refusé cela.',
  'Your Home Assistant box refused the access token. Make a new long-lived access token there and enter it in Settings → Connections → Smart home.':
    'Ton boîtier Home Assistant a refusé le jeton d’accès. Crée-y un nouveau jeton d’accès longue durée et saisis-le dans Réglages → Connexions → Maison connectée.',
  'Your automations': 'Tes automatisations',
  today: 'aujourd’hui',
  tomorrow: 'demain',
  yesterday: 'hier',
  'Search the web': 'Chercher sur le web',
  'Ask Sidekick about this page': 'Demander à Sidekick à propos de cette page',
  'Tap a result and I will read it for you.': 'Touche un résultat et je le lirai pour toi.',
  'Reading this page for your question…': 'Je lis cette page pour ta question…',
  'This page asks for a check. You can complete it here yourself, or close this window and carry on without the web answer.':
    'Cette page demande une vérification. Tu peux la faire toi-même ici, ou fermer cette fenêtre et continuer sans la réponse du web.',
  'This page asks for a check. Go back and open another result.':
    'Cette page demande une vérification. Reviens en arrière et ouvre un autre résultat.',
  'Your question about this page': 'Ta question sur cette page',
  'Sidekick reads a page only when you tap this, on your phone.':
    'Sidekick ne lit une page que lorsque tu touches ceci, sur ton téléphone.',
  'There is nothing to open.': 'Il n’y a rien à ouvrir.',
  'There is nothing to read on this page. Open another page.':
    'Il n’y a rien à lire sur cette page. Ouvre une autre page.',
  'I could not read this page. Try again, or open another.':
    'Je n’ai pas pu lire cette page. Réessaie ou ouvre-en une autre.',
  Back: 'Retour',
  Forward: 'Avancer',
  Reload: 'Recharger',
  Loading: 'Chargement',
  'Open in your browser': 'Ouvrir dans ton navigateur',
  'Working hours': 'Heures de travail',
  'Working hours start': 'Début des heures de travail',
  'Working hours end': 'Fin des heures de travail',
  'Free time in your calendar is looked for within these hours on weekdays.':
    'Le temps libre de votre agenda est cherché dans ces heures en semaine.',
  'When your working day starts (24-hour time).':
    'Quand votre journée de travail commence (format 24 heures).',
  'When your working day ends (24-hour time).':
    'Quand votre journée de travail se termine (format 24 heures).',
  'Call from {name}': 'Appel de {name}',
  'Someone is calling': 'Quelqu’un appelle',
  'Say who’s calling': 'Annoncer qui appelle',
  'Says the caller’s name aloud when the phone rings, never during another call.':
    'Dit le nom de l’appelant à voix haute quand le téléphone sonne, jamais pendant un autre appel.',
  'Picture credit: {credit}. Opens its page': 'Crédit de l’image : {credit}. Ouvre sa page',
  'Picture: {title}': 'Image : {title}',
  'Pictures in answers': 'Images dans les réponses',
  'Show the picture of the Wikipedia article an answer used, with its author and licence (Online lookup on; off saves data).':
    'Affiche l’image de l’article Wikipédia utilisé par une réponse, avec son auteur et sa licence (recherche en ligne activée ; désactivé, économise les données).',
  'The live camera is off, so I can’t see anything right now. Tap the camera button to take a photo, or switch Seeing on in Context (top right), then ask again.':
    'La caméra en direct est désactivée, donc je ne vois rien pour l’instant. Touchez le bouton de l’appareil photo pour prendre une photo, ou activez « Vue » dans « Contexte » (en haut à droite), puis reposez votre question.',
  'Switch Seeing on in Context (top right) to turn the camera on.':
    'Activez « Vue » dans « Contexte » (en haut à droite) pour allumer la caméra.',
  'Switch Seeing on in Context (top right) so I can see.':
    'Activez « Vue » dans « Contexte » (en haut à droite) pour que je puisse voir.',
  'On iPhone the live camera works while Sidekick is open: switch Seeing on in Context (top right), then ask what it sees or ask it to watch for something. iPhone apps can’t film in the background, so nothing is recorded while it is closed and there is no video; what the camera saw while open is kept as pictures in your memory (not while Off the record). A photo you take is kept if Remember photos is on.':
    'Sur iPhone, la caméra en direct fonctionne tant que Sidekick est ouvert : activez « Vue » dans « Contexte » (en haut à droite), puis demandez ce qu’elle voit ou demandez-lui de guetter quelque chose. Les apps iPhone ne peuvent pas filmer en arrière-plan : rien n’est enregistré quand l’app est fermée et il n’y a pas de vidéo ; ce que la caméra a vu pendant que l’app était ouverte est conservé sous forme d’images dans votre mémoire (pas avec « Confidentiel »). Une photo que vous prenez est conservée si « Mémoriser les photos » est activé.',
  'This iPhone has too little memory to watch with the camera while I answer. Ask what I see instead, with Seeing on in Context.':
    'Cet iPhone a trop peu de mémoire pour guetter avec la caméra pendant que je réponds. Demandez plutôt ce que je vois, avec « Vue » activé dans « Contexte ».',
  'I won’t help find where a private person lives, or other private details about someone. I haven’t searched for it.':
    'Je n’aide pas à trouver où habite une personne privée, ni d’autres informations privées sur quelqu’un. Je n’ai fait aucune recherche.',
  'I couldn’t check that search, so I haven’t sent it. Please ask again.':
    'Je n’ai pas pu vérifier cette recherche, je ne l’ai donc pas envoyée. Repose-moi la question.',
  'That isn’t saved on this phone, and it isn’t something the web would have, so I haven’t searched for it.':
    'Ce n’est pas enregistré sur ce téléphone, et ce n’est pas le genre de chose qu’on trouve sur internet : je ne l’ai donc pas cherché.',
  'Saved on this phone: “{note}”': 'Enregistré sur ce téléphone : « {note} »',
  'I won’t search for that.': 'Je ne ferai pas cette recherche.',
  'For well-known people, I could answer with the Wikipedia download in Settings → Offline knowledge.':
    'Pour les personnes connues, je pourrais répondre avec le téléchargement de Wikipédia dans Réglages → Savoir hors ligne.',
  '{name} is in your contacts, with no address saved.':
    '{name} est dans vos contacts, mais sans adresse enregistrée.',
  'It won’t go back by itself at {time}. Switch it back yourself, or ask me for a reminder.':
    'Cela ne reviendra pas tout seul à {time}. Remettez-le vous-même, ou demandez-moi un rappel.',
  'Your phone hides what some notifications say from me ({apps}). Open the app to read them.':
    'Votre téléphone me cache le contenu de certaines notifications ({apps}). Ouvrez l’application pour les lire.',
  'every day': 'tous les jours',
  'Monday to Friday': 'du lundi au vendredi',
  'every month': 'tous les mois',
  'every year': 'tous les ans',
  'every month on day {n}': 'tous les mois, le {n}',
  'every week: {day}': 'chaque semaine : {day}',
  'first {when}': 'la première fois {when}',
  'Sends {when}': 'Envoi : {when}',
  'Set up this routine?': 'Configurer cette routine ?',
  'until {when}': 'jusqu’au {when}',
  '(or its last day)': '(ou le dernier jour)',
  'no day or time, so I won’t remind you': 'ni jour ni heure, donc pas de rappel',
  'This version of Sidekick can’t see your call history.':
    'Cette version de Sidekick ne peut pas voir votre historique d’appels.',
  'With notification access, under Settings → Connections → Notifications, I can read out missed-call notifications. Your Phone app has the full list.':
    'Avec l’accès aux notifications (Réglages → Connexions → Notifications), je peux lire les notifications d’appels manqués. La liste complète est dans votre application Téléphone.',
  'I see no notification from your phone app that answers this. Your Phone app has the full list.':
    'Je ne vois aucune notification de votre application Téléphone qui réponde à cela. La liste complète est dans votre application Téléphone.',
  'Your phone app’s notifications show:':
    'Les notifications de votre application Téléphone indiquent :',
  'This version of Sidekick can’t see your call history, so I can’t tell who rang last. Tell me who to call.':
    'Cette version de Sidekick ne peut pas voir votre historique d’appels, je ne sais donc pas qui a appelé en dernier. Dites-moi qui appeler.',
  'Sidekick can get things wrong. Check anything important.':
    'Sidekick peut se tromper. Vérifiez tout ce qui est important.',
};

export default table;
