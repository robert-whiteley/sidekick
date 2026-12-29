/** Polish. English text → its translation; see ../index.ts. Kept in the order of the English text. */
const table: Record<string, string> = {
  'Here is the picture.': 'Oto zdjęcie.',
  'No alarm is set.': 'Nie ma ustawionego żadnego budzika.',
  'The download has stalled. Sidekick keeps trying.': 'Pobieranie stanęło. Sidekick próbuje dalej.',
  'To set one, say the time.': 'Aby go ustawić, podaj godzinę.',
  'I didn’t do that: nothing was set, sent or changed. Try saying it another way.':
    'Nie zostało to zrobione: nic nie zostało ustawione, wysłane ani zmienione. Spróbuj powiedzieć to inaczej.',
  'Nothing was set, sent or changed.': 'Nic nie zostało ustawione, wysłane ani zmienione.',
  'About the answer before:': 'Co do poprzedniej odpowiedzi:',
  'Correction: your camera’s memory has pictures, and I didn’t look at them for this answer. Ask what the camera saw and I will.':
    'Sprostowanie: w pamięci kamery są zdjęcia, ale nie zostały sprawdzone przy tej odpowiedzi. Zapytaj, co widziała kamera, a zostaną sprawdzone.',
  'Correction: I didn’t do that. Nothing was set, sent or changed.':
    'Sprostowanie: to nie zostało zrobione. Nic nie zostało ustawione, wysłane ani zmienione.',
  '1. Here, send a backup straight to the new phone with Quick Share, AirDrop or a cable. Sidekick uploads nothing; the file only goes online if you pick an online app.':
    '1. Tutaj wyślij kopię prosto na nowy telefon przez Quick Share, AirDrop lub kabel. Sidekick niczego nie wysyła do sieci; plik trafi do internetu tylko wtedy, gdy wybierzesz aplikację online.',
  '2. On the new phone, install Sidekick and finish its set-up.':
    '2. Na nowym telefonie zainstaluj Sidekick i dokończ konfigurację.',
  '3. There, save the received file to Files, use “Restore from a file” below, and type your passphrase. It works between Android and iPhone.':
    '3. Tam zapisz otrzymany plik w aplikacji Pliki, użyj poniżej „Przywróć z pliku” i wpisz hasło. Działa między Androidem a iPhone’em.',
  '3. There, share the received file to Sidekick, or use “Restore from a file” below, and type your passphrase. It works between Android and iPhone.':
    '3. Tam udostępnij otrzymany plik aplikacji Sidekick albo użyj poniżej „Przywróć z pliku” i wpisz hasło. Działa między Androidem a iPhone’em.',
  'A backup is one encrypted file with your chat, memories, people and their voices, facts, notes, reminders, routines, settings, photos and audio. Messages waiting to send are in it too: after a restore each one is a draft, sent only if you tap Send. It needs no account.':
    'Kopia zapasowa to jeden zaszyfrowany plik z czatem, wspomnieniami, osobami i ich głosami, faktami, notatkami, przypomnieniami, rutynami, ustawieniami, zdjęciami i dźwiękiem. Są w niej też wiadomości czekające na wysłanie: po przywróceniu każda jest wersją roboczą i zostanie wysłana tylko, gdy stukniesz Wyślij. Nie wymaga konta.',
  'The export is not encrypted. Voiceprints, passwords, keys and sign-ins are not in it.':
    'Eksport nie jest zaszyfrowany. Nie zawiera wzorców głosu, haseł, kluczy ani logowań.',
  'Google Drive backup waits until you set a passphrase. Nothing is uploaded without one.':
    'Kopia na Dysku Google czeka, aż ustawisz hasło. Bez niego nic nie jest wysyłane.',
  'Delete the older backups that are not encrypted?': 'Usunąć starsze, nieszyfrowane kopie?',
  'They are deleted from your Google Drive for good. The app can’t restore them; on a computer they can still be opened and read.':
    'Zostaną trwale usunięte z twojego Dysku Google. Aplikacja nie może ich przywrócić; na komputerze nadal można je otworzyć i przeczytać.',
  'Deleted from Google Drive.': 'Usunięto z Dysku Google.',
  'Not all of them could be deleted. Try again, or delete them in Drive.':
    'Nie udało się usunąć wszystkich. Spróbuj ponownie albo usuń je na Dysku.',
  'A backup needs a passphrase: only encrypted backups go to Google Drive. Until you set one, nothing is uploaded.':
    'Kopia wymaga hasła: na Dysk Google trafiają tylko szyfrowane kopie. Dopóki go nie ustawisz, nic nie jest wysyłane.',
  'Write the passphrase down. If you forget it, nobody can recover it and the backups can’t be opened.':
    'Zapisz hasło. Jeśli je zapomnisz, nikt go nie odzyska i kopii nie da się otworzyć.',
  'Set a passphrase': 'Ustaw hasło',
  'Backups from before are still in your Google Drive, not encrypted. They stay there unless you delete them.':
    'Wcześniejsze kopie nadal są na twoim Dysku Google, nieszyfrowane. Zostaną tam, jeśli ich nie usuniesz.',
  'Delete the older backups': 'Usuń starsze kopie',
  'An encrypted backup of everything, to your Google Drive.':
    'Szyfrowana kopia zapasowa wszystkiego na twoim Dysku Google.',
  'Save an encrypted backup to your Google Drive, under a passphrase you choose. Sidekick can only see the backup files it made.':
    'Zapisz szyfrowaną kopię na swoim Dysku Google, z hasłem, które wybierzesz. Sidekick widzi tylko pliki kopii zapasowych, które sam utworzył.',
  'Save an encrypted backup to your Google Drive, under a passphrase you choose.':
    'Zapisz szyfrowaną kopię na swoim Dysku Google, z hasłem, które wybierzesz.',
  'This was waiting to send when your backup was made. It has not been sent.':
    'Ta wiadomość czekała na wysłanie, gdy powstała kopia zapasowa. Nie została wysłana.',
  'A passphrase is set. It is kept in this phone’s secure keystore so backups can be made without typing it; a restore always asks for it.':
    'Hasło jest ustawione. Jest trzymane w bezpiecznym magazynie kluczy tego telefonu, żeby kopie można było robić bez wpisywania; przy przywracaniu zawsze trzeba je podać.',
  'AI model': 'Model AI',
  About: 'Informacje',
  'About Sidekick': 'O Sidekick',
  'About them': 'O tej osobie',
  'About you': 'O tobie',
  'Add a routine': 'Dodaj rutynę',
  'Adding calendar events': 'Dodawanie wydarzeń do kalendarza',
  Advanced: 'Zaawansowane',
  'Alarms and timers: Set alarms and timers': 'Alarmy i minutniki: Ustawiaj alarmy i minutniki',
  'Also save photos I take to the phone’s gallery':
    'Zapisuj też robione zdjęcia w galerii telefonu',
  'Always allow for this': 'Zawsze zezwalaj na to',
  'Always allowed': 'Zawsze dozwolone',
  'Read without a card each time. Remove one to be asked again.':
    'Odczyt bez karty za każdym razem. Usuń pozycję, aby znów być pytanym.',
  'Ask again before reading {source}': 'Pytaj ponownie przed odczytem: {source}',
  'Always keep free for the phone': 'Zawsze zostaw wolne dla telefonu',
  'Answer calls by voice': 'Odbieraj połączenia głosem',
  'App lock': 'Blokada aplikacji',
  'App lock asks again': 'Blokada pyta ponownie',
  'Apps Sidekick can use': 'Aplikacje, których Sidekick może używać',
  'Ask Sidekick': 'Zapytaj Sidekick',
  'Ask about it': 'Zapytaj o to',
  'Ask about “{subject}”': 'Zapytaj o „{subject}”',
  'Asked of them': 'O co ich zapytano',
  Assistant: 'Asystent',
  'At least {count} characters; several words are best. Write it down: without it a backup can’t be opened, and nobody can reset it.':
    'Co najmniej {count} znaków; najlepiej kilka słów. Zapisz je: bez niego kopii nie da się otworzyć i nikt nie może go zresetować.',
  'Attach a file': 'Załącz plik',
  'Auto-pause': 'Automatyczna pauza',
  'Back up': 'Utwórz kopię',
  'Back up to Google Drive now': 'Utwórz teraz kopię na Dysku Google',
  Backup: 'Kopia zapasowa',
  'Backup and restore': 'Kopia zapasowa i przywracanie',
  'Better models': 'Lepsze modele',
  Calendar: 'Kalendarz',
  'Calendar permission': 'Uprawnienie do kalendarza',
  'Calendar: Add and change events': 'Kalendarz: Dodawaj i zmieniaj wydarzenia',
  'Calendar: Read my calendar': 'Kalendarz: Czytaj mój kalendarz',
  Camera: 'Aparat',
  'Camera & audio': 'Aparat i dźwięk',
  'Camera memory': 'Pamięć aparatu',
  Cancel: 'Anuluj',
  'Change passphrase': 'Zmień hasło',
  'Choose a folder for the backup…': 'Wybierz folder na kopię…',
  'Choose a model': 'Wybierz model',
  'Choose the backup file…': 'Wybierz plik kopii…',
  'Choose which photos': 'Wybierz zdjęcia',
  'Close camera': 'Zamknij aparat',
  'Close the answer': 'Zamknij odpowiedź',
  'Collecting your data…': 'Zbieranie danych…',
  Connection: 'Połączenie',
  Connections: 'Połączenia',
  'Consent mode': 'Tryb zgody',
  Contacts: 'Kontakty',
  'Contacts permission': 'Uprawnienie do kontaktów',
  'Contacts: Answer about birthdays': 'Kontakty: Odpowiadaj na pytania o urodziny',
  'Contacts: Save, change and delete contacts (you confirm each one)':
    'Kontakty: Zapisuj, zmieniaj i usuwaj kontakty (potwierdzasz każdy)',
  'Contacts: Look up contacts': 'Kontakty: Wyszukuj kontakty',
  'Conversation notes': 'Notatki z rozmów',
  'Delete everything': 'Usuń wszystko',
  'Delete location history': 'Usuń historię lokalizacji',
  'Delete one source': 'Usuń jedno źródło',
  'Delete the last hour': 'Usuń ostatnią godzinę',
  'Delete the picture model': 'Usuń model obrazów',
  'Delete today': 'Usuń dzisiejszy dzień',
  'Describe camera frames': 'Opisuj klatki z aparatu',
  'Do Not Disturb access': 'Dostęp do trybu Nie przeszkadzać',
  Download: 'Pobierz',
  'Download the picture model': 'Pobierz model obrazów',
  Downloaded: 'Pobrano',
  'Downloading from Google Drive…': 'Pobieranie z Dysku Google…',
  Downloads: 'Pobrane',
  'Draft text': 'Tekst wersji roboczej',
  'Draw pictures on this phone.': 'Rysuj obrazy na tym telefonie.',
  'Driving and walking mode': 'Tryb jazdy i chodzenia',
  'Email (Gmail): Send emails from Sidekick': 'E-mail (Gmail): Wysyłaj e-maile z Sidekick',
  'Encrypting… keep Sidekick open.': 'Szyfrowanie… nie zamykaj Sidekick.',
  'Exact reminder and routine times': 'Dokładne godziny przypomnień i rutyn',
  'Export everything': 'Eksportuj wszystko',
  Feedback: 'Opinie',
  'Folders and files': 'Foldery i pliki',
  Forecast: 'Prognoza',
  'Forget my voice': 'Zapomnij mój głos',
  'Forget passphrase on this phone': 'Zapomnij hasło na tym telefonie',
  'Frames per question': 'Klatki na pytanie',
  'Frames per second': 'Klatki na sekundę',
  'Get quick fixes': 'Otrzymuj szybkie poprawki',
  'Google Drive backup': 'Kopia na Dysku Google',
  'Google Drive backup: Back up to Google Drive':
    'Kopia na Dysku Google: Twórz kopię na Dysku Google',
  'Google Tasks: Sync with Google Tasks': 'Google Tasks: Synchronizuj z Google Tasks',
  'Got it': 'Rozumiem',
  'Hands-free': 'Bez użycia rąk',
  'Health: Read health data when asked': 'Zdrowie: Czytaj dane o zdrowiu na prośbę',
  'Home-screen widget': 'Widżet na ekranie głównym',
  'How Sidekick talks, listens and answers.': 'Jak Sidekick mówi, słucha i odpowiada.',
  'Image detail': 'Szczegółowość obrazu',
  'Inputs and outputs': 'Wejścia i wyjścia',
  'Instructions only': 'Tylko instrukcje',
  'Interpreter languages': 'Języki tłumacza',
  Keep: 'Zachowaj',
  'Keep camera stills for': 'Przechowuj kadry z aparatu przez',
  'Keep conversation audio for': 'Przechowuj dźwięk rozmów przez',
  'Low-power camera': 'Kamera energooszczędna',
  'Keep filming when the phone is locked': 'Filmuj dalej, gdy telefon jest zablokowany',
  'Keep memories for': 'Przechowuj wspomnienia przez',
  'Keep periods': 'Okresy przechowywania',
  'Keep video for': 'Przechowuj wideo przez',
  Language: 'Język',
  Languages: 'Języki',
  'Offline knowledge': 'Wiedza offline',
  'Wikipedia, travel guides, a dictionary and places on this phone, for answers without internet.':
    'Wikipedia, przewodniki turystyczne, słownik i miejsca na tym telefonie, do odpowiedzi bez internetu.',
  'Language packs': 'Pakiety językowe',
  'Language packs when travelling': 'Pakiety językowe w podróży',
  'Languages Sidekick can speak and hear without internet.':
    'Języki, które Sidekick potrafi mówić i rozumieć bez internetu.',
  'Languages your iPhone can speak and hear without internet.':
    'Języki, które Twój iPhone potrafi mówić i rozumieć bez internetu.',
  'When you travel': 'W podróży',
  'Large downloads on mobile data': 'Duże pobierania przez dane komórkowe',
  Licences: 'Licencje',
  'Live camera on. Tap to stop.': 'Aparat na żywo włączony. Dotknij, aby zatrzymać.',
  'Live conversation notes': 'Notatki z rozmów na żywo',
  Location: 'Lokalizacja',
  'Looking in Google Drive…': 'Szukanie na Dysku Google…',
  'Lowest battery for reading': 'Najniższy poziom baterii do czytania',
  'Make pictures': 'Twórz obrazy',
  'Maps and directions: Open directions': 'Mapy i trasy: Otwieraj trasy',
  'Measure the AI chip again': 'Zmierz układ AI ponownie',
  Memory: 'Pamięć',
  'Messages: Read new messages when asked': 'Wiadomości: Czytaj nowe wiadomości na prośbę',
  'Messages: Read texts and send them directly (when Sidekick is your assistant)':
    'Wiadomości: Czytaj SMS-y i wysyłaj je bezpośrednio (gdy Sidekick jest twoim asystentem)',
  'Messages: Reply from Sidekick (through the notification)':
    'Wiadomości: Odpowiadaj z Sidekick (przez powiadomienie)',
  'Messages: Write new messages (opens the app ready to send)':
    'Wiadomości: Pisz nowe wiadomości (otwiera aplikację gotową do wysłania)',
  Microphone: 'Mikrofon',
  Model: 'Model',
  'Modify system settings': 'Modyfikowanie ustawień systemu',
  'Move to a new phone': 'Przenieś na nowy telefon',
  'Music and media: Control playback': 'Muzyka i multimedia: Steruj odtwarzaniem',
  "Music and media: Say what's playing": 'Muzyka i multimedia: Mów, co jest odtwarzane',
  'Mute this answer': 'Wycisz tę odpowiedź',
  Name: 'Imię',
  'News feeds': 'Kanały wiadomości',
  'Next version': 'Następna wersja',
  'No encrypted backups in Google Drive yet. Backups made before a passphrase was set can’t be restored in the app.':
    'Na Dysku Google nie ma jeszcze zaszyfrowanych kopii. Kopii zrobionych przed ustawieniem hasła nie da się przywrócić w aplikacji.',
  'Not in it: the AI models (they download again), video, sign-ins, the location history and the places you named (a memory still says where it was made), and the folders you picked for Phone search (pick them again after a restore).':
    'Nie zawiera: modeli AI (pobiorą się ponownie), wideo, logowań, historii lokalizacji ani nazwanych przez Ciebie miejsc (wspomnienie nadal mówi, gdzie powstało), ani folderów wybranych do wyszukiwania w telefonie (wybierz je ponownie po przywróceniu).',
  'Not now': 'Nie teraz',
  'Not on iPhone yet.': 'Jeszcze nie na iPhonie.',
  Note: 'Notatka',
  Notes: 'Notatki',
  'Notes and recaps': 'Notatki i podsumowania',
  'Notification access': 'Dostęp do powiadomień',
  Notifications: 'Powiadomienia',
  'Notifications: Read notifications when asked': 'Powiadomienia: Czytaj powiadomienia na prośbę',
  'Off the record': 'Poufne',
  'On this phone': 'Na tym telefonie',
  'Online lookup': 'Wyszukiwanie online',
  'Open chat': 'Otwórz czat',
  'Opening and checking the backup…': 'Otwieranie i sprawdzanie kopii…',
  'Other apps: Rides': 'Inne aplikacje: Przejazdy',
  'Other apps: Search and Waze': 'Inne aplikacje: Wyszukiwanie i Waze',
  Passphrase: 'Hasło',
  'Passphrase again': 'Hasło ponownie',
  'Passphrase of this backup': 'Hasło tej kopii',
  'Passphrase set. Write it down somewhere safe.':
    'Hasło ustawione. Zapisz je w bezpiecznym miejscu.',
  'Pause reading': 'Wstrzymaj czytanie',
  People: 'Osoby',
  'Permission to change contacts': 'Uprawnienie do zmiany kontaktów',
  Person: 'Osoba',
  'Phone assistant': 'Asystent telefonu',
  'Phone calls: Call straight away (no dialler step)':
    'Połączenia: Dzwoń od razu (bez ekranu wybierania)',
  'Phone calls: Who called and missed calls (when Sidekick is your assistant)':
    'Połączenia: Kto dzwonił i nieodebrane połączenia (gdy Sidekick jest twoim asystentem)',
  'Phone camera': 'Aparat telefonu',
  'Phone controls: Do Not Disturb': 'Sterowanie telefonem: Nie przeszkadzać',
  'Phone controls: Open Wi-Fi, Bluetooth, data and airplane switches':
    'Sterowanie telefonem: Otwieraj przełączniki Wi-Fi, Bluetooth, danych i trybu samolotowego',
  'Phone controls: Open apps by name': 'Sterowanie telefonem: Otwieraj aplikacje po nazwie',
  'Phone controls: Play songs, albums and podcasts by name':
    'Sterowanie telefonem: Odtwarzaj utwory, albumy i podcasty po nazwie',
  'Phone controls: Screen brightness, rotation and timeout':
    'Sterowanie telefonem: Jasność ekranu, obrót i czas wygaszenia',
  'Phone controls: Torch': 'Sterowanie telefonem: Latarka',
  'Phone controls: Volume and ringer': 'Sterowanie telefonem: Głośność i dzwonek',
  'Phone features': 'Funkcje telefonu',
  'Phone info: Battery, storage and phone status':
    'Informacje o telefonie: Bateria, pamięć i stan telefonu',
  'Phone info: Find my phone (rings for 30 s)':
    'Informacje o telefonie: Znajdź mój telefon (dzwoni przez 30 s)',
  'Phone info: Read and copy the clipboard': 'Informacje o telefonie: Czytaj i kopiuj schowek',
  'Phone info: Screen time per app': 'Informacje o telefonie: Czas przed ekranem dla aplikacji',
  'Phone info: Steps (from the phone’s step counter)':
    'Informacje o telefonie: Kroki (z krokomierza telefonu)',
  'Phone search': 'Wyszukiwanie w telefonie',
  Photo: 'Zdjęcie',
  'Photo folders': 'Foldery ze zdjęciami',
  Photos: 'Zdjęcia',
  'Photos you ask about.': 'Zdjęcia, o które pytasz.',
  'Photos, folders and files Sidekick may search.':
    'Zdjęcia, foldery i pliki, które Sidekick może przeszukiwać.',
  'Pick a part': 'Wybierz fragment',
  'Picked files': 'Wybrane pliki',
  'Picked folders': 'Wybrane foldery',
  'Places where listening pauses': 'Miejsca, w których słuchanie się wstrzymuje',
  'Previous version': 'Poprzednia wersja',
  Privacy: 'Prywatność',
  'Privacy policy': 'Polityka prywatności',
  'Quick Settings tile': 'Kafelek Szybkich ustawień',
  'Quick ways to ask': 'Szybkie sposoby pytania',
  'Quiet hours': 'Godziny ciszy',
  'Quiet hours end': 'Koniec godzin ciszy',
  'Quiet hours start': 'Początek godzin ciszy',
  'Read aloud': 'Czytaj na głos',
  'Read back before sending': 'Odczytaj przed wysłaniem',
  'Read new messages aloud': 'Czytaj nowe wiadomości na głos',
  'Read photos on battery': 'Czytaj zdjęcia na baterii',
  Reading: 'Czytanie',
  'Recent conversations': 'Ostatnie rozmowy',
  Recommended: 'Zalecane',
  'Remember conversations': 'Zapamiętuj rozmowy',
  'Remember photos': 'Zapamiętuj zdjęcia',
  'Remember where I was': 'Zapamiętuj, gdzie byłem',
  Reminders: 'Przypomnienia',
  'Reminders permission': 'Uprawnienie do przypomnień',
  'Remove screenshot': 'Usuń zrzut ekranu',
  'Remove the photo index': 'Usuń indeks zdjęć',
  'Replace in the app': 'Zastąp w aplikacji',
  'Replace what is on this phone?': 'Zastąpić to, co jest na tym telefonie?',
  Reset: 'Resetuj',
  Restore: 'Przywróć',
  'Restore from Google Drive': 'Przywróć z Dysku Google',
  'Restore from a file': 'Przywróć z pliku',
  'Restore this backup': 'Przywróć tę kopię',
  'Restored {rows} items and {files} files. Restarting Sidekick…':
    'Przywrócono elementy: {rows}, pliki: {files}. Ponowne uruchamianie Sidekick…',
  'Restored {rows} items and 1 file. Restarting Sidekick…':
    'Przywrócono elementy: {rows} i 1 plik. Ponowne uruchamianie Sidekick…',
  'Restored. Close Sidekick and open it again to see your data.':
    'Przywrócono. Zamknij Sidekick i otwórz ponownie, aby zobaczyć swoje dane.',
  'Restoring replaces the chat, memories, people, notes, reminders and settings Sidekick holds on this phone with the backup. This can’t be undone.':
    'Przywracanie zastępuje czat, wspomnienia, osoby, notatki, przypomnienia i ustawienia, które Sidekick trzyma na tym telefonie, tymi z kopii. Tego nie da się cofnąć.',
  'Restoring replaces what Sidekick holds on this phone with the backup, then restarts Sidekick. Backups from an older version of the app can be restored.':
    'Przywracanie zastępuje to, co Sidekick trzyma na tym telefonie, kopią, a potem uruchamia Sidekick ponownie. Kopie ze starszej wersji aplikacji można przywracać.',
  'Restoring…': 'Przywracanie…',
  Retry: 'Ponów',
  Routines: 'Rutyny',
  Save: 'Zapisz',
  'Save a backup file': 'Zapisz plik kopii',
  'Save sheet': 'Zapisz arkusz',
  Saved: 'Zapisano',
  'Screenshot. Drag a box over the part to ask about.':
    'Zrzut ekranu. Przeciągnij ramkę na fragment, o który chcesz zapytać.',
  'Scroll to the latest message': 'Przewiń do najnowszej wiadomości',
  'Search folders I choose': 'Szukaj w folderach, które wybiorę',
  'Search my photos': 'Szukaj w moich zdjęciach',
  Send: 'Wyślij',
  'Send a backup to another phone': 'Wyślij kopię na inny telefon',
  Sending: 'Wysyłanie',
  'Set a passphrase first.': 'Najpierw ustaw hasło.',
  'Set passphrase': 'Ustaw hasło',
  Settings: 'Ustawienia',
  Share: 'Udostępnij',
  'Show conversation': 'Pokaż rozmowę',
  Sidekick: 'Sidekick',
  'Smart home': 'Inteligentny dom',
  'Smart home connection': 'Połączenie z inteligentnym domem',
  Mail: 'Poczta',
  'Mail connection': 'Połączenie z pocztą',
  Sound: 'Dźwięk',
  'Speak answers': 'Wypowiadaj odpowiedzi',
  'Speech speed': 'Szybkość mowy',
  Speed: 'Szybkość',
  'Speed test': 'Test szybkości',
  Stop: 'Zatrzymaj',
  'Stop asking about this': 'Przestań o to pytać',
  'Stop dictating': 'Zatrzymaj dyktowanie',
  'Stop listening by itself when I pause': 'Samo przestawaj słuchać, gdy zrobię pauzę',
  'Spoken answers off. Tap to turn on.': 'Odpowiedzi głosowe wyłączone. Dotknij, aby włączyć.',
  'Spoken answers on. Tap to mute.': 'Odpowiedzi głosowe włączone. Dotknij, aby wyciszyć.',
  'Stop speaking and mute answers': 'Przestań mówić i wycisz odpowiedzi',
  'Show the whole answer': 'Pokaż całą odpowiedź',
  'Stop reading aloud': 'Przestań czytać na głos',
  Storage: 'Pamięć',
  'Suggest follow-ups': 'Proponuj dalsze kroki',
  'Suggest private facts': 'Proponuj prywatne fakty',
  'Take photo': 'Zrób zdjęcie',
  'Technical options most people never need.':
    'Opcje techniczne, których większość osób nigdy nie potrzebuje.',
  Terms: 'Warunki',
  'That passphrase doesn’t open this backup. Check it and try again.':
    'To hasło nie otwiera tej kopii. Sprawdź je i spróbuj ponownie.',
  'The backup file is damaged or incomplete. Nothing was changed.':
    'Plik kopii jest uszkodzony lub niepełny. Nic nie zostało zmienione.',
  'The passphrase was removed from this phone. Earlier backups still need it.':
    'Hasło zostało usunięte z tego telefonu. Wcześniejsze kopie nadal go wymagają.',
  'The phone couldn’t read or write the file. Nothing was changed.':
    'Telefon nie mógł odczytać lub zapisać pliku. Nic nie zostało zmienione.',
  'The phone’s apps Sidekick can use for you.':
    'Aplikacje telefonu, których Sidekick może używać za ciebie.',
  'The two don’t match yet.': 'Te dwa jeszcze się nie zgadzają.',
  'There is not enough free storage on the phone for this.':
    'Na telefonie nie ma na to dość wolnego miejsca.',
  'Things Sidekick does by itself.': 'Co Sidekick robi sam.',
  'This backup was made by a newer Sidekick. Update the app, then restore.':
    'Tę kopię zrobił nowszy Sidekick. Zaktualizuj aplikację, a potem przywróć.',
  'This file is not a Sidekick backup.': 'Ten plik nie jest kopią Sidekick.',
  'This version of the app can’t do backups yet. Update Sidekick from the store.':
    'Ta wersja aplikacji nie umie jeszcze robić kopii. Zaktualizuj Sidekick w sklepie.',
  Timeline: 'Oś czasu',
  'Try again': 'Spróbuj ponownie',
  'Understand other languages around me': 'Rozumiej inne języki wokół mnie',
  'Usage access': 'Dostęp do danych o użyciu',
  'Use this part': 'Użyj tego fragmentu',
  'Version, what’s new, privacy policy and feedback.':
    'Wersja, nowości, polityka prywatności i opinie.',
  'Vibrate on send and listen': 'Wibruj przy wysyłaniu i słuchaniu',
  Voice: 'Głos',
  'Voice for answers': 'Głos odpowiedzi',
  'Voice typing keyboard': 'Klawiatura do pisania głosem',
  'Wake word': 'Słowo wybudzające',
  'What Sidekick did': 'Co zrobił Sidekick',
  'What Sidekick remembers about you.': 'Co Sidekick pamięta o tobie.',
  'What is kept, what goes online, and deleting.':
    'Co jest przechowywane, co trafia do sieci i usuwanie.',
  'What the camera and microphone remember.': 'Co zapamiętują aparat i mikrofon.',
  'What this phone can and can’t do.': 'Co ten telefon potrafi, a czego nie.',
  'What uses space and how long things are kept.':
    'Co zajmuje miejsce i jak długo rzeczy są przechowywane.',
  'What was said': 'Co powiedziano',
  "What's new": 'Co nowego',
  'Where notes go': 'Dokąd trafiają notatki',
  'Where reminders go': 'Dokąd trafiają przypomnienia',
  'You choose the folder. Keep the file somewhere other than this phone.':
    'Ty wybierasz folder. Trzymaj plik także poza tym telefonem.',
  'Your automations: Run my automations by name':
    'Twoje automatyzacje: Uruchamiaj moje automatyzacje po nazwie',
  'Your data': 'Twoje dane',
  'Your data sources': 'Twoje źródła danych',
  'Your own search server': 'Własny serwer wyszukiwania',
  'Ask before using other apps': 'Pytaj przed użyciem innych aplikacji',
  'Keep small pictures for': 'Zachowuj małe obrazy przez',
  'Location permission': 'Uprawnienie do lokalizacji',
  'Notifications permission': 'Uprawnienie do powiadomień',
  'Permission to start calls': 'Uprawnienie do rozpoczynania połączeń',
  'Photos permission': 'Uprawnienie do zdjęć',
  'Apps Sidekick may read': 'Aplikacje, które Sidekick może czytać',
  'Stop filming': 'Zatrzymaj nagrywanie',
  'Delete a stretch of time': 'Usuń okres czasu',
  '{n} s': '{n} s',
  '{n} min': '{n} min',
  'About {time}': 'Około {time}',
  'Finding it on your phone': 'Szukanie w telefonie',
  Writing: 'Pisanie',
  'Looking it up': 'Sprawdzanie',
  'Working it out': 'Obliczanie',
  'Setting it up': 'Ustawianie',
  'Working on it': 'W toku',
  'Waiting for its turn': 'Czeka na swoją kolej',
  'Needs you': 'Potrzebuje ciebie',
  'Done in {time}': 'Gotowe w {time}',
  'Stopped when the app closed': 'Zatrzymane po zamknięciu aplikacji',
  'Could not finish': 'Nie udało się dokończyć',
  Stopped: 'Zatrzymano',
  'A step did not work': 'Jeden krok się nie powiódł',
  'Switching to your chat…': 'Przechodzę do twojego czatu…',
  'Finishing a task step, then answering…': 'Kończę krok zadania, potem odpowiem…',
  'Run again': 'Uruchom ponownie',
  Done: 'Gotowe',
  Failed: 'Nie powiodło się',
  Running: 'W toku',
  Tasks: 'Zadania',
  'Nothing running. Ask for something with several steps and it runs here.':
    'Nic się nie dzieje. Poproś o coś w kilku krokach, a wykona się tutaj.',
  'Notify me about tasks': 'Powiadamiaj mnie o zadaniach',
  'Tasks, {n} open': 'Zadania, {n} otwartych',
  'Draft ready': 'Szkic gotowy',
  'Could be downloaded': 'Można pobrać',
  'Voice chat': 'Czat głosowy',
  'Stop voice chat': 'Zatrzymaj czat głosowy',
  'Voice chat: listening': 'Czat głosowy: słucham',
  Mute: 'Wycisz',
  Unmute: 'Włącz dźwięk',
  'Voice chat: muted': 'Czat głosowy: wyciszony',
  'Voice chat: speaking': 'Czat głosowy: mówię',
  'Voice chat: thinking': 'Czat głosowy: myślę',
  'Talk back and forth: I listen, answer out loud and listen again':
    'Rozmowa na zmianę: słucham, odpowiadam na głos i znów słucham',
  'Opens the camera full screen to take one photo':
    'Otwiera aparat na pełnym ekranie, aby zrobić jedno zdjęcie',
  Context: 'Kontekst',
  'Context: hearing on, seeing off': 'Kontekst: słuch włączony, wzrok wyłączony',
  'Context: hearing off, seeing on': 'Kontekst: słuch wyłączony, wzrok włączony',
  'Context: hearing on, seeing on': 'Kontekst: słuch włączony, wzrok włączony',
  'Context: hearing off, seeing off': 'Kontekst: słuch wyłączony, wzrok wyłączony',
  'Context: seeing on': 'Kontekst: wzrok włączony',
  'Context: seeing off': 'Kontekst: wzrok wyłączony',
  'Context is how Sidekick understands what is going on around you.':
    'Kontekst to sposób, w jaki Sidekick rozumie, co dzieje się wokół Ciebie.',
  Hearing: 'Słuch',
  'Listens for your wake word and remembers what is said around you.':
    'Nasłuchuje Twojego słowa aktywującego i zapamiętuje, co mówi się wokół Ciebie.',
  Seeing: 'Wzrok',
  'Looks through the camera and remembers what it sees.':
    'Patrzy przez kamerę i zapamiętuje, co widzi.',
  'All of it stays on this phone. Nothing is uploaded.':
    'Wszystko zostaje na tym telefonie. Nic nie jest wysyłane.',
  'Seeing is on: I keep looking through the camera and remember what I see, until you switch it off in Context. The camera at the bottom takes just one photo.':
    'Wzrok jest włączony: wciąż patrzę przez kamerę i zapamiętuję, co widzę, dopóki nie wyłączysz go w Kontekście. Aparat na dole robi tylko jedno zdjęcie.',
  More: 'Więcej',
  'Live captions': 'Napisy na żywo',
  'What Sidekick remembers: you, people, notes, timeline.':
    'Co pamięta Sidekick: Ty, osoby, notatki, oś czasu.',
  'Subtitles of speech or phone sound on screen, right now. Not saved like Context.':
    'Napisy na ekranie z mowy lub dźwięku telefonu, teraz. Nie są zapisywane jak Kontekst.',
  'Nothing in this chat is saved while it is on':
    'Dopóki jest włączone, nic z tego czatu nie jest zapisywane',
  'A recording is still being saved': 'Nagranie jest jeszcze zapisywane',
  'Ask off the record': 'Zapytaj bez zapisu',
  Close: 'Zamknij',
  'Go offline': 'Przejdź w tryb offline',
  'Handing this to a task, about {time}.': 'Przekazuję to zadaniu, około {time}.',
  Leave: 'Wyjdź',
  'Leave off the record?': 'Wyjść z trybu bez zapisu?',
  'Leave voice chat?': 'Wyjść z czatu głosowego?',
  'Off the record · {time}': 'Bez zapisu · {time}',
  'Off the record. Nothing here is saved.': 'Bez zapisu. Nic tu nie jest zapisywane.',
  'Off the record: not saved, and gone when you leave':
    'Bez zapisu: nic nie jest zachowywane i znika po wyjściu',
  'Online tasks are still running. Go offline and stop them?':
    'Zadania online nadal trwają. Przejść w tryb offline i je zatrzymać?',
  'Opens the photos full screen': 'Otwiera zdjęcia na pełnym ekranie',
  'Opens the task': 'Otwiera zadanie',
  'Photo {n} of {total}': 'Zdjęcie {n} z {total}',
  'Something is still running here. Leaving ends this chat and nothing from it is kept.':
    'Coś jeszcze tu trwa. Wyjście kończy ten czat i nic z niego nie zostaje zachowane.',
  Task: 'Zadanie',
  'Task: {name}': 'Zadanie: {name}',
  'The answer being given will stop.': 'Trwająca odpowiedź zostanie zatrzymana.',
  'Turn off': 'Wyłącz',
  'Turning Context off now can cut it short. Turn it off anyway?':
    'Wyłączenie Kontekstu teraz może uciąć nagranie. Wyłączyć mimo to?',
  '{n} photos': 'Zdjęcia: {n}',
  'Delete this moment': 'Usuń ten moment',
  'Not this one': 'Nie to',
  Brightness: 'Jasność',
  'Choose from the gallery': 'Wybierz z galerii',
  'Flash off': 'Lampa błyskowa wyłączona',
  'Flash on': 'Lampa błyskowa włączona',
  'Flash when it is dark': 'Lampa błyskowa w ciemności',
  'Grid lines': 'Siatka',
  Light: 'Latarka',
  'Photo mode': 'Tryb zdjęcia',
  'Recording {time}': 'Nagrywanie {time}',
  Retake: 'Zrób ponownie',
  'Self-timer off': 'Samowyzwalacz wyłączony',
  'Self-timer {n} seconds': 'Samowyzwalacz {n} s',
  'Start filming': 'Rozpocznij nagrywanie',
  'Telephoto camera': 'Aparat tele',
  'The photo waits for you to use it or retake it. Hold to save it to memory with a voice note instead.':
    'Zdjęcie czeka, aż go użyjesz lub zrobisz ponownie. Przytrzymaj, aby zapisać je w pamięci z notatką głosową.',
  'The photo you took': 'Zrobione zdjęcie',
  'Use photo': 'Użyj zdjęcia',
  'Use the back camera': 'Użyj tylnego aparatu',
  'Use the front camera': 'Użyj przedniego aparatu',
  Video: 'Wideo',
  'Video mode': 'Tryb wideo',
  'Wide camera': 'Aparat szerokokątny',
  'Zoom {zoom}': 'Zoom {zoom}',
  'Drag a box over the part you want to ask about.':
    'Przeciągnij ramkę nad częścią, o którą chcesz zapytać.',
  'Let Sidekick read the text on your screen?':
    'Zezwolić Sidekickowi na czytanie tekstu na ekranie?',
  'Sidekick uses Android’s Accessibility service to read the text shown on your screen, including text from other apps, such as messages, web pages and emails, when you ask it a question like “what’s on my screen?” or “summarise this”. It does this only when you ask. It does not tap, type or change anything in other apps, and it does not take screenshots with this service.':
    'Sidekick korzysta z usługi ułatwień dostępu Androida, aby czytać tekst widoczny na ekranie, także z innych aplikacji, na przykład wiadomości, strony internetowe i e-maile, gdy zadasz pytanie w stylu „co jest na moim ekranie?” albo „streść to”. Robi to tylko wtedy, gdy o to poprosisz. Nie dotyka, nie pisze i niczego nie zmienia w innych aplikacjach, a ta usługa nie robi zrzutów ekranu.',
  'The text is read and answered on your phone by Sidekick’s on-device model. It is not sent to us or to anyone else, and Sidekick has no servers. It is kept only until you close the answer (up to 2 hours for “recent screens”; you can clear it any time). Some apps hide their text from every app that is not a screen reader; Sidekick will not see that. You can exclude apps in Settings, and switch this off any time in Android’s Accessibility settings.':
    'Tekst jest czytany i opracowywany na Twoim telefonie przez model Sidekicka. Nie jest wysyłany do nas ani do nikogo innego, a Sidekick nie ma serwerów. Jest przechowywany tylko do zamknięcia odpowiedzi (do 2 godzin dla „ostatnich ekranów”; możesz go wyczyścić w każdej chwili). Niektóre aplikacje ukrywają tekst przed każdą aplikacją, która nie jest czytnikiem ekranu; Sidekick tego nie zobaczy. Możesz wykluczyć aplikacje w Ustawieniach i w każdej chwili wyłączyć usługę w ustawieniach ułatwień dostępu Androida.',
  'This is not an accessibility tool. Android will warn that the service can “see what’s on your screen”. That is correct: it can see it, and this is the only way Sidekick uses that access.':
    'To nie jest narzędzie ułatwień dostępu. Android ostrzeże, że usługa może „widzieć, co jest na ekranie”. To prawda: może to widzieć, i tylko w ten sposób Sidekick korzysta z tego dostępu.',
  'Agree and continue': 'Zgadzam się i kontynuuję',
  'Let Sidekick remember what you see on screen?':
    'Zezwolić Sidekickowi na zapamiętywanie tego, co widzisz na ekranie?',
  'Sidekick can also remember the text you see in apps, so you can search it later (“what did Sam say about the book?”). While this is on, it reads the text of each screen you look at, not only when you ask. It keeps it on this phone, encrypted, for 7 days (you choose), skips password fields and the apps you exclude, and deletes it when you tell it to.':
    'Sidekick może też zapamiętywać tekst, który widzisz w aplikacjach, abyś mógł go później wyszukać („co Sam powiedział o książce?”). Gdy ta opcja jest włączona, czyta tekst każdego ekranu, na który patrzysz, nie tylko gdy zapytasz. Przechowuje go na tym telefonie, zaszyfrowany, przez 7 dni (Ty wybierasz), pomija pola haseł i wykluczone aplikacje i usuwa go, gdy tak powiesz.',
  'It is not included in backups or in Export everything unless you turn that on. Nothing is sent anywhere. This is off until you agree below.':
    'Nie jest uwzględniany w kopiach zapasowych ani w „Eksportuj wszystko”, chyba że to włączysz. Nic nie jest nigdzie wysyłane. Ta opcja jest wyłączona, dopóki nie zgodzisz się poniżej.',
  'Turn it on in Android': 'Włącz w Androidzie',
  'Android opens its Accessibility settings. Find Sidekick (under Downloaded apps or Installed apps), turn it on and confirm. Android will warn you; that is the warning explained on the last screen.':
    'Android otworzy swoje ustawienia ułatwień dostępu. Znajdź Sidekicka (w „Pobranych aplikacjach” lub „Zainstalowanych aplikacjach”), włącz go i potwierdź. Android Cię ostrzeże; to ostrzeżenie opisane na poprzednim ekranie.',
  'Open Android settings': 'Otwórz ustawienia Androida',
  'Reading {n} of {m}': 'Czytanie {n} z {m}',
  'Back a bit': 'Trochę wstecz',
  'Resume reading aloud': 'Wznów czytanie na głos',
  'Pause reading aloud': 'Wstrzymaj czytanie na głos',
  'Skip ahead': 'Przeskocz dalej',
  'Remember this': 'Zapamiętaj to',
  Erase: 'Wymaż',
  'There is no photo to erase from. Ask Sidekick about a photo, then tap “Brush over it”.':
    'Nie ma zdjęcia do edycji. Zapytaj Sidekicka o zdjęcie, a potem stuknij „Brush over it”.',
  '1 day': '1 dzień',
  '1 download takes about {size} on this phone. {free} is free.':
    '1 pobrany plik zajmuje na tym telefonie około {size}. Wolne jest {free}.',
  '1 memory': '1 wspomnienie',
  '1 screen kept.': 'Zachowano 1 ekran.',
  'A note needs some words.': 'Notatka musi zawierać jakiś tekst.',
  'A one-time download of {size}; you can leave the app while it runs.':
    'Jednorazowe pobieranie {size}; w trakcie możesz wyjść z aplikacji.',
  'About 1 minute left': 'Zostało około 1 minuty',
  'About {h} h {m} min left': 'Zostało około {h} godz. {m} min',
  'About {n} minutes left': 'Zostało około {n} min',
  'Action items are offered as follow-ups in Memory › To-dos; nothing is used until you approve it.':
    'Zadania są proponowane jako przypomnienia w Pamięć › Do zrobienia; nic nie jest używane, dopóki tego nie zatwierdzisz.',
  Add: 'Dodaj',
  'Add Documents': 'Dodaj Dokumenty',
  'Add Quick Settings tile': 'Dodaj kafelek do szybkich ustawień',
  'Add a time for this reminder first.': 'Najpierw dodaj godzinę do tego przypomnienia.',
  'Add an app (package name)': 'Dodaj aplikację (nazwa pakietu)',
  'Add another folder': 'Dodaj kolejny folder',
  'Add another photo folder': 'Dodaj kolejny folder ze zdjęciami',
  'Add camera photos': 'Dodaj zdjęcia z aparatu',
  'Add feed': 'Dodaj kanał',
  'Add files': 'Dodaj pliki',
  'Add files from Downloads': 'Dodaj pliki z Pobranych',
  'Add home-screen widget': 'Dodaj widżet na ekran główny',
  'Add one in Settings › Accessibility › Spoken Content › Voices.':
    'Dodaj ją w Ustawienia › Dostępność › Zawartość mówiona › Głosy.',
  'Add screenshots': 'Dodaj zrzuty ekranu',
  'Address of your Home Assistant box': 'Adres Twojego urządzenia Home Assistant',
  'Adds this routine': 'Dodaje tę rutynę',
  'Agree and download ({size} GB)': 'Zgadzam się i pobieram ({size} GB)',
  'Agreed to notes: what they say is remembered.':
    'Zgodziła się na notatki: to, co mówi, jest zapamiętywane.',
  Allow: 'Zezwól',
  'Allow exact reminder times': 'Zezwól na dokładne godziny przypomnień',
  'Allow location': 'Zezwól na lokalizację',
  'Allow only some photos': 'Zezwól tylko na niektóre zdjęcia',
  'Allow the rest': 'Zezwól na resztę',
  'Allow ticked': 'Zezwól na zaznaczone',
  'Allow {name}': 'Zezwól: {name}',
  'Allow “Sidekick memory” in the phone’s settings':
    'Zezwól na „Pamięć Sidekicka” w ustawieniach telefonu',
  Allowed: 'Dozwolone',
  'An assistant that sees and hears what you do, remembers it, and answers questions about it.':
    'Asystent, który widzi i słyszy to, co robisz, zapamiętuje to i odpowiada na pytania.',
  'An assistant you ask by voice or text. Show it a photo or tell it something, and it remembers and answers questions about it.':
    'Asystent, którego pytasz głosem lub tekstem. Pokaż mu zdjęcie albo coś opowiedz, a zapamięta to i odpowie na pytania.',
  'Anything to remember about {name}': 'Coś do zapamiętania o: {name}',
  'Apple Home is blocked for Sidekick: allow it under Settings → Privacy & Security → HomeKit.':
    'Apple Home jest zablokowane dla Sidekicka: zezwól w Ustawienia → Prywatność i bezpieczeństwo → HomeKit.',
  'Apple Home: the first time you ask, iPhone asks whether Sidekick may use your home. Commands go from this iPhone to your accessories through Apple Home and nowhere else.':
    'Apple Home: za pierwszym razem iPhone zapyta, czy Sidekick może używać Twojego domu. Polecenia trafiają z tego iPhone’a do akcesoriów przez Apple Home i nigdzie indziej.',
  Approve: 'Zatwierdź',
  'Apps that are never read': 'Aplikacje, które nigdy nie są odczytywane',
  'Ask Sidekick to draw something and it makes the picture on this phone.':
    'Poproś Sidekicka o narysowanie czegoś, a obraz powstanie na tym telefonie.',
  'Ask about this': 'Zapytaj o to',
  'Ask about, summarise or translate what is on your screen, from the tile, widget or voice':
    'Zadawaj pytania o to, co jest na ekranie, streszczaj lub tłumacz – z kafelka, widżetu lub głosem',
  'Ask “what’s on my screen?”, “summarise this” or “translate this”, pull out dates, addresses and tracking numbers, have a reply drafted, or hear a page read aloud, from the Read my screen tile, the widget or by voice, without making Sidekick your phone’s assistant. It only reads: it never taps, types or changes anything in other apps, takes no screenshots, and nothing leaves your phone.':
    'Zapytaj „co jest na moim ekranie?”, „streść to” albo „przetłumacz to”, wyciągnij daty, adresy i numery przesyłek, każ przygotować odpowiedź lub przeczytać stronę na głos – z kafelka Czytaj mój ekran, widżetu lub głosem, bez ustawiania Sidekicka jako asystenta telefonu. Tylko czyta: nigdy niczego nie dotyka, nie wpisuje ani nie zmienia w innych aplikacjach, nie robi zrzutów ekranu i nic nie opuszcza telefonu.',
  'Audio no longer kept': 'Dźwięk nie jest już przechowywany',
  Available: 'Dostępne',
  'Back 5 seconds': 'Cofnij o 5 sekund',
  'Back to moment': 'Wróć do momentu',
  'Back up now': 'Utwórz kopię teraz',
  'Backed up to Google Drive.': 'Kopia zapisana na Dysku Google.',
  'Backing up…': 'Tworzenie kopii…',
  'Backup failed; see the chat.': 'Nie udało się utworzyć kopii; zobacz czat.',
  'Being tracked': 'Śledzone',
  'Brush over what to remove, a little wider than it, then tap Erase.':
    'Zamaluj to, co chcesz usunąć, trochę szerzej, a potem dotknij Wymaż.',
  'By downloading you agree to the terms below.': 'Pobierając, zgadzasz się na poniższe warunki.',
  'Calendar permission was not given.': 'Nie udzielono zgody na kalendarz.',
  'Captions could not start.': 'Nie udało się uruchomić napisów.',
  'Checking…': 'Sprawdzanie…',
  'Choose a folder for the export…': 'Wybierz folder dla eksportu…',
  'Choose a screenshot': 'Wybierz zrzut ekranu',
  'Choose in the screen that opened, then come back.': 'Wybierz na otwartym ekranie, a potem wróć.',
  'Close captions': 'Zamknij napisy',
  'Close this tip': 'Zamknij tę wskazówkę',
  'Connected. Smart home is on.': 'Połączono. Inteligentny dom jest włączony.',
  'Contacts permission was not given.': 'Nie udzielono zgody na kontakty.',
  'Contrast: high': 'Kontrast: wysoki',
  'Contrast: normal': 'Kontrast: normalny',
  'Couldn’t keep that.': 'Nie udało się tego zachować.',
  'Couldn’t open settings.': 'Nie udało się otworzyć ustawień.',
  'Couldn’t open the calendar.': 'Nie udało się otworzyć kalendarza.',
  'Couldn’t open the photo.': 'Nie udało się otworzyć zdjęcia.',
  'Couldn’t open the picker.': 'Nie udało się otworzyć selektora.',
  'Couldn’t read that time': 'Nie udało się odczytać tej godziny',
  Delete: 'Usuń',
  'Delete all': 'Usuń wszystko',
  'Delete all screen memories': 'Usuń wszystkie wspomnienia z ekranu',
  'Delete all screen memories?': 'Usunąć wszystkie wspomnienia z ekranu?',
  'Delete memory': 'Usuń wspomnienie',
  'Delete this note': 'Usuń tę notatkę',
  'Delete this place?': 'Usunąć to miejsce?',
  'Delete this row': 'Usuń ten wiersz',
  'Delete {name}': 'Usuń: {name}',
  'Delete {name} and everything they said': 'Usuń: {name} i wszystko, co powiedział(a)',
  'Delete {name}?': 'Usunąć: {name}?',
  Dismiss: 'Odrzuć',
  'Done speaking': 'Koniec mówienia',
  'Done: if it isn’t right, undo or brush a bit wider.':
    'Gotowe: jeśli efekt nie jest dobry, cofnij lub zamaluj trochę szerzej.',
  'Download now': 'Pobierz teraz',
  'Download progress': 'Postęp pobierania',
  'Download {size} now on mobile data, or wait for Wi-Fi?':
    'Pobrać {size} teraz przez dane komórkowe czy poczekać na Wi-Fi?',
  'Downloading the picture model': 'Pobieranie modelu obrazów',
  'Downloading {name}': 'Pobieranie: {name}',
  'Due {when}': 'Termin: {when}',
  'Each chip is timed on your next question.':
    'Każdy układ zostanie zmierzony przy Twoim następnym pytaniu.',
  Edit: 'Edytuj',
  Email: 'E-mail',
  'English ⇄ {name}': 'Angielski ⇄ {name}',
  'Erase more': 'Wymaż więcej',
  'Every weekday at 8am brief me': 'W dni robocze o 8:00 zrób mi krótkie podsumowanie',
  'Everything Sidekick did for you, newest first. Nothing is kept here while you are off the record.':
    'Wszystko, co Sidekick dla Ciebie zrobił, od najnowszych. W trybie poufnym nic tu nie jest zapisywane.',
  'Everything works with no internet, even in airplane mode. Only web search goes online, and only if you turn it on.':
    'Wszystko działa bez internetu, nawet w trybie samolotowym. Online działa tylko wyszukiwanie w sieci, i tylko jeśli je włączysz.',
  'Export everything first': 'Najpierw wyeksportuj wszystko',
  '1 file could not be read and is not in it.':
    'Nie udało się odczytać 1 pliku i nie ma go w eksporcie.',
  '{n} files could not be read and are not in it.':
    'Nie udało się odczytać plików ({n}) i nie ma ich w eksporcie.',
  'Export stopped. Nothing was saved.': 'Eksport zatrzymany. Nic nie zapisano.',
  'There is not enough free storage for the export, so nothing was saved. Free some space or pick another folder, then try again.':
    'Za mało wolnego miejsca na eksport, więc nic nie zapisano. Zwolnij miejsce lub wybierz inny folder i spróbuj ponownie.',
  'The export could not be written, so nothing was saved. Try again, or pick another folder.':
    'Nie udało się zapisać eksportu, więc nic nie zapisano. Spróbuj ponownie lub wybierz inny folder.',
  'Stopping the export…': 'Zatrzymywanie eksportu…',
  'Exporting: {done} of {total} files.': 'Eksportowanie plików: {done} z {total}.',
  'Keep Sidekick open until it is done: in the background the phone may pause or end the export.':
    'Nie zamykaj Sidekicka, dopóki eksport się nie skończy: w tle telefon może go wstrzymać lub przerwać.',
  'Stop the export': 'Zatrzymaj eksport',
  'The last export was cut off because Sidekick was closed. Export again. If its folder has a file that ends in “.part”, delete that file.':
    'Ostatni eksport został przerwany, bo Sidekick został zamknięty. Wyeksportuj ponownie. Jeśli w folderze jest plik z końcówką „.part”, usuń go.',
  'Stopped. Nothing was changed.': 'Zatrzymano. Nic nie zmieniono.',
  'Saving the backup in the folder…': 'Zapisywanie kopii w folderze…',
  'Exported {n} files to “{folder}”.': 'Wyeksportowano pliki ({n}) do „{folder}”.',
  'Exported 1 file to “{folder}”.': 'Wyeksportowano 1 plik do „{folder}”.',
  'Filling it in…': 'Wypełnianie…',
  'Find Sidekick under Downloaded apps or Installed apps and switch it on. If the switch is greyed out because Sidekick was installed from a file, open Sidekick’s App info, tap the three dots and choose Allow restricted settings, then try again.':
    'Znajdź Sidekicka w Pobranych aplikacjach lub Zainstalowanych aplikacjach i włącz go. Jeśli przełącznik jest szary, bo Sidekick został zainstalowany z pliku, otwórz informacje o aplikacji Sidekick, dotknij trzech kropek, wybierz Zezwól na ustawienia z ograniczeniami i spróbuj ponownie.',
  'Follow-ups': 'Przypomnienia',
  'Forward 5 seconds': 'Do przodu o 5 sekund',
  'Full screen': 'Pełny ekran',
  'Get voice': 'Pobierz głos',
  'Getting Sidekick ready': 'Przygotowywanie Sidekicka',
  'Getting {name} speech ({mb} MB)': 'Pobieranie mowy: {name} ({mb} MB)',
  'Has not agreed to notes. With consent mode on, what they say is not kept.':
    'Nie zgodziła się na notatki. Przy włączonym trybie zgody to, co mówi, nie jest zapisywane.',
  Hide: 'Ukryj',
  'High contrast, off': 'Wysoki kontrast, wyłączony',
  'High contrast, on': 'Wysoki kontrast, włączony',
  'How Sidekick works': 'Jak działa Sidekick',
  'If one of these is a person, rename them and they go back in the list.':
    'Jeśli któryś z tych głosów to osoba, zmień jej nazwę, a wróci na listę.',
  'Include in backups and Export everything':
    'Uwzględnij w kopiach zapasowych i w Eksportuj wszystko',
  'Is this {name}?': 'Czy to {name}?',
  'It is switched on.': 'Jest włączona.',
  "It's a small AI that runs on your phone, so it isn't an expert on deep specifics and can get things wrong. Check anything important.":
    'To mała sztuczna inteligencja działająca na Twoim telefonie, więc nie jest ekspertem od szczegółów i może się mylić. Sprawdzaj wszystko, co ważne.',
  'Its limits': 'Jej ograniczenia',
  'Just freed {size} of old media.': 'Właśnie zwolniono {size} starych multimediów.',
  'Keep less so it fits': 'Zachowaj mniej, aby się zmieściło',
  'Keep screen memories for': 'Przechowuj wspomnienia z ekranu przez',
  'Keep these captions as a note': 'Zachowaj te napisy jako notatkę',
  'Kept in Notes': 'Zapisano w Notatkach',
  'Kept in Sidekick since {when}; edit it, delete it or send it to a notes app.':
    'Zapisana w Sidekicku od {when}; edytuj ją, usuń lub wyślij do aplikacji do notatek.',
  'Keyboard settings': 'Ustawienia klawiatury',
  Kind: 'Rodzaj',
  'Language packs use {size} on this phone. {free} free.':
    'Pakiety językowe zajmują na tym telefonie {size}. Wolne: {free}.',
  'Larger text': 'Większy tekst',
  'Last backup: {when}.': 'Ostatnia kopia: {when}.',
  'Last heard {when}.': 'Ostatnio słyszano: {when}.',
  'Less than a minute left': 'Zostało mniej niż minuta',
  'Listening back…': 'Odsłuchiwanie…',
  'Listening…': 'Słucham…',
  'Load more': 'Wczytaj więcej',
  'Location isn’t allowed for Sidekick yet.':
    'Lokalizacja nie jest jeszcze dozwolona dla Sidekicka.',
  'Location unknown. Allow location for Sidekick, start listening, then try again.':
    'Nieznana lokalizacja. Zezwól Sidekickowi na lokalizację, zacznij nasłuchiwać i spróbuj ponownie.',
  'Long-lived access token': 'Długoterminowy token dostępu',
  'Long-press the home screen, tap Widgets and pick Sidekick.':
    'Przytrzymaj ekran główny, dotknij Widżety i wybierz Sidekicka.',
  'Make Sidekick the phone’s assistant': 'Ustaw Sidekicka jako asystenta telefonu',
  'Make the token in Home Assistant: your profile, Security, Long-lived access tokens. The address and token are kept in this phone’s secure keystore and are not in exports or backups.':
    'Utwórz token w Home Assistant: Twój profil, Bezpieczeństwo, Długoterminowe tokeny dostępu. Adres i token są przechowywane w bezpiecznym magazynie kluczy tego telefonu i nie trafiają do eksportów ani kopii zapasowych.',
  'Memories ({n})': 'Wspomnienia ({n})',
  'Messages and notifications': 'Wiadomości i powiadomienia',
  'Music and video': 'Muzyka i wideo',
  'Name, e.g. Work': 'Nazwa, np. Praca',
  'Named automatically (they said their name).': 'Nazwana automatycznie (osoba podała swoje imię).',
  'Needs a full https:// address.': 'Wymaga pełnego adresu https://.',
  'Needs a full https:// address; not used.': 'Wymaga pełnego adresu https://; nie jest używany.',
  'Needs: {needs}': 'Wymaga: {needs}',
  'Never read, and never remembered. Starts with password managers, banks and payment, and health apps; remove any you want, add more by package name.':
    'Nigdy nie są odczytywane ani zapamiętywane. Na początku: menedżery haseł, aplikacje bankowe i płatnicze oraz zdrowotne; usuń, które chcesz, dodaj kolejne po nazwie pakietu.',
  'New name for {name}': 'Nowa nazwa dla: {name}',
  'New note': 'Nowa notatka',
  'New routine': 'Nowa rutyna',
  'News feed address': 'Adres kanału wiadomości',
  No: 'Nie',
  'No account, no cloud. Nothing you say, show or type is sent to anyone.':
    'Bez konta, bez chmury. Nic, co powiesz, pokażesz lub wpiszesz, nie jest nikomu wysyłane.',
  'No apps yet.': 'Brak aplikacji.',
  'No facts saved yet.': 'Brak zapisanych faktów.',
  'No follow-ups yet.': 'Brak przypomnień.',
  'No notes with those words.': 'Brak notatek z tymi słowami.',
  'No notes yet.': 'Brak notatek.',
  'No saved photos yet. Photos you ask about are kept here.':
    'Brak zapisanych zdjęć. Zdjęcia, o które pytasz, są przechowywane tutaj.',
  'No time': 'Brak godziny',
  'No voices yet. They appear as Sidekick hears people.':
    'Brak głosów. Pojawiają się, gdy Sidekick słyszy ludzi.',
  'None yet.': 'Jeszcze brak.',
  'Not allowed. The phone will not ask again: open its settings to allow it.':
    'Niedozwolone. Telefon nie zapyta ponownie: otwórz jego ustawienia, aby zezwolić.',
  'Not allowed. You can allow it later in Settings → Connections, or when you ask for it.':
    'Niedozwolone. Możesz zezwolić później w Ustawienia → Połączenia albo gdy o to poprosisz.',
  'Not available in this version of Sidekick.': 'Niedostępne w tej wersji Sidekicka.',
  'Not available on this phone': 'Niedostępne na tym telefonie',
  'Not backed up yet.': 'Jeszcze nie utworzono kopii.',
  'Not found.': 'Nie znaleziono.',
  'Not tracked yet': 'Jeszcze nie śledzone',
  'Notes you write here or ask Sidekick to keep.':
    'Notatki, które tu piszesz lub które Sidekick ma zachować.',
  'Nothing kept yet. Share something to Sidekick from any app, or use a button above.':
    'Nic jeszcze nie zachowano. Udostępnij coś Sidekickowi z dowolnej aplikacji lub użyj przycisku powyżej.',
  'Nothing kept.': 'Nic nie zachowano.',
  'Nothing remembered yet.': 'Jeszcze nic nie zapamiętano.',
  'Nothing remembered yet. What Sidekick sees, hears or is told to remember shows up here, by day.':
    'Jeszcze nic nie zapamiętano. To, co Sidekick widzi, słyszy lub ma zapamiętać, pojawi się tu, dzień po dniu.',
  'Nothing to allow: it opens your email app.': 'Nic do zezwolenia: otwiera aplikację pocztową.',
  'Nothing to allow: it opens your music app.': 'Nic do zezwolenia: otwiera aplikację muzyczną.',
  'Nothing to allow: the phone starts the call after you confirm.':
    'Nic do zezwolenia: telefon rozpocznie połączenie po Twoim potwierdzeniu.',
  'Nothing yet. Ask Sidekick to add an event or set an alarm and it shows here.':
    'Jeszcze nic. Poproś Sidekicka o dodanie wydarzenia lub ustawienie budzika, a pojawi się tutaj.',
  'Nothing yet. When you say e.g. “{name}, can you send the report by Friday?” it shows here.':
    'Jeszcze nic. Gdy powiesz np. „{name}, możesz wysłać raport do piątku?”, pojawi się tutaj.',
  'Notifications are off for Sidekick, so results show only in the chat.':
    'Powiadomienia są wyłączone dla Sidekicka, więc wyniki pokażą się tylko w czacie.',
  'Notifications are off for Sidekick, so this reminder will not alert you.':
    'Powiadomienia są wyłączone dla Sidekicka, więc to przypomnienie Cię nie powiadomi.',
  OK: 'OK',
  'Off by default, with its own agreement. When on, Sidekick keeps the text of what you look at, encrypted on this phone, so you can ask “what was that article I read about …?” or “what was that number?”. Passwords, codes and card numbers are never kept.':
    'Domyślnie wyłączone, z osobną zgodą. Po włączeniu Sidekick zapisuje tekst tego, na co patrzysz, zaszyfrowany na tym telefonie, abyś mógł zapytać „co to był za artykuł o …?” albo „jaki to był numer?”. Hasła, kody i numery kart nigdy nie są zapisywane.',
  'Off the record: shown here only, and can’t be kept.':
    'Poufne: widoczne tylko tutaj i nie można ich zachować.',
  'Off. Nothing is read.': 'Wyłączone. Nic nie jest odczytywane.',
  'Off: screen memories stay on this phone only. On: they go into Drive backups and exports like everything else.':
    'Wyłączone: wspomnienia z ekranu zostają tylko na tym telefonie. Włączone: trafiają do kopii na Dysku i eksportów jak wszystko inne.',
  'Off: turn on “Back up to Google Drive” in Connections.':
    'Wyłączone: włącz „Kopia na Dysku Google” w Połączeniach.',
  'Offline knowledge uses {size} on this phone. {free} free.':
    'Wiedza offline zajmuje na tym telefonie {size}. Wolne: {free}.',
  'Offline packs are not on the iPhone yet.': 'Pakietów offline nie ma jeszcze na iPhone’ie.',
  'On iPhone the speakers can’t be told apart, and captions stop when you leave this screen.':
    'Na iPhonie nie rozróżnia się mówców, a napisy zatrzymują się po opuszczeniu tego ekranu.',
  'On iPhone: {list}': 'Na iPhonie: {list}',
  'On. Sidekick reads the text on your screen only when you ask.':
    'Włączone. Sidekick czyta tekst na ekranie tylko wtedy, gdy o to poprosisz.',
  'Only kept facts are used in answers.': 'W odpowiedziach używane są tylko zachowane fakty.',
  Open: 'Otwórz',
  'Open Android’s Accessibility settings': 'Otwórz ustawienia ułatwień dostępu Androida',
  'Open full screen': 'Otwórz na pełnym ekranie',
  'Open in {app}': 'Otwórz w: {app}',
  'Open notes': 'Otwórz notatki',
  'Open phone settings': 'Otwórz ustawienia telefonu',
  'Open settings': 'Otwórz ustawienia',
  'Open storage settings': 'Otwórz ustawienia pamięci',
  'Opens a draft in your email app, with only the app version and phone model added.':
    'Otwiera szkic w aplikacji pocztowej, z dodaną tylko wersją aplikacji i modelem telefonu.',
  'Opens it in its app': 'Otwiera to w odpowiedniej aplikacji',
  'Opens the choices': 'Otwiera opcje',
  'Optional files that let Sidekick look things up without the internet, and quickly with it. Nothing is downloaded until you tap Download. They are used only on this phone.':
    'Opcjonalne pliki, dzięki którym Sidekick wyszukuje informacje bez internetu, a z internetem szybciej. Nic nie jest pobierane, dopóki nie dotkniesz Pobierz. Są używane tylko na tym telefonie.',
  'Otherwise Android may deliver reminders late.':
    'W przeciwnym razie Android może dostarczać przypomnienia z opóźnieniem.',
  'Paste the token': 'Wklej token',
  'Paste what I copied': 'Wklej skopiowane',
  Pause: 'Pauza',
  'Pause 1 hour': 'Wstrzymaj na 1 godzinę',
  'Pause 15 minutes': 'Wstrzymaj na 15 minut',
  'Pause listening here': 'Wstrzymaj nasłuchiwanie tutaj',
  'Paused. Nothing is read until you resume.':
    'Wstrzymano. Nic nie jest odczytywane, dopóki nie wznowisz.',
  'Phone assistant settings': 'Ustawienia asystenta telefonu',
  'Phone calls': 'Połączenia telefoniczne',
  'Photo no longer kept': 'Zdjęcie nie jest już przechowywane',
  'Photo. Drag over what to remove.': 'Zdjęcie. Przeciągnij palcem po tym, co chcesz usunąć.',
  'Pick a picture or a screenshot.': 'Wybierz obraz lub zrzut ekranu.',
  Play: 'Odtwórz',
  'Play the recording': 'Odtwórz nagranie',
  'Press and hold any setting to ask about it.':
    'Przytrzymaj dowolne ustawienie, aby o nie zapytać.',
  'Pull down Quick Settings, tap the pencil and drag “Ask Sidekick” in.':
    'Rozwiń szybkie ustawienia, dotknij ołówka i przeciągnij „Zapytaj Sidekicka”.',
  'Read the screen text': 'Czytaj tekst z ekranu',
  'Read them again now': 'Przeczytaj ponownie teraz',
  'Reading calendar': 'Odczytywanie kalendarza',
  'Reading contacts': 'Odczytywanie kontaktów',
  'Reading the clipboard is off. Turn it on in Settings, Connections.':
    'Odczyt schowka jest wyłączony. Włącz go w Ustawieniach, Połączenia.',
  'Recommended for this phone: {model}': 'Zalecane dla tego telefonu: {model}',
  Reject: 'Odrzuć',
  'Remember what I see on screen': 'Zapamiętuj to, co widzę na ekranie',
  "Remembering what you saw and heard, reminders, drafting messages and emails, and telling you about what's in front of you.":
    'Zapamiętywanie tego, co widziałeś i słyszałeś, przypomnienia, szkice wiadomości i e-maili oraz opisywanie tego, co masz przed sobą.',
  "Remembering what you told it and showed it, reminders, calendar events, and telling you about what's in your photos.":
    'Zapamiętywanie tego, co mu powiedziałeś i pokazałeś, przypomnienia, wydarzenia w kalendarzu i opisywanie tego, co jest na Twoich zdjęciach.',
  Remove: 'Usuń',
  'Remove file {name}': 'Usuń plik {name}',
  'Remove folder {name}': 'Usuń folder {name}',
  'Remove from this phone': 'Usuń z tego telefonu',
  'Remove photo folder {name}': 'Usuń folder ze zdjęciami {name}',
  Rename: 'Zmień nazwę',
  'Rename {name}': 'Zmień nazwę: {name}',
  Resume: 'Wznów',
  Routine: 'Rutyna',
  'Runs on your phone, with no account and no tracking.':
    'Działa na Twoim telefonie, bez konta i bez śledzenia.',
  'Save and check': 'Zapisz i sprawdź',
  'Save notes': 'Zapisz notatki',
  'Save wake word': 'Zapisz słowo aktywujące',
  'Saved (type to replace)': 'Zapisano (wpisz, aby zastąpić)',
  'Saved.': 'Zapisano.',
  'Say it': 'Powiedz',
  'Say “remember that…” to save a fact.': 'Powiedz „zapamiętaj, że…”, aby zapisać fakt.',
  'Say “this is home” where you are to name a place.':
    'Powiedz „to jest dom” tam, gdzie jesteś, aby nazwać miejsce.',
  'Says it again': 'Mówi to jeszcze raz',
  'Screen memory': 'Pamięć ekranu',
  'SearXNG server address': 'Adres serwera SearXNG',
  'Search notes': 'Szukaj w notatkach',
  'Send feedback': 'Wyślij opinię',
  Show: 'Pokaż',
  'Show more': 'Pokaż więcej',
  'Showing what the microphone hears. Switch to what the phone plays':
    'Pokazuje to, co słyszy mikrofon. Przełącz na dźwięk odtwarzany przez telefon',
  'Showing what the phone plays. Switch to the microphone':
    'Pokazuje dźwięk odtwarzany przez telefon. Przełącz na mikrofon',
  'Sidekick doesn’t know your voice yet; it learns it from your next spoken questions.':
    'Sidekick nie zna jeszcze Twojego głosu; nauczy się go z Twoich kolejnych pytań mówionych.',
  'Sidekick hit a problem on this screen. Nothing you saved is lost.':
    'Sidekick napotkał problem na tym ekranie. Nic, co zapisano, nie zostało utracone.',
  'Sidekick is locked': 'Sidekick jest zablokowany',
  'Sidekick is ready: choose above, then it opens.':
    'Sidekick jest gotowy: wybierz powyżej, a się otworzy.',
  'Sidekick is your phone’s assistant.': 'Sidekick jest asystentem Twojego telefonu.',
  'Sidekick needs {size} more free space on this phone.':
    'Sidekick potrzebuje jeszcze {size} wolnego miejsca na tym telefonie.',
  'Sidekick uses {used} · {free} free on the phone':
    'Sidekick zajmuje {used} · wolne na telefonie: {free}',
  'Smaller text': 'Mniejszy tekst',
  Someone: 'Ktoś',
  'Something to keep': 'Coś do zachowania',
  'Something went wrong': 'Coś poszło nie tak',
  'Source: microphone': 'Źródło: mikrofon',
  'Source: phone audio': 'Źródło: dźwięk z telefonu',
  'Speak English': 'Mów po angielsku',
  'Speak {name}': 'Mów w języku: {name}',
  Start: 'Start',
  'Start again from the suggested list': 'Zacznij od nowa od proponowanej listy',
  'Start subtitles': 'Uruchom napisy',
  'Start with when: "Every day at 6pm …", "Whenever Sam messages me, …" or "When a notification about my parcel arrives, …".':
    'Zacznij od tego, kiedy: „Codziennie o 18 …”, „Gdy Sam do mnie napisze, …” lub „Gdy przyjdzie powiadomienie o mojej paczce, …”.',
  'Starting…': 'Uruchamianie…',
  'Stop excluding {app}': 'Przestań wykluczać: {app}',
  'Stop subtitles': 'Zatrzymaj napisy',
  'Stop the recording': 'Zatrzymaj nagranie',
  'Storage used by kind': 'Użycie pamięci według rodzaju',
  'Subtitles are off.': 'Napisy są wyłączone.',
  'Subtitles could not start. Tap Start to try again.':
    'Nie udało się uruchomić napisów. Dotknij Start, aby spróbować ponownie.',
  'Suggested (approve, edit or dismiss)': 'Propozycje (zatwierdź, edytuj lub odrzuć)',
  'Suggested from what you said (only used once you approve)':
    'Zaproponowano na podstawie Twoich słów (używane dopiero po zatwierdzeniu)',
  'Suggested {kind}': 'Propozycja: {kind}',
  'Switch lights, heating and other devices by asking, through Apple Home on this iPhone, or through your own Home Assistant box on your Wi-Fi (the box is used when you enter one).':
    'Steruj światłem, ogrzewaniem i innymi urządzeniami na polecenie – przez Apple Home na tym iPhonie lub przez własne urządzenie Home Assistant w Twojej sieci Wi-Fi (urządzenie jest używane, gdy je podasz).',
  'Switch lights, heating and other devices by asking, through your own Home Assistant box on your Wi-Fi.':
    'Steruj światłem, ogrzewaniem i innymi urządzeniami na polecenie – przez własne urządzenie Home Assistant w Twojej sieci Wi-Fi.',
  'Switch on “Sidekick voice typing” in the list that opens.':
    'Włącz „Pisanie głosowe Sidekicka” na otwartej liście.',
  'Take back in phone settings': 'Cofnij w ustawieniach telefonu',
  'Tap one to add it.': 'Dotknij jednej, aby ją dodać.',
  'That is not an address. Use the one you open Home Assistant with in your browser.':
    'To nie jest adres. Użyj tego, pod którym otwierasz Home Assistant w przeglądarce.',
  'The address and token were removed from this phone.':
    'Adres i token zostały usunięte z tego telefonu.',
  'The lines were deleted.': 'Wiersze zostały usunięte.',
  'The passphrase could not be kept on this phone.':
    'Nie udało się zachować hasła na tym telefonie.',
  'The picture model is on this phone ({size} GB).':
    'Model obrazów jest na tym telefonie ({size} GB).',
  'The wake word can\'t be empty. Keeping "{word}".':
    'Słowo aktywujące nie może być puste. Zostaje „{word}”.',
  'The {name} voice isn’t downloaded, so it can’t be spoken offline. Translations are still shown.':
    'Głos „{name}” nie jest pobrany, więc nie można go odtwarzać offline. Tłumaczenia są nadal wyświetlane.',
  'There is nothing copied.': 'Nic nie skopiowano.',
  'They do not fit.': 'Nie mieszczą się.',
  'Things they say about themselves (“I live in Leeds”) are suggested here.':
    'To, co osoba mówi o sobie („mieszkam w Leeds”), jest tu proponowane.',
  'Things you share, copy, pick as a screenshot or say are kept on this phone. Ask about them in the chat. Dates in them can become reminders you approve here.':
    'To, co udostępniasz, kopiujesz, wybierasz jako zrzut ekranu lub mówisz, jest przechowywane na tym telefonie. Pytaj o to na czacie. Daty w tych treściach mogą stać się przypomnieniami, które tu zatwierdzasz.',
  'This can’t be undone.': 'Tej operacji nie można cofnąć.',
  'This iPhone can’t hear {name} offline. You can still speak; your words are shown and spoken in {name}.':
    'Ten iPhone nie rozumie języka „{name}” offline. Nadal możesz mówić; Twoje słowa są wyświetlane i odczytywane w języku „{name}”.',
  'This note was deleted.': 'Ta notatka została usunięta.',
  'This person was deleted.': 'Ta osoba została usunięta.',
  'This phone': 'Ten telefon',
  'This phone has no {name} voice, so translations are shown but not spoken.':
    'Ten telefon nie ma głosu dla języka „{name}”, więc tłumaczenia są wyświetlane, ale nie odczytywane.',
  'Tick what you want. The phone asks about each one only when you tap Allow. Anything else asks the first time you need it. Every time Sidekick uses another app, a card asks first; you can change that in Settings.':
    'Zaznacz, czego chcesz. Telefon pyta o każdą pozycję dopiero po dotknięciu Zezwól. Pozostałe pytają przy pierwszej potrzebie. Za każdym razem, gdy Sidekick używa innej aplikacji, najpierw pyta karta; możesz to zmienić w Ustawieniach.',
  Title: 'Tytuł',
  'To hear {name}, Sidekick needs a {mb} MB download once (then it works offline). You can still speak; they can reply after it is in.':
    'Aby rozumieć język „{name}”, Sidekick potrzebuje jednorazowego pobrania {mb} MB (potem działa offline). Nadal możesz mówić; rozmówca odpowie, gdy pobieranie się skończy.',
  'To-dos and reminders': 'Zadania i przypomnienia',
  'Together your choices use about {total} in the long run (anything kept for ever counted for a year); {room} is free for them.':
    'Twoje wybory razem zajmą w dłuższym czasie około {total} (to, co przechowywane na zawsze, liczy się jako rok); wolne jest {room}.',
  'Translating text needs nothing: Sidekick does it itself. Interpreting a conversation needs a speech model for the other person’s language. Languages that share a model are one download, and the phone’s own voice for a language is installed separately.':
    'Tłumaczenie tekstu niczego nie wymaga: Sidekick robi to sam. Tłumaczenie rozmowy wymaga modelu mowy dla języka rozmówcy. Języki o wspólnym modelu to jedno pobranie, a własny głos telefonu dla danego języka instaluje się osobno.',
  'Translating…': 'Tłumaczenie…',
  'Turn an app off and Sidekick never reads, keeps or summarises its notifications, and cannot reply to or clear them. Notifications an app marks as private on the lock screen, and authenticator and password apps, are left alone. Apps appear here after they first post a notification.':
    'Wyłącz aplikację, a Sidekick nigdy nie będzie czytać, zapisywać ani streszczać jej powiadomień ani na nie odpowiadać czy je usuwać. Powiadomienia oznaczone przez aplikację jako prywatne na ekranie blokady oraz aplikacje uwierzytelniające i do haseł są pomijane. Aplikacje pojawiają się tu po wysłaniu pierwszego powiadomienia.',
  'Turn on': 'Włącz',
  'Turn on voice typing keyboard': 'Włącz klawiaturę do pisania głosowego',
  'Type {word} to confirm': 'Wpisz {word}, aby potwierdzić',
  Undo: 'Cofnij',
  Unlock: 'Odblokuj',
  'Up to {n} feeds.': 'Maksymalnie kanałów: {n}.',
  'Use all Recommended values': 'Użyj wszystkich zalecanych wartości',
  'Use contact {name}': 'Użyj kontaktu {name}',
  'Use {name}': 'Użyj: {name}',
  'Version {v}': 'Wersja {v}',
  'Video position': 'Pozycja filmu',
  'Wait for Wi-Fi': 'Poczekaj na Wi-Fi',
  'Waiting for Wi-Fi…': 'Oczekiwanie na Wi-Fi…',
  'Waiting for an internet connection…': 'Oczekiwanie na połączenie z internetem…',
  'Waiting for sound…': 'Oczekiwanie na dźwięk…',
  'Waiting for you to turn it on in Android’s Accessibility settings.':
    'Czekam, aż włączysz to w ustawieniach ułatwień dostępu Androida.',
  'Wake word set to "{word}".': 'Słowo aktywujące ustawione na „{word}”.',
  What: 'Co',
  'What Sidekick does': 'Co robi Sidekick',
  'What is sent: your command, or a request for your device list, with the access token, to the address below and nowhere else. Nothing goes to any cloud. Unlocking a door, disarming an alarm or opening a garage always asks you to confirm first.':
    'Co jest wysyłane: Twoje polecenie lub prośba o listę urządzeń, wraz z tokenem dostępu, na adres poniżej i nigdzie indziej. Nic nie trafia do żadnej chmury. Odblokowanie drzwi, wyłączenie alarmu czy otwarcie garażu zawsze najpierw wymaga Twojego potwierdzenia.',
  "What it's good at": 'W czym jest dobry',
  'What should Sidekick be able to use?': 'Z czego ma móc korzystać Sidekick?',
  'What the camera saw': 'Co zobaczył aparat',
  'When, e.g. “next Tuesday at 3” (optional)': 'Kiedy, np. „w przyszły wtorek o 15” (opcjonalnie)',
  'While it is on, Android shows a notice that the service can see what is on your screen, and Sidekick shows a notification with a Pause button. Some apps hide their text from every app that is not a screen reader; Sidekick cannot read those.':
    'Gdy jest włączone, Android pokazuje komunikat, że usługa widzi to, co jest na ekranie, a Sidekick pokazuje powiadomienie z przyciskiem Pauza. Niektóre aplikacje ukrywają swój tekst przed każdą aplikacją, która nie jest czytnikiem ekranu; Sidekick ich nie odczyta.',
  'Wikipedia text is CC BY-SA 4.0; news headlines from GDELT (gdeltproject.org) link to the publisher.':
    'Tekst Wikipedii jest na licencji CC BY-SA 4.0; nagłówki wiadomości z GDELT (gdeltproject.org) prowadzą do wydawcy.',
  'Working out time left…': 'Obliczanie pozostałego czasu…',
  'Works offline': 'Działa offline',
  'Write a note': 'Napisz notatkę',
  'Write something to keep': 'Napisz coś do zachowania',
  Yes: 'Tak',
  You: 'Ty',
  'You are off the record, so nothing can be kept right now.':
    'Jesteś w trybie poufnym, więc teraz nic nie można zachować.',
  'Your data stays on your phone': 'Twoje dane zostają na telefonie',
  'Your iPhone has its own on-device speech and voices. Translating text needs nothing to download. Add a language’s dictation under Settings → General → Keyboard → Dictation and its voice under Accessibility → Spoken Content.':
    'Twój iPhone ma własne rozpoznawanie mowy i głosy na urządzeniu. Tłumaczenie tekstu nie wymaga pobierania. Dodaj dyktowanie danego języka w Ustawienia → Ogólne → Klawiatura → Dyktowanie, a jego głos w Dostępność → Zawartość mówiona.',
  'Your phone blocks this (Advanced Protection or a restriction), so it cannot be turned on.':
    'Telefon to blokuje (Zaawansowana ochrona lub ograniczenie), więc nie można tego włączyć.',
  'Your places': 'Twoje miejsca',
  'Your routines ({n} of {max})': 'Twoje rutyny ({n} z {max})',
  'agreed to notes': 'zgoda na notatki',
  'build {n}': 'kompilacja {n}',
  'call someone after you confirm on a card': 'zadzwonić do kogoś po potwierdzeniu na karcie',
  'failed.': 'nie powiodło się.',
  'failed:': 'nie powiodło się:',
  fast: 'szybki',
  'find a number or email when you say a name': 'znaleźć numer lub e-mail, gdy podasz imię',
  'find and show photos when you ask': 'znaleźć i pokazać zdjęcia na Twoją prośbę',
  'last ran {when}': 'ostatnio uruchomiona {when}',
  medium: 'średni',
  'not available': 'niedostępne',
  paused: 'wstrzymana',
  photo: 'zdjęcie',
  'play songs and videos in your music apps':
    'odtwarzać utwory i filmy w Twoich aplikacjach muzycznych',
  'read what you missed and answer messages after you confirm; show reminders':
    'przeczytać to, co przegapiłeś, odpowiadać na wiadomości po potwierdzeniu i pokazywać przypomnienia',
  'say where you are and what is near': 'powiedzieć, gdzie jesteś i co jest w pobliżu',
  selected: 'wybrane',
  slower: 'wolniejszy',
  'tell you what is coming up and add events after you confirm':
    'powiedzieć, co się zbliża, i dodawać wydarzenia po potwierdzeniu',
  to: 'do',
  'write an email in your email app, ready for you to send':
    'napisać e-mail w aplikacji pocztowej, gotowy do wysłania',
  '{name} is forgotten. This can’t be undone.':
    '{name} zostanie zapomniane. Tej operacji nie można cofnąć.',
  '{notes} notes, {files} passages read, {events} events, {notifications} notifications kept.':
    'Notatki: {notes}, odczytane fragmenty: {files}, wydarzenia: {events}, zachowane powiadomienia: {notifications}.',
  '{n} days': '{n} dni',
  '{n} downloads take about {size} on this phone. {free} is free.':
    'Pobrane pliki ({n}) zajmują na tym telefonie około {size}. Wolne jest {free}.',
  '{n} kept screens will be deleted from this phone. This can’t be undone.':
    'Zachowane ekrany ({n}) zostaną usunięte z tego telefonu. Tej operacji nie można cofnąć.',
  '1 kept screen will be deleted from this phone. This can’t be undone.':
    '1 zachowany ekran zostanie usunięty z tego telefonu. Tej operacji nie można cofnąć.',
  '{n} lines': 'wiersze: {n}',
  '1 line': '1 wiersz',
  '{n} memories': 'Wspomnienia: {n}',
  '{n} passages read.': 'Odczytane fragmenty: {n}.',
  '1 passage read.': 'Odczytano 1 fragment.',
  '{n} positions kept.': 'Zachowane pozycje: {n}.',
  '1 position kept.': 'Zachowano 1 pozycję.',
  '{n} screens kept.': 'Zachowane ekrany: {n}.',
  '{phone} · {speed} for AI': '{phone} · {speed} dla AI',
  '"{word}" can\'t be used as a wake word (unsupported letters). Keeping "{kept}".':
    '„{word}” nie może być słowem aktywującym (nieobsługiwane litery). Zostaje „{kept}”.',
  'App password': 'Hasło aplikacji',
  'Ask Sidekick to read your newest mail, find a message, or write a draft, using your own mailbox.':
    'Poproś Sidekicka, by przeczytał twoją najnowszą pocztę, znalazł wiadomość lub napisał szkic, korzystając z twojej skrzynki.',
  'Connected. Mail is on: ask about your mail in the chat.':
    'Połączono. Poczta jest włączona: pytaj o pocztę w czacie.',
  'Incoming mail server (IMAP)': 'Serwer poczty przychodzącej (IMAP)',
  'Mail works on Android only for now: this phone cannot connect a mailbox.':
    'Poczta działa na razie tylko na Androidzie: ten telefon nie może połączyć skrzynki.',
  'Outgoing mail server (SMTP), if different': 'Serwer poczty wychodzącej (SMTP), jeśli inny',
  'Paste the app password': 'Wklej hasło aplikacji',
  'Sidekick connects to the servers you type below and to nothing else, always encrypted, and only while you ask. Your mail is read on this phone and is not kept; the password stays in the secure keystore, not in exports or backups. Nothing is sent or saved to your mailbox until you tap Send or Save to Drafts on the card showing the mail.':
    'Sidekick łączy się tylko z serwerami wpisanymi poniżej, zawsze szyfrowanym połączeniem i tylko wtedy, gdy o to poprosisz. Poczta jest czytana na tym telefonie i nie jest zapisywana; hasło zostaje w bezpiecznym magazynie kluczy, nie w eksportach ani kopiach. Nic nie jest wysyłane ani zapisywane w skrzynce, dopóki nie dotkniesz Wyślij lub Zapisz w szkicach na karcie z pocztą.',
  'The mail settings and password were removed from this phone.':
    'Ustawienia poczty i hasło zostały usunięte z tego telefonu.',
  'Use an app password made in your mail account’s security page, not your main password. Port 993 (SSL/TLS) is used for incoming mail unless you add another, such as imap.example.org:993; outgoing uses 465, or add :587 for STARTTLS.':
    'Użyj hasła aplikacji utworzonego na stronie zabezpieczeń konta pocztowego, a nie hasła głównego. Dla poczty przychodzącej używany jest port 993 (SSL/TLS), chyba że dodasz inny, np. imap.example.org:993; wychodząca używa 465, albo dodaj :587 dla STARTTLS.',
  'User name': 'Nazwa użytkownika',
  'your email address': 'twój adres e-mail',
  '(auto)': '(automatycznie)',
  '1 file': '1 plik',
  '1 hour': '1 godzina',
  '1 message is waiting its turn.': '1 wiadomość czeka na swoją kolej.',
  '1 message, up to the latest.': '1 wiadomość, do najnowszej.',
  '1 minute': '1 minuta',
  '1 minute ago': '1 minutę temu',
  '1 photo': '1 zdjęcie',
  'A document, spreadsheet, picture, recording, video or any file to ask about':
    'Dokument, arkusz, obraz, nagranie, wideo lub dowolny plik, o który chcesz zapytać',
  'A message can carry up to {n} photos and files.':
    'Wiadomość może zawierać do {n} zdjęć i plików.',
  'About “{subject}”': 'O „{subject}”',
  'Adding in {n} s': 'Dodawanie za {n} s',
  'Saving in {n} s': 'Zapisywanie za {n} s',
  'Allow the camera to capture.': 'Zezwól aparatowi na robienie zdjęć.',
  'Answer ready': 'Odpowiedź gotowa',
  'Answer: {text}': 'Odpowiedź: {text}',
  'Answered in {n} s': 'Odpowiedź w {n} s',
  'As a PDF': 'Jako PDF',
  'As text': 'Jako tekst',
  'Ask anything, or tap the camera.': 'Zapytaj o cokolwiek albo dotknij aparatu.',
  'Asked Sidekick': 'Zapytano Sidekick',
  'Asking about the part you picked': 'Pytanie o wybrany fragment',
  'Asking about the shared picture': 'Pytanie o udostępniony obraz',
  'Asking about your screen': 'Pytanie o twój ekran',
  'Asking about your screen (text only)': 'Pytanie o twój ekran (tylko tekst)',
  'At {time}': 'Od {time}',
  'Attached: {name}': 'Załączono: {name}',
  'Back camera': 'Tylny aparat',
  Call: 'Zadzwoń',
  'Calling in {n} s': 'Dzwonienie za {n} s',
  'Camera memory is off': 'Pamięć aparatu jest wyłączona',
  'Camera permission is needed.': 'Potrzebne jest uprawnienie do aparatu.',
  Cancelled: 'Anulowano',
  'Captured · keep holding to add a voice note':
    'Zrobiono · przytrzymaj, aby dodać notatkę głosową',
  Copied: 'Skopiowano',
  Copy: 'Kopiuj',
  "Couldn't connect. Check your internet and try again.":
    'Nie udało się połączyć. Sprawdź internet i spróbuj ponownie.',
  "Couldn't cut that part out.": 'Nie udało się wyciąć tego fragmentu.',
  "Couldn't hear you. {reason}": 'Nie usłyszałem cię. {reason}',
  "Couldn't keep that.": 'Nie udało się tego zachować.',
  "Couldn't open the file picker.": 'Nie udało się otworzyć wyboru plików.',
  "Couldn't read the screen (the app on screen may block it, or Read the screen text is off in Settings).":
    'Nie udało się odczytać ekranu (aplikacja na ekranie może to blokować albo „Czytaj tekst z ekranu” jest wyłączone w Ustawieniach).',
  "Couldn't save the sheet.": 'Nie udało się zapisać arkusza.',
  "Couldn't save. {reason}": 'Nie udało się zapisać. {reason}',
  "Couldn't start listening. {reason}": 'Nie udało się rozpocząć słuchania. {reason}',
  "Couldn't start the live camera.": 'Nie udało się uruchomić kamery na żywo.',
  "Couldn't take the photo. {reason}": 'Nie udało się zrobić zdjęcia. {reason}',
  "Couldn't take the video. {reason}": 'Nie udało się nagrać wideo. {reason}',
  'Delete this exchange?': 'Usunąć tę wymianę?',
  'Delete this moment?': 'Usunąć ten moment?',
  'Deleted that moment.': 'Usunięto ten moment.',
  'Deleted. The chat’s summary is being written again without it.':
    'Usunięto. Podsumowanie czatu jest pisane od nowa bez tego.',
  'Deleted. The chat’s summary was cleared, as it could have held it.':
    'Usunięto. Podsumowanie czatu wyczyszczono, bo mogło to zawierać.',
  "Didn't work": 'Nie udało się',
  Document: 'Dokument',
  'E-book': 'E-book',
  'Earlier conversation': 'Wcześniejsza rozmowa',
  Editing: 'Edycja',
  'Editing a queued message: it waits until you send.':
    'Edytujesz wiadomość w kolejce: czeka, aż ją wyślesz.',
  'Editing your last question: sending replaces it and its answer.':
    'Edytujesz ostatnie pytanie: wysłanie zastąpi je i odpowiedź na nie.',
  'Email it': 'Wyślij e-mailem',
  File: 'Plik',
  'File {i} of {n}: {status}': 'Plik {i} z {n}: {status}',
  'From earlier in this chat, {day}: {quote}. Go to it':
    'Wcześniej w tym czacie, {day}: {quote}. Przejdź tam',
  'From your memory · {label}': 'Z twojej pamięci · {label}',
  'Front camera': 'Przedni aparat',
  'Getting ready, sends by itself': 'Przygotowywanie, wyśle się samo',
  'Getting ready…': 'Przygotowywanie…',
  'Getting ready, about {n} s…': 'Przygotowywanie, około {n} s…',
  'Thinking…': 'Myślę…',
  'Loading the model…': 'Wczytywanie modelu…',
  'Loading model…': 'Wczytywanie modelu…',
  'Testing {chip} (first run only)…': 'Testowanie {chip} (tylko przy pierwszym uruchomieniu)…',
  'How can I help?': 'W czym mogę pomóc?',
  'I couldn’t make the file.': 'Nie udało mi się utworzyć pliku.',
  'I couldn’t read that to answer. Try sending it again.':
    'Nie udało mi się tego odczytać, żeby odpowiedzieć. Spróbuj wysłać ponownie.',
  "I didn't catch that.": 'Nie zrozumiałem.',
  "I stopped to listen, but didn't catch what you said. Please say it again.":
    'Przerwałem, żeby słuchać, ale nie zrozumiałem, co powiedziałeś. Powtórz, proszę.',
  'Instructions only: nothing around you is transcribed; say “Sidekick …” or hold the mic.':
    'Tylko polecenia: nic wokół ciebie nie jest transkrybowane; powiedz „Sidekick …” albo przytrzymaj mikrofon.',
  'Interrupted — check before trying again.': 'Przerwano — sprawdź, zanim spróbujesz ponownie.',
  'It waits until this answer is finished': 'Poczeka, aż ta odpowiedź się skończy',
  'Keep it': 'Zachowaj',
  'Let go to send, slide away to keep': 'Puść, aby wysłać, przesuń, aby zachować',
  'Let go when done': 'Puść, gdy skończysz',
  'Listen is on with Instructions only: I wait for {wake} and nothing else around you is written down or kept. {ask}':
    'Słuchanie jest włączone tylko dla poleceń: czekam na {wake}, a nic innego wokół ciebie nie jest zapisywane ani zachowywane. {ask}',
  'Listen is on: I write down what is said around you and keep it, with short notes of each conversation, in Memory (the menu at the top left). {ask} Anything else you say is kept, not answered.':
    'Słuchanie jest włączone: zapisuję i zachowuję to, co mówi się wokół ciebie, wraz z krótkimi notatkami o każdej rozmowie, w Pamięci (menu w lewym górnym rogu). {ask} Wszystko inne, co powiesz, jest zachowywane, ale bez odpowiedzi.',
  'Listen is on: what is said around you is shown here as it is heard, but not kept. {ask} Anything else you say is not answered.':
    'Słuchanie jest włączone: to, co mówi się wokół ciebie, pojawia się tu na bieżąco, ale nie jest zachowywane. {ask} Na wszystko inne, co powiesz, nie odpowiadam.',
  'Listening paused. Tap to resume.': 'Słuchanie wstrzymane. Dotknij, aby wznowić.',
  'Listening {time}': 'Słuchanie {time}',
  'Listening, tap when done': 'Słucham, dotknij, gdy skończysz',
  'Listening. {hint}': 'Słucham. {hint}',
  'Long-press to select text': 'Przytrzymaj, aby zaznaczyć tekst',
  'Look it up online': 'Wyszukaj w internecie',
  'Microphone permission is needed.': 'Potrzebne jest uprawnienie do mikrofonu.',
  'New conversation, {gap}': 'Nowa rozmowa, {gap}',
  Next: 'Następna',
  'No screenshot to save (the app on screen may block them).':
    'Brak zrzutu ekranu do zapisania (aplikacja na ekranie może je blokować).',
  'Not keeping video: storage is low. {cam}': 'Wideo nie jest zachowywane: mało miejsca. {cam}',
  'Nothing heard yet.': 'Jeszcze nic nie usłyszano.',
  'Nothing you say here is saved.': 'Nic, co tu powiesz, nie jest zapisywane.',
  Notification: 'Powiadomienie',
  'Off the record: nothing is saved. Leave it to save photos.':
    'Poufne: nic nie jest zapisywane. Wyjdź z tego trybu, aby zapisywać zdjęcia.',
  Offline: 'Offline',
  'Offline · no internet': 'Offline · brak internetu',
  'Offline: answers come only from this phone. Tap to allow online lookup.':
    'Offline: odpowiedzi pochodzą tylko z tego telefonu. Dotknij, aby zezwolić na wyszukiwanie online.',
  'Offline: no internet. Answers come only from this phone.':
    'Offline: brak internetu. Odpowiedzi pochodzą tylko z tego telefonu.',
  'One-time setup': 'Jednorazowa konfiguracja',
  Online: 'Online',
  'Online: questions may be looked up on Wikipedia and DuckDuckGo. Tap to go offline.':
    'Online: pytania mogą być wyszukiwane w Wikipedii i DuckDuckGo. Dotknij, aby przejść do trybu offline.',
  'Only hear what I say to Sidekick': 'Słuchaj tylko tego, co mówię do Sidekicka',
  'Open saved facts': 'Otwórz zapisane fakty',
  'Open {title}': 'Otwórz {title}',
  'Opening the browser…': 'Otwieranie przeglądarki…',
  'Opening the file…': 'Otwieranie pliku…',
  'Opens in your browser': 'Otwiera się w przeglądarce',
  'Opens your email app with a draft saying the reason and what was asked for. You can change it before sending; the picture isn’t attached. Reports help make the picture tool safer.':
    'Otwiera aplikację pocztową z wersją roboczą zawierającą powód i treść prośby. Możesz ją zmienić przed wysłaniem; obraz nie jest załączony. Zgłoszenia pomagają uczynić narzędzie do obrazów bezpieczniejszym.',
  PDF: 'PDF',
  'PDF · {name}': 'PDF · {name}',
  'Pause when done': 'Zrób pauzę, gdy skończysz',
  'Paused while the phone is locked': 'Wstrzymane, gdy telefon jest zablokowany',
  'Paused. {cam} is not filming': 'Wstrzymano. {cam} nie nagrywa',
  'Person {n}': 'Osoba {n}',
  'Photo {name}': 'Zdjęcie {name}',
  Picture: 'Obraz',
  'Picture Sidekick drew': 'Obraz narysowany przez Sidekicka',
  'Picture from {time}': 'Obraz z {time}',
  'Play video {name}': 'Odtwórz wideo {name}',
  'Play video {name}, {length}': 'Odtwórz wideo {name}, {length}',
  Queued: 'W kolejce',
  'Reading the recording': 'Czytanie nagrania',
  'Reading the screen…': 'Odczytywanie ekranu…',
  'Reading the video': 'Czytanie wideo',
  'Reading {name}…': 'Czytanie: {name}…',
  'Reading {name}… {pct}%': 'Czytanie: {name}… {pct}%',
  'Reading… {pct}%': 'Czytanie… {pct}%',
  Recording: 'Nagranie',
  'Recording · {name}': 'Nagranie · {name}',
  'Remove {label}': 'Usuń: {label}',
  'Report this picture': 'Zgłoś ten obraz',
  'Routine: {name}': 'Rutyna: {name}',
  'Saved photo': 'Zapisano zdjęcie',
  'Saved photo with note: “{note}”': 'Zapisano zdjęcie z notatką: „{note}”',
  'Saved screenshot': 'Zapisano zrzut ekranu',
  'Scheduling in {n} s': 'Planowanie za {n} s',
  Screen: 'Ekran',
  'Search with Google Lens': 'Szukaj w Google Lens',
  'Selected text · {text}': 'Zaznaczony tekst · {text}',
  'Send now': 'Wyślij teraz',
  'Send the report?': 'Wysłać zgłoszenie?',
  'Sending in {n} s': 'Wysyłanie za {n} s',
  'Share as PDF': 'Udostępnij jako PDF',
  'Share as a Word file': 'Udostępnij jako plik Word',
  'Share chat from here': 'Udostępnij czat od tego miejsca',
  'Share the PDF anyway': 'Udostępnij mimo to PDF',
  'Share {name}': 'Udostępnij {name}',
  'Shared to Sidekick. Keep it to ask about later?':
    'Udostępniono Sidekickowi. Zachować, żeby zapytać o to później?',
  'Show what is heard, here': 'Pokaż tutaj to, co słychać',
  'Show {n} more': 'Pokaż jeszcze {n}',
  'Shows what was said before': 'Pokazuje, co zostało powiedziane wcześniej',
  "Sidekick couldn't read or save that just now. Try again.":
    'Sidekick nie mógł tego teraz odczytać ani zapisać. Spróbuj ponownie.',
  'Sidekick downloads its AI once ({size}, best on Wi-Fi), then runs on this phone.':
    'Sidekick pobiera swoją SI jednorazowo ({size}, najlepiej przez Wi-Fi), a potem działa na tym telefonie.',
  'Sidekick needs your permission for that. You can allow it in Settings.':
    'Sidekick potrzebuje na to twojej zgody. Możesz ją nadać w Ustawieniach.',
  Slides: 'Slajdy',
  'Slowed down to save battery': 'Zwolniono, aby oszczędzać baterię',
  'Slowed down: the phone is short of memory': 'Zwolniono: telefonowi brakuje pamięci',
  'Slowed down: the phone is warm': 'Zwolniono: telefon jest ciepły',
  'Some letters here can’t be shown in a PDF made on the phone (they would show as “?”). A Word file keeps every script.':
    'Niektórych liter nie da się pokazać w pliku PDF utworzonym na telefonie (pojawiłyby się jako „?”). Plik Word zachowuje każde pismo.',
  'Something went wrong answering that. Try again.':
    'Coś poszło nie tak podczas odpowiadania. Spróbuj ponownie.',
  'Something went wrong. Try again.': 'Coś poszło nie tak. Spróbuj ponownie.',
  'A file Sidekick needs arrived damaged or changed, so it was deleted. Try again, on Wi-Fi if you can.':
    'Plik potrzebny Sidekickowi dotarł uszkodzony lub zmieniony, więc został usunięty. Spróbuj ponownie, najlepiej przez Wi-Fi.',
  'Sorry, looking at the picture took too long on this phone, so I stopped. Please try again, or ask about the text in it.':
    'Przepraszam, oglądanie obrazu trwało na tym telefonie zbyt długo, więc przerwałem. Spróbuj ponownie albo zapytaj o tekst na obrazie.',
  'Sorry, that took too long on this phone, so I stopped. Please try again.':
    'Przepraszam, to trwało na tym telefonie zbyt długo, więc przerwałem. Spróbuj ponownie.',
  'Sources · {n}': 'Źródła · {n}',
  Spreadsheet: 'Arkusz',
  'Stopped.': 'Zatrzymano.',
  'Stops listening and asks what you said': 'Kończy słuchanie i zadaje to, co powiedziałeś',
  'Stops listening and sends what you said': 'Kończy słuchanie i wysyła to, co powiedziałeś',
  'Stops listening and sends what you said. It waits until this answer is finished.':
    'Kończy słuchanie i wysyła to, co powiedziałeś. Poczeka, aż ta odpowiedź się skończy.',
  'Stops listening. Your words stay in the box to edit or send.':
    'Kończy słuchanie. Twoje słowa zostają w polu, do edycji lub wysłania.',
  'Stops the answer being written': 'Zatrzymuje pisanie odpowiedzi',
  'Subject: {subject}': 'Temat: {subject}',
  Talk: 'Mów',
  'Tap Send when done': 'Dotknij Wyślij, gdy skończysz',
  'Tap the mic when done': 'Dotknij mikrofonu, gdy skończysz',
  'Tap to stop reading aloud. Long-press to select text':
    'Dotknij, aby zatrzymać czytanie na głos. Przytrzymaj, aby zaznaczyć tekst',
  'Tap to talk, then tap Send. Or hold to talk and let go to send.':
    'Dotknij, aby mówić, potem dotknij Wyślij. Albo przytrzymaj, aby mówić, i puść, aby wysłać.',
  'Tell the developer this picture is harmful or wrong':
    'Poinformuj twórcę, że ten obraz jest szkodliwy lub błędny',
  Text: 'Tekst',
  'That app is no longer waiting for the text. Copy it instead.':
    'Ta aplikacja nie czeka już na tekst. Skopiuj go zamiast tego.',
  "The AI didn't load. {reason}": 'SI nie załadowała się. {reason}',
  'The answer is in Sidekick on your phone.': 'Odpowiedź jest w Sidekicku na twoim telefonie.',
  'The photo that would be sent to Google Lens': 'Zdjęcie, które zostałoby wysłane do Google Lens',
  'The picture, the video of it and what was written down about it are removed from this phone.':
    'Obraz, jego wideo i wszystko, co o nim zapisano, zostaną usunięte z tego telefonu.',
  'The question and its answer leave the chat and memory.':
    'Pytanie i odpowiedź znikną z czatu i pamięci.',
  'The question and its answer leave the chat and memory. If the chat’s running summary held it, the summary is written again from what is left.':
    'Pytanie i odpowiedź znikną z czatu i pamięci. Jeśli bieżące podsumowanie czatu je zawierało, zostanie napisane od nowa z tego, co zostanie.',
  'The video file is no longer on this phone, so it can’t be played here.':
    'Pliku wideo nie ma już na tym telefonie, więc nie można go tu odtworzyć.',
  "There isn't enough room on this phone. Free some space, then try again.":
    'Na tym telefonie brakuje miejsca. Zwolnij trochę miejsca i spróbuj ponownie.',
  'Thought {n} s': 'Myślał {n} s',
  'To ask me something, say {wake} first, or use the mic or the keyboard.':
    'Aby o coś mnie zapytać, powiedz najpierw {wake} albo użyj mikrofonu lub klawiatury.',
  'To: {recipients}': 'Do: {recipients}',
  Today: 'Dzisiaj',
  'Transcribing…': 'Transkrypcja…',
  'Turning it into text on this phone… {pct}%. You can leave the app; it carries on.':
    'Zamiana na tekst na tym telefonie… {pct}%. Możesz wyjść z aplikacji; praca trwa dalej.',
  'Turning its speech into text on this phone… {pct}%. You can leave the app; it carries on.':
    'Zamiana mowy na tekst na tym telefonie… {pct}%. Możesz wyjść z aplikacji; praca trwa dalej.',
  'USB camera': 'Kamera USB',
  'Version {i} of {n}': 'Wersja {i} z {n}',
  'Video still': 'Kadr z wideo',
  'Video · {name}': 'Wideo · {name}',
  'Voice chat ended: I heard nothing.': 'Czat głosowy zakończony: nic nie usłyszałem.',
  'Voice {id}': 'Głos {id}',
  'Waiting for internet: sends by itself': 'Czeka na internet: wyśle się samo',
  'Watching. {cam}': 'Obserwuje. {cam}',
  'Web page': 'Strona internetowa',
  'Web page · {name}': 'Strona internetowa · {name}',
  'What is wrong with it?': 'Co jest z nim nie tak?',
  'Word document': 'Dokument Word',
  Yesterday: 'Wczoraj',
  'Your note': 'Twoja notatka',
  Zip: 'Zip',
  'a video link': 'link do wideo',
  'answered in {n} s': 'odpowiedział w {n} s',
  'at {time}': 'o {time}',
  'just now': 'przed chwilą',
  'low {temp}': 'min. {temp}',
  'not saved': 'niezapisane',
  'not sent': 'niewysłane',
  'yesterday at {time}': 'wczoraj o {time}',
  '{action} in {app}': '{action} w {app}',
  '{a} and {b}': '{a} i {b}',
  '{day} at {time}': '{day} o {time}',
  '{error} Close it with the ✕ to ask about something else.':
    '{error} Zamknij to przyciskiem ✕, aby zapytać o coś innego.',
  '{hours} {minutes} later': '{hours} {minutes} później',
  '{h} h later': '{h} godz. później',
  '{h} h {m} min later': '{h} godz. {m} min później',
  '{i} of {n} · {question}': '{i} z {n} · {question}',
  '{label} attached': '{label} załączone',
  '{label}, available in a moment': '{label}, za chwilę dostępne',
  '{label}. Hide the sources': '{label}. Ukryj źródła',
  '{label}. Show the sources': '{label}. Pokaż źródła',
  '{lens} camera': 'Aparat {lens}',
  '{n} files': '{n} plików',
  '{n} hours': '{n} godz.',
  '{n} messages are waiting their turn.': '{n} wiadomości czeka na swoją kolej.',
  '{n} messages, up to the latest.': '{n} wiadomości, do najnowszej.',
  '{n} min ago': '{n} min temu',
  '{n} min later': '{n} min później',
  '{n} minutes': '{n} min',
  '{n} minutes ago': '{n} min temu',
  '{reason}. {cam}': '{reason}. {cam}',
  '{span} later': '{span} później',
  '{status} · {n} s': '{status} · {n} s',
  '{type} · {name}': '{type} · {name}',
  '{who}, {when}: {text}': '{who}, {when}: {text}',
  '…and {n} more': '… i jeszcze {n}',
  'Listening for “{phrase}”': 'Czekam na „{phrase}”',
  '24 more European languages heard and translated into English (0.5 GB on Wi-Fi).':
    'Dodatkowe 24 języki europejskie są słyszane i tłumaczone na angielski (0,5 GB przez Wi-Fi).',
  '480p video (about 0.27 GB an hour) and fewer frames, for longer on one charge.':
    'Wideo 480p (ok. 0,27 GB na godzinę) i mniej klatek, aby dłużej działać na jednym ładowaniu.',
  'A SearXNG address (https) used for online lookups; empty for none.':
    'Adres SearXNG (https) używany do wyszukiwania online; puste, jeśli brak.',
  'A Sidekick keyboard with a microphone: tap it and speak to type in any app (switched on in the phone’s keyboard settings).':
    'Klawiatura Sidekick z mikrofonem: dotknij i mów, aby pisać w dowolnej aplikacji (włączana w ustawieniach klawiatury telefonu).',
  'A card asks first each time Sidekick reads or uses another app or phone function; sending, sharing or deleting always asks, even when this is off.':
    'Karta pyta najpierw za każdym razem, gdy Sidekick odczytuje lub używa innej aplikacji albo funkcji telefonu; wysyłanie, udostępnianie i usuwanie zawsze pytają, nawet gdy to jest wyłączone.',
  'A light tick on send, cancel and when listening starts.':
    'Lekkie stuknięcie przy wysyłaniu, anulowaniu i na początku słuchania.',
  'A plugged-in USB camera or the phone camera.': 'Podłączona kamera USB albo aparat telefonu.',
  'A read-only copy of your contacts, for numbers and naming voices.':
    'Kopia kontaktów tylko do odczytu, do numerów i nazywania głosów.',
  'A searchable memory copy of events; asking about your calendar works without it.':
    'Przeszukiwalna kopia wydarzeń w pamięci; pytania o kalendarz działają także bez niej.',
  'A shortcut with that name in the Shortcuts app': 'Skrót o takiej nazwie w aplikacji Skróty',
  'Add a folder (the folder picker opens) or remove one by name.':
    'Dodaj folder (otworzy się wybór folderu) albo usuń jeden według nazwy.',
  'Add a photo folder (the folder picker opens) or remove one by name.':
    'Dodaj folder ze zdjęciami (otworzy się wybór folderu) albo usuń jeden według nazwy.',
  'Add and change events': 'Dodawaj i zmieniaj wydarzenia',
  'Add files (the file picker opens) or remove one by name.':
    'Dodaj pliki (otworzy się wybór plików) albo usuń jeden według nazwy.',
  'Add the Ask Sidekick tile.': 'Dodaj kafelek „Zapytaj Sidekicka”.',
  'Add the Sidekick widget.': 'Dodaj widżet Sidekick.',
  'Add the place you are at now, or remove one by name.':
    'Dodaj miejsce, w którym jesteś, albo usuń jedno według nazwy.',
  'After a 5 s countdown, at once, or ask first.':
    'Po 5 s odliczania, od razu albo najpierw zapytaj.',
  'After you tap the mic, stop listening when you pause for a few seconds.':
    'Po dotknięciu mikrofonu przestaje słuchać, gdy zrobisz kilkusekundową pauzę.',
  'Alarms and timers': 'Budziki i minutniki',
  'All memories, people, facts, photos, video, settings and models.':
    'Wszystkie wspomnienia, osoby, fakty, zdjęcia, wideo, ustawienia i modele.',
  'An encrypted backup file to keep, and restoring from one.':
    'Zaszyfrowany plik kopii zapasowej do przechowania oraz przywracanie z niego.',
  'An iPhone doesn’t let an app read the sound of another app or of a call, so I can’t subtitle what the phone is playing. Live captions can show what the microphone hears, so play it out loud next to the phone.':
    'iPhone nie pozwala aplikacji odczytywać dźwięku innej aplikacji ani rozmowy, więc nie mogę napisować tego, co odtwarza telefon. Napisy na żywo mogą pokazywać to, co słyszy mikrofon, więc odtwórz dźwięk głośno obok telefonu.',
  'Android asks before Sidekick may read what the phone is playing. You said no, so subtitles are off. Tap Start to be asked again.':
    'Android pyta, zanim Sidekick może odczytywać to, co odtwarza telefon. Odmówiono, więc napisy są wyłączone. Dotknij Start, aby zostać zapytanym ponownie.',
  'Android gives the phone’s playing sound only to apps with the microphone permission. Allow the microphone for Sidekick, then tap Start.':
    'Android udostępnia dźwięk odtwarzany na telefonie tylko aplikacjom z uprawnieniem do mikrofonu. Zezwól Sidekickowi na mikrofon, a potem dotknij Start.',
  'Android only': 'Tylko Android',
  'Android’s Alarms & reminders permission, so nothing runs late.':
    'Uprawnienie Androida „Alarmy i przypomnienia”, aby nic nie działało z opóźnieniem.',
  'Answer about birthdays': 'Odpowiadaj o urodzinach',
  'Answer about your steps, distance, sleep, heart rate and workouts from the phone’s health data.':
    'Odpowiada o krokach, dystansie, śnie, tętnie i treningach na podstawie danych zdrowotnych telefonu.',
  'Answer about your steps, distance, sleep, heart rate and workouts from the phone’s health data. Read when you ask; nothing is stored or sent.':
    'Odpowiada o krokach, dystansie, śnie, tętnie i treningach na podstawie danych zdrowotnych telefonu. Odczyt tylko na twoje pytanie; nic nie jest zapisywane ani wysyłane.',
  'Answer from your calendar and add or change events after you confirm.':
    'Odpowiada na podstawie kalendarza oraz dodaje lub zmienia wydarzenia po twoim potwierdzeniu.',
  'Apple Health permission for each kind of data (asked the first time)':
    'Zgoda Apple Zdrowie dla każdego rodzaju danych (pytanie przy pierwszym użyciu)',
  'Apple Home didn’t give me your home. Allow Sidekick under Settings → Privacy & Security → HomeKit, and check the home is set up in the Home app.':
    'Apple Dom nie przekazał mi twojego domu. Zezwól Sidekickowi w Ustawienia → Prywatność i ochrona → HomeKit i sprawdź, czy dom jest skonfigurowany w aplikacji Dom.',
  'Apple Home refused that.': 'Apple Dom odmówił.',
  'Ask me, allow, or Wi-Fi only.': 'Zapytaj mnie, zezwól albo tylko Wi-Fi.',
  'Audio for listening back (about 7 MB an hour of speech).':
    'Dźwięk do odsłuchu (ok. 7 MB na godzinę mowy).',
  'Back up to Google Drive': 'Kopia na Dysku Google',
  'Battery, storage and phone status': 'Bateria, pamięć i stan telefonu',
  'Battery, storage, memory, what is switched on (Bluetooth, Wi-Fi, sound, display), steps and screen time when you ask; read or copy the clipboard; ring the phone when you can’t find it.':
    'Bateria, pamięć, RAM, co jest włączone (Bluetooth, Wi-Fi, dźwięk, ekran), kroki i czas przed ekranem na twoje pytanie; odczyt i kopiowanie schowka; dzwonienie telefonu, gdy go nie możesz znaleźć.',
  'Calendar permission (asked the first time)':
    'Uprawnienie do kalendarza (pytanie przy pierwszym użyciu)',
  'Call someone after you tap Call.': 'Dzwoni do kogoś po dotknięciu Zadzwoń.',
  'Call straight away (no dialler step)': 'Dzwoń od razu (bez kroku w dialerze)',
  'Camera frames remembered each second.': 'Klatki z aparatu zapamiętywane co sekundę.',
  'Camera, headphone or phone microphone.': 'Mikrofon aparatu, słuchawek lub telefonu.',
  'Captions need a newer version of the app.': 'Napisy wymagają nowszej wersji aplikacji.',
  'Save, change and delete contacts (you confirm each one)':
    'Zapisuj, zmieniaj i usuwaj kontakty (każdy potwierdzasz)',
  'Contacts permission (asked the first time)':
    'Uprawnienie do kontaktów (pytanie przy pierwszym użyciu)',
  'Control playback': 'Steruj odtwarzaniem',
  'Copy all your data to a folder you choose.':
    'Skopiuj wszystkie swoje dane do wybranego folderu.',
  'Delete what Sidekick learned of how you sound; it learns it again from your next questions.':
    'Usuń to, czego Sidekick nauczył się o brzmieniu twojego głosu; nauczy się tego ponownie z kolejnych pytań.',
  'Delete what was read from your photos; it is read again, newest first.':
    'Usuń to, co odczytano ze zdjęć; zostanie odczytane ponownie, od najnowszych.',
  'Do Not Disturb': 'Nie przeszkadzać',
  'Do Not Disturb access and "Modify system settings" (asked the first time)':
    'Dostęp do „Nie przeszkadzać” i „Zmienianie ustawień systemu” (pytanie przy pierwszym użyciu)',
  'Download better AI models on Wi-Fi while charging and switch automatically.':
    'Pobieraj lepsze modele SI przez Wi-Fi podczas ładowania i przełączaj automatycznie.',
  'Email (Gmail)': 'E-mail (Gmail)',
  Event: 'Wydarzenie',
  'Events you ask for: added after a 5 s countdown, at once, or ask first (messages, emails and calls always wait for your tap).':
    'Wydarzenia, o które prosisz: dodawane po 5 s odliczania, od razu albo po zapytaniu (wiadomości, e-maile i połączenia zawsze czekają na twoje dotknięcie).',
  'Every remembered position and the town names on memories.':
    'Każda zapamiętana pozycja i nazwy miejscowości przy wspomnieniach.',
  'Everything from the last few minutes or hours, or from between two times.':
    'Wszystko z ostatnich minut lub godzin albo z przedziału między dwiema chwilami.',
  'Everything from the last hour.': 'Wszystko z ostatniej godziny.',
  'Everything from today.': 'Wszystko z dzisiaj.',
  'Everything kept from notes, folders, calendar, contacts or notifications.':
    'Wszystko zachowane z notatek, folderów, kalendarza, kontaktów lub powiadomień.',
  'Face ID or the iPhone’s passcode to open Sidekick.':
    'Face ID lub kod iPhone’a do otwarcia Sidekicka.',
  'Face, fingerprint or the phone’s PIN to open Sidekick.':
    'Twarz, odcisk palca lub PIN telefonu do otwarcia Sidekicka.',
  'Find my phone (rings for 30 s)': 'Znajdź mój telefon (dzwoni 30 s)',
  'Find numbers and email addresses for the people you name, and change or delete a contact after you confirm.':
    'Znajduje numery i adresy e-mail osób, które wymienisz, oraz zmienia lub usuwa kontakt po twoim potwierdzeniu.',
  'Find photos and screenshots by what they show and the words in them.':
    'Znajduje zdjęcia i zrzuty ekranu według tego, co pokazują, i słów na nich.',
  'Frees 0.7 GB; pictures already made stay.': 'Zwalnia 0,7 GB; już utworzone obrazy zostają.',
  'Google Tasks': 'Zadania Google',
  'Google could not be reached. Check the internet and try again.':
    'Nie udało się połączyć z Google. Sprawdź internet i spróbuj ponownie.',
  'Google does not recognise this build of Sidekick (its app name and signing key are not registered for Google sign-in), so it cannot connect. Builds from the store can.':
    'Google nie rozpoznaje tej wersji Sidekicka (nazwa aplikacji i klucz podpisu nie są zarejestrowane dla logowania Google), więc nie może się połączyć. Wersje ze sklepu mogą.',
  'Google sign-in failed, so it stays off.':
    'Logowanie przez Google nie powiodło się, więc pozostaje wyłączone.',
  'Google sign-in is not available on this phone.':
    'Logowanie przez Google nie jest dostępne na tym telefonie.',
  'Google sign-in is not set up in this build.':
    'Logowanie przez Google nie jest skonfigurowane w tej wersji.',
  'Google sign-in was cancelled, so it stays off.':
    'Logowanie przez Google zostało anulowane, więc pozostaje wyłączone.',
  'Headphones or the phone speaker.': 'Słuchawki lub głośnik telefonu.',
  Health: 'Zdrowie',
  'Health Connect, and its permission for each kind of data (asked the first time)':
    'Health Connect i jego zgoda dla każdego rodzaju danych (pytanie przy pierwszym użyciu)',
  'Higher reads small text better but answers more slowly.':
    'Wyższa wartość lepiej czyta mały tekst, ale odpowiada wolniej.',
  'How fast answers are spoken, 50% to 200%.':
    'Jak szybko wypowiadane są odpowiedzi, od 50% do 200%.',
  'I couldn’t reach Apple Home. Open the Home app and check the home and its hub (Apple TV or HomePod) are online.':
    'Nie udało mi się połączyć z Apple Dom. Otwórz aplikację Dom i sprawdź, czy dom i jego centrala (Apple TV lub HomePod) są online.',
  'I couldn’t reach your Home Assistant box. Check that the phone is on your home Wi-Fi and the address in Settings → Connections → Smart home is right.':
    'Nie udało mi się połączyć z twoim urządzeniem Home Assistant. Sprawdź, czy telefon jest w domowej sieci Wi-Fi i czy adres w Ustawienia → Połączenia → Inteligentny dom jest poprawny.',
  'In driving and walking mode, say who is calling and answer or decline when you say so.':
    'W trybie jazdy i chodzenia mówi, kto dzwoni, i odbiera lub odrzuca na twoje polecenie.',
  'Keep photos you ask about, so later questions can look again.':
    'Zachowuj zdjęcia, o które pytasz, aby późniejsze pytania mogły na nie spojrzeć ponownie.',
  'Keep the text of other apps’ notifications.': 'Zachowuj treść powiadomień z innych aplikacji.',
  'Keep transcripts of what is said around you while listening.':
    'Zachowuj transkrypcje tego, co mówi się wokół ciebie podczas słuchania.',
  'Keep your Sidekick to-dos and reminders in step with Google Tasks, both ways.':
    'Utrzymuj zadania i przypomnienia Sidekicka w zgodzie z Zadaniami Google, w obie strony.',
  'Keep your Sidekick to-dos and reminders in step with Google Tasks, both ways. Sends only the to-do titles, dates and done state.':
    'Utrzymuj zadania i przypomnienia Sidekicka w zgodzie z Zadaniami Google, w obie strony. Wysyłane są tylko tytuły, daty i stan wykonania.',
  'Languages whose speech model is kept for interpreting.':
    'Języki, których model mowy jest zachowywany do tłumaczenia.',
  'Lets Sidekick add, read, tick off, change and delete reminders in the iPhone’s Reminders app; asked the first time you need it.':
    'Pozwala Sidekickowi dodawać, czytać, odhaczać, zmieniać i usuwać przypomnienia w aplikacji Przypomnienia na iPhonie; pytanie przy pierwszej potrzebie.',
  'Lets Sidekick change a contact’s number, email, name or company and delete a contact, each only after you confirm on a card; asked the first time you need it.':
    'Pozwala Sidekickowi zmieniać numer, e-mail, nazwę lub firmę kontaktu i usuwać kontakt, za każdym razem dopiero po twoim potwierdzeniu na karcie; pytanie przy pierwszej potrzebie.',
  'Lets Sidekick change the screen brightness when you ask.':
    'Pozwala Sidekickowi zmieniać jasność ekranu na twoją prośbę.',
  'Lets Sidekick find and show your photos when you ask.':
    'Pozwala Sidekickowi znajdować i pokazywać twoje zdjęcia na twoją prośbę.',
  'Lets Sidekick find the number or email of a person you name.':
    'Pozwala Sidekickowi znajdować numer lub e-mail osoby, którą wymienisz.',
  'Lets Sidekick read and answer your messages and control music.':
    'Pozwala Sidekickowi czytać twoje wiadomości i odpowiadać na nie oraz sterować muzyką.',
  'Lets Sidekick read your calendar and change events after you confirm.':
    'Pozwala Sidekickowi czytać twój kalendarz i zmieniać wydarzenia po twoim potwierdzeniu.',
  'Lets Sidekick say where you are and what is near.':
    'Pozwala Sidekickowi mówić, gdzie jesteś i co jest w pobliżu.',
  'Lets Sidekick see how long each app was open, for screen time.':
    'Pozwala Sidekickowi sprawdzać, jak długo była otwarta każda aplikacja, na potrzeby czasu przed ekranem.',
  'Lets Sidekick show reminders and answers that were waiting.':
    'Pozwala Sidekickowi pokazywać przypomnienia i odpowiedzi, które czekały.',
  'Lets Sidekick start a call itself, after you confirm on a card.':
    'Pozwala Sidekickowi samemu rozpocząć połączenie po twoim potwierdzeniu na karcie.',
  'Lets Sidekick switch Do Not Disturb on and off when you ask.':
    'Pozwala Sidekickowi włączać i wyłączać „Nie przeszkadzać” na twoją prośbę.',
  'Listen is on: it keeps what it usually keeps. These captions are not saved unless you tap Keep.':
    'Słuchanie jest włączone: zachowuje to, co zwykle zachowuje. Te napisy nie są zapisywane, chyba że dotkniesz Zachowaj.',
  'Listening pauses every day between the start and end times.':
    'Słuchanie jest wstrzymywane codziennie między godziną rozpoczęcia a zakończenia.',
  'Location track, named places and parking, kept on the phone.':
    'Ślad lokalizacji, nazwane miejsca i parking, zachowywane na telefonie.',
  'Look things up on Wikipedia and DuckDuckGo (sends only the question).':
    'Wyszukuje w Wikipedii i DuckDuckGo (wysyła tylko pytanie).',
  'Look up contacts': 'Wyszukuj kontakty',
  'Make Sidekick the assistant this phone opens, in place of the built-in one.':
    'Ustaw Sidekicka jako asystenta, którego otwiera ten telefon, zamiast wbudowanego.',
  'Maps and directions': 'Mapy i wskazówki dojazdu',
  'Media & Apple Music (asked the first time)':
    'Multimedia i Apple Music (pytanie przy pierwszym użyciu)',
  'Media & Apple Music, for songs in your music library (asked the first time)':
    'Multimedia i Apple Music, dla utworów z biblioteki muzycznej (pytanie przy pierwszym użyciu)',
  Messages: 'Wiadomości',
  'Microphone permission is needed for captions.': 'Napisy wymagają uprawnienia do mikrofonu.',
  'Microphone permission is needed for captions. Android won’t ask again: allow it in the phone’s settings.':
    'Napisy wymagają uprawnienia do mikrofonu. Android nie zapyta ponownie: zezwól w ustawieniach telefonu.',
  'Minutes away before the lock asks again.': 'Minuty nieobecności, zanim blokada zapyta ponownie.',
  'Motion & Fitness for steps (asked the first time)':
    'Ruch i kondycja dla kroków (pytanie przy pierwszym użyciu)',
  'Music and media': 'Muzyka i multimedia',
  'No photo reading on battery below this level.':
    'Brak odczytu zdjęć na baterii poniżej tego poziomu.',
  'Not possible on iPhone: Apple doesn’t allow it':
    'Niemożliwe na iPhonie: Apple na to nie pozwala',
  'Notes of each conversation heard with Listen on.':
    'Notatki z każdej rozmowy usłyszanej przy włączonym słuchaniu.',
  'Notes you type for Sidekick to remember.':
    'Notatki, które wpisujesz, aby Sidekick je zapamiętał.',
  'Nothing to subtitle.': 'Nie ma czego napisować.',
  'Notification access for reading and replying':
    'Dostęp do powiadomień do czytania i odpowiadania',
  'Older memories are deleted automatically.': 'Starsze wspomnienia są usuwane automatycznie.',
  'Only keep other people’s speech after they agree; Automatic follows the local law.':
    'Zachowuj mowę innych osób tylko po ich zgodzie; Automatycznie stosuje lokalne prawo.',
  'Open Sidekick on screen, then try again.': 'Otwórz Sidekicka na ekranie i spróbuj ponownie.',
  'Open Wi-Fi, Bluetooth, data and airplane switches':
    'Otwórz przełączniki Wi-Fi, Bluetooth, danych i trybu samolotowego',
  'Open apps by name': 'Otwieraj aplikacje po nazwie',
  'Open apps, torch, each volume, the ringer, Do Not Disturb, brightness, auto-rotate, the screen timeout, and "play X on Spotify".':
    'Otwiera aplikacje, latarkę, każdą głośność, dzwonek, „Nie przeszkadzać”, jasność, automatyczne obracanie, wygaszanie ekranu oraz „odtwórz X w Spotify”.',
  'Open apps, torch, each volume, the ringer, Do Not Disturb, brightness, auto-rotate, the screen timeout, and "play X on Spotify". Wi-Fi, Bluetooth, mobile data and airplane mode open their switch: Android doesn’t let apps flip them.':
    'Otwiera aplikacje, latarkę, każdą głośność, dzwonek, „Nie przeszkadzać”, jasność, automatyczne obracanie, wygaszanie ekranu oraz „odtwórz X w Spotify”. Wi-Fi, Bluetooth, dane mobilne i tryb samolotowy otwierają swój przełącznik: Android nie pozwala aplikacjom ich przełączać.',
  'Open directions': 'Otwórz wskazówki dojazdu',
  'Open the common apps by name, the torch and the screen brightness, and "play X on Spotify" or "on YouTube": the app opens at the search, and a song from your music library plays at once. iPhone lets apps change nothing else of the phone or see which apps are installed; asked for another switch, Sidekick says where it is.':
    'Otwiera popularne aplikacje po nazwie, latarkę i jasność ekranu oraz „odtwórz X w Spotify” lub „w YouTube”: aplikacja otwiera się na wyszukiwaniu, a utwór z biblioteki muzycznej odtwarza się od razu. iPhone nie pozwala aplikacjom zmieniać niczego innego w telefonie ani sprawdzać, jakie aplikacje są zainstalowane; przy innym przełączniku Sidekick mówi, gdzie on jest.',
  'Order a ride (Uber with the destination set; Bolt, Lyft, FREENOW open ready), navigate with Waze, and search YouTube, Spotify, Amazon, the Play Store, Maps or the web.':
    'Zamów przejazd (Uber z ustawionym celem; Bolt, Lyft, FREENOW otwierają się gotowe), nawiguj z Waze i szukaj w YouTube, Spotify, Amazon, Sklepie Play, Mapach lub w sieci.',
  'Order a ride (Uber with the destination set; Bolt, Lyft, FREENOW open ready), navigate with Waze, and search YouTube, Spotify, Amazon, the Play Store, Maps or the web. You finish in that app.':
    'Zamów przejazd (Uber z ustawionym celem; Bolt, Lyft, FREENOW otwierają się gotowe), nawiguj z Waze i szukaj w YouTube, Spotify, Amazon, Sklepie Play, Mapach lub w sieci. Kończysz w tej aplikacji.',
  'Order a ride (Uber with the destination set; Lyft opens ready), navigate with Waze, and search YouTube, Spotify, Amazon, Maps or the web.':
    'Zamów przejazd (Uber z ustawionym celem; Lyft otwiera się gotowy), nawiguj z Waze i szukaj w YouTube, Spotify, Amazon, Mapach lub w sieci.',
  'Order a ride (Uber with the destination set; Lyft opens ready), navigate with Waze, and search YouTube, Spotify, Amazon, Maps or the web. You finish in that app.':
    'Zamów przejazd (Uber z ustawionym celem; Lyft otwiera się gotowy), nawiguj z Waze i szukaj w YouTube, Spotify, Amazon, Mapach lub w sieci. Kończysz w tej aplikacji.',
  'Other apps': 'Inne aplikacje',
  'Phone controls': 'Sterowanie telefonem',
  'Phone info': 'Informacje o telefonie',
  'Phone permission for straight-away calls (asked the first time)':
    'Uprawnienie telefonu do natychmiastowych połączeń (pytanie przy pierwszym użyciu)',
  'Photos you take in Sidekick also go to the phone’s own photos.':
    'Zdjęcia zrobione w Sidekicku trafiają także do zdjęć telefonu.',
  'Physical activity for steps and Usage access for screen time (asked the first time)':
    'Aktywność fizyczna dla kroków i dostęp do danych o użyciu dla czasu przed ekranem (pytanie przy pierwszym użyciu)',
  'Pick which photos Sidekick may see (the phone’s own picker opens).':
    'Wybierz, które zdjęcia może widzieć Sidekick (otworzy się selektor telefonu).',
  "Play from your music library, and play, pause, skip and say what's playing in Apple's Music app.":
    'Odtwarzaj z biblioteki muzycznej oraz odtwarzaj, pauzuj, pomijaj i mów, co gra, w aplikacji Muzyka Apple.',
  "Play from your music library, and play, pause, skip and say what's playing in Apple's Music app. Other apps can't be controlled on iPhone.":
    'Odtwarzaj z biblioteki muzycznej oraz odtwarzaj, pauzuj, pomijaj i mów, co gra, w aplikacji Muzyka Apple. Innych aplikacji nie da się sterować na iPhonie.',
  'Play songs, albums and podcasts by name': 'Odtwarzaj utwory, albumy i podcasty po nazwie',
  "Play, pause, skip, jump ahead or back, and tell you what's playing.":
    'Odtwarzaj, pauzuj, pomijaj, przewijaj do przodu lub do tyłu i mów, co gra.',
  'Propose to-dos, events and reminders from what is said (each waits for approval).':
    'Proponuj zadania, wydarzenia i przypomnienia na podstawie tego, co zostało powiedziane (każde czeka na zatwierdzenie).',
  'RSS or Atom feeds (https) read for news questions.':
    'Kanały RSS lub Atom (https) odczytywane przy pytaniach o wiadomości.',
  'Read a message aloud and wait for yes before it sends.':
    'Czytaj wiadomość na głos i czekaj na „tak”, zanim zostanie wysłana.',
  'Read and copy the clipboard': 'Czytaj i kopiuj schowek',
  'Read documents, spreadsheets and PDFs in folders and files you pick.':
    'Czytaj dokumenty, arkusze i pliki PDF w wybranych folderach i plikach.',
  'Read health data when asked': 'Czytaj dane zdrowotne na prośbę',
  'Read my calendar': 'Czytaj mój kalendarz',
  'Read new messages as they arrive.': 'Czytaj nowe wiadomości, gdy tylko nadejdą.',
  'Read new messages when asked': 'Czytaj nowe wiadomości na prośbę',
  'Read new photos a little at a time on battery too (off: only while charging).':
    'Czytaj nowe zdjęcia po trochu także na baterii (wyłączone: tylko podczas ładowania).',
  'Read notifications when asked': 'Czytaj powiadomienia na prośbę',
  'Read texts and send them directly (when Sidekick is your assistant)':
    'Czytaj SMS-y i wysyłaj je bezpośrednio (gdy Sidekick jest twoim asystentem)',
  'Read your notifications to you when you ask.': 'Czyta twoje powiadomienia na twoją prośbę.',
  'Read your notifications to you when you ask. Nothing is kept unless you turn on the memory source.':
    'Czyta twoje powiadomienia na twoją prośbę. Nic nie jest zachowywane, dopóki nie włączysz źródła pamięci.',
  'Read, search and draft mail in your own mailbox (IMAP and SMTP); Android only.':
    'Czytaj, przeszukuj i szkicuj pocztę we własnej skrzynce (IMAP i SMTP); tylko Android.',
  'Reads what this phone plays, on the phone; nothing is saved unless you tap Keep. Calls, and apps that block capture (most paid video and music apps), stay silent here. Use split screen to watch while you read.':
    'Odczytuje to, co odtwarza ten telefon, na telefonie; nic nie jest zapisywane, dopóki nie dotkniesz Zachowaj. Połączenia i aplikacje blokujące przechwytywanie (większość płatnych aplikacji wideo i muzycznych) pozostają tu ciche. Użyj podzielonego ekranu, aby oglądać podczas czytania.',
  'Recent frames looked at for a question.': 'Ostatnie klatki, na które spojrzano przy pytaniu.',
  'Recommended for this phone, or a fixed model.': 'Zalecany dla tego telefonu lub stały model.',
  Reminder: 'Przypomnienie',
  'Reply from Sidekick (through the notification)': 'Odpowiadaj z Sidekicka (przez powiadomienie)',
  Rides: 'Przejazdy',
  'Rolling camera video (about 0.5 GB an hour).':
    'Ciągłe wideo z kamery (około 0,5 GB na godzinę).',
  'Run my automations by name': 'Uruchamiaj moje automatyzacje po nazwie',
  'Run your own Tasker tasks by name.': 'Uruchamiaj własne zadania Taskera po nazwie.',
  'Run your own shortcuts from the Shortcuts app by name.':
    'Uruchamiaj własne skróty z aplikacji Skróty po nazwie.',
  'Say answers out loud.': 'Mów odpowiedzi na głos.',
  'Say what is about to be added and wait for yes.':
    'Powiedz, co ma zostać dodane, i czekaj na „tak”.',
  "Say what's playing": 'Mów, co teraz gra',
  'Screen brightness, rotation and timeout': 'Jasność, obracanie i wygaszanie ekranu',
  'Screen time per app': 'Czas przed ekranem na aplikację',
  'Search and Waze': 'Wyszukiwanie i Waze',
  'Send emails from Sidekick': 'Wysyłaj e-maile z Sidekicka',
  'Send emails you approve from your Gmail account.':
    'Wysyłaj z konta Gmail e-maile, które zatwierdzisz.',
  'Send emails you approve from your Gmail account. Sidekick cannot read your mail.':
    'Wysyłaj z konta Gmail e-maile, które zatwierdzisz. Sidekick nie może czytać twojej poczty.',
  'Set alarms and timers': 'Ustawiaj budziki i minutniki',
  'Set alarms and timers in your Clock app.': 'Ustawiaj budziki i minutniki w aplikacji Zegar.',
  'Show what is said on the main screen while listening (display only).':
    'Pokazuj to, co zostało powiedziane, na głównym ekranie podczas słuchania (tylko wyświetlanie).',
  'Shown here only. Nothing is saved unless you tap Keep.':
    'Wyświetlane tylko tutaj. Nic nie jest zapisywane, dopóki nie dotkniesz Zachowaj.',
  'Sign in with Google': 'Zaloguj się przez Google',
  'Sign in with Google the first time you send': 'Zaloguj się przez Google przy pierwszym wysłaniu',
  'Small app fixes on Wi-Fi, without an App Store update.':
    'Drobne poprawki aplikacji przez Wi-Fi, bez aktualizacji z App Store.',
  'Small app updates on Wi-Fi; off means the app never contacts Expo.':
    'Drobne aktualizacje aplikacji przez Wi-Fi; wyłączone oznacza, że aplikacja nigdy nie łączy się z Expo.',
  'Space left free for the phone.': 'Miejsce pozostawione wolne dla telefonu.',
  'Speech Recognition permission is needed for captions.':
    'Napisy wymagają uprawnienia do rozpoznawania mowy.',
  'Speech models are not downloaded yet.': 'Modele mowy nie zostały jeszcze pobrane.',
  'Spoken answers, read-back and bigger buttons when driving or walking.':
    'Mówione odpowiedzi, odczytywanie i większe przyciski podczas jazdy lub chodzenia.',
  'Spoken answers, read-back and bigger buttons.':
    'Mówione odpowiedzi, odczytywanie i większe przyciski.',
  'Start directions in your maps app.': 'Rozpocznij wskazówki dojazdu w aplikacji map.',
  'Steps (from the phone’s step counter)': 'Kroki (z krokomierza telefonu)',
  'Still frames from the camera.': 'Nieruchome klatki z kamery.',
  'Stop reading new photos and files for now.': 'Na razie przestań czytać nowe zdjęcia i pliki.',
  'Subtitles for playing audio need Android 10 or later.':
    'Napisy do odtwarzanego dźwięku wymagają Androida 10 lub nowszego.',
  'Subtitles for what the phone is playing need Android 10 or later. Live captions can show what the microphone hears instead.':
    'Napisy do tego, co odtwarza telefon, wymagają Androida 10 lub nowszego. Napisy na żywo mogą zamiast tego pokazywać to, co słyszy mikrofon.',
  'Subtitles: {from} → {to}': 'Napisy: {from} → {to}',
  'Subtitles: {name}': 'Napisy: {name}',
  'Suggest saving facts about health, beliefs, sexuality, politics or money.':
    'Proponuj zapisywanie faktów o zdrowiu, przekonaniach, seksualności, polityce lub pieniądzach.',
  'Suggest the local language when you are in another country, and get it on Wi-Fi.':
    'Proponuj język lokalny, gdy jesteś w innym kraju, i pobieraj go przez Wi-Fi.',
  'Switch lights, heating and other devices through Apple Home (iPhone) or your own Home Assistant box on your Wi-Fi.':
    'Włączaj światła, ogrzewanie i inne urządzenia przez Apple Dom (iPhone) lub własne urządzenie Home Assistant w twojej sieci Wi-Fi.',
  'Sync with Google Tasks': 'Synchronizuj z Zadaniami Google',
  'Tasker, with Preferences → Misc → Allow External Access turned on':
    'Tasker z włączoną opcją Preferencje → Różne → Zezwalaj na dostęp zewnętrzny',
  'Tell me with a notification when a task finishes or needs me while Sidekick is not open.':
    'Powiadamiaj mnie, gdy zadanie się zakończy lub będzie mnie potrzebować, gdy Sidekick nie jest otwarty.',
  'That address answered, but not as Home Assistant. Check the address in Settings → Connections → Smart home.':
    'Ten adres odpowiedział, ale nie jako Home Assistant. Sprawdź adres w Ustawienia → Połączenia → Inteligentny dom.',
  'The address and access token of your Home Assistant box; entered on the Smart home page.':
    'Adres i token dostępu twojego urządzenia Home Assistant; wpisywane na stronie Inteligentny dom.',
  'The language of the app’s text and of answers; Recommended follows the phone.':
    'Język tekstów aplikacji i odpowiedzi; Zalecany podąża za telefonem.',
  'The live camera keeps remembering with the screen off.':
    'Kamera na żywo nadal zapamiętuje przy wyłączonym ekranie.',
  'The natural voice or the phone’s own voice.': 'Głos naturalny lub własny głos telefonu.',
  'The optional 0.7 GB model for making pictures; its terms are shown first.':
    'Opcjonalny model 0,7 GB do tworzenia obrazów; jego warunki są pokazywane najpierw.',
  'The servers, user name and app password of your mailbox; entered on the Mail page.':
    'Serwery, nazwa użytkownika i hasło aplikacji twojej skrzynki; wpisywane na stronie Poczta.',
  'The small pictures that stay after stills are deleted.':
    'Małe obrazy, które zostają po usunięciu nieruchomych klatek.',
  'The {language} speech model isn’t on this phone yet. Open the interpreter for {language} once to download it, then come back.':
    'Model mowy dla języka {language} nie jest jeszcze na tym telefonie. Otwórz raz tłumacza dla języka {language}, aby go pobrać, i wróć tutaj.',
  'Things Sidekick does by itself; pause, resume or delete one by name.':
    'Rzeczy, które Sidekick robi sam; wstrzymaj, wznów lub usuń jedną po nazwie.',
  'Time each chip again on the next question and use the fastest.':
    'Zmierz każdy układ ponownie przy następnym pytaniu i użyj najszybszego.',
  'To-do': 'Zadanie',
  Torch: 'Latarka',
  'Use memories but save nothing until you leave it (or restart).':
    'Używaj wspomnień, ale nic nie zapisuj, dopóki nie wyjdziesz (lub nie uruchomisz ponownie).',
  'Volume and ringer': 'Głośność i dzwonek',
  'What you say to start a question.': 'To, co mówisz, aby zacząć pytanie.',
  'WhatsApp, Messages, Telegram, Signal: read new messages, reply from the chat, start new conversations.':
    'WhatsApp, Wiadomości, Telegram, Signal: czytaj nowe wiadomości, odpowiadaj z czatu, rozpoczynaj nowe rozmowy.',
  'When listening pauses (24-hour time).': 'Kiedy słuchanie jest wstrzymywane (czas 24-godzinny).',
  'When listening starts again (24-hour time).':
    'Kiedy słuchanie zaczyna się ponownie (czas 24-godzinny).',
  'Where new notes are kept: in Sidekick, or handed to a notes app on your phone.':
    'Gdzie są przechowywane nowe notatki: w Sidekicku lub przekazywane do aplikacji notatek na telefonie.',
  'Where new reminders and to-dos are kept: Sidekick’s own list, or the iPhone’s Reminders app.':
    'Gdzie są przechowywane nowe przypomnienia i zadania: własna lista Sidekicka lub aplikacja Przypomnienia na iPhonie.',
  'Where the phone was while Sidekick was open, kept on the phone.':
    'Gdzie był telefon, gdy Sidekick był otwarty, zachowywane na telefonie.',
  'Which side of the phone films.': 'Z której strony telefonu nagrywać.',
  'Who called and missed calls (when Sidekick is your assistant)':
    'Kto dzwonił i nieodebrane połączenia (gdy Sidekick jest twoim asystentem)',
  'With other people: nothing around you is transcribed or kept.':
    'Z innymi osobami: nic wokół ciebie nie jest transkrybowane ani zachowywane.',
  'Write new messages (opens the app ready to send)':
    'Pisz nowe wiadomości (otwiera aplikację gotową do wysłania)',
  'Write what each stored frame shows while idle, so later questions work.':
    'Zapisuj w bezczynności, co pokazuje każda zapisana klatka, aby późniejsze pytania działały.',
  'Your Home Assistant box refused that.': 'Twoje urządzenie Home Assistant to odrzuciło.',
  'Your Home Assistant box refused the access token. Make a new long-lived access token there and enter it in Settings → Connections → Smart home.':
    'Twoje urządzenie Home Assistant odrzuciło token dostępu. Utwórz tam nowy token długoterminowy i wpisz go w Ustawienia → Połączenia → Inteligentny dom.',
  'Your automations': 'Twoje automatyzacje',
  today: 'dzisiaj',
  tomorrow: 'jutro',
  yesterday: 'wczoraj',
  'Search the web': 'Szukaj w sieci',
  'Ask Sidekick about this page': 'Zapytaj Sidekick o tę stronę',
  'Tap a result and I will read it for you.': 'Dotknij wyniku, a przeczytam go dla ciebie.',
  'Reading this page for your question…': 'Czytam tę stronę, by odpowiedzieć na twoje pytanie…',
  'This page asks for a check. You can complete it here yourself, or close this window and carry on without the web answer.':
    'Ta strona wymaga sprawdzenia. Możesz przejść je tutaj samodzielnie albo zamknąć to okno i kontynuować bez odpowiedzi z sieci.',
  'This page asks for a check. Go back and open another result.':
    'Ta strona wymaga sprawdzenia. Wróć i otwórz inny wynik.',
  'Your question about this page': 'Twoje pytanie o tę stronę',
  'Sidekick reads a page only when you tap this, on your phone.':
    'Sidekick czyta stronę tylko po dotknięciu tego, na twoim telefonie.',
  'There is nothing to open.': 'Nie ma nic do otwarcia.',
  'There is nothing to read on this page. Open another page.':
    'Na tej stronie nie ma nic do przeczytania. Otwórz inną stronę.',
  'I could not read this page. Try again, or open another.':
    'Nie udało mi się przeczytać tej strony. Spróbuj ponownie lub otwórz inną.',
  Back: 'Wstecz',
  Forward: 'Dalej',
  Reload: 'Odśwież',
  Loading: 'Ładowanie',
  'Open in your browser': 'Otwórz w przeglądarce',
  'Working hours': 'Godziny pracy',
  'Working hours start': 'Początek godzin pracy',
  'Working hours end': 'Koniec godzin pracy',
  'Free time in your calendar is looked for within these hours on weekdays.':
    'Wolny czas w kalendarzu jest szukany w tych godzinach w dni robocze.',
  'When your working day starts (24-hour time).':
    'Kiedy zaczyna się twój dzień pracy (format 24-godzinny).',
  'When your working day ends (24-hour time).':
    'Kiedy kończy się twój dzień pracy (format 24-godzinny).',
  'Call from {name}': 'Połączenie od {name}',
  'Someone is calling': 'Ktoś dzwoni',
  'Say who’s calling': 'Mów, kto dzwoni',
  'Says the caller’s name aloud when the phone rings, never during another call.':
    'Mówi na głos imię dzwoniącego, gdy telefon dzwoni, nigdy podczas innej rozmowy.',
  'Picture credit: {credit}. Opens its page': 'Autor obrazu: {credit}. Otwiera jego stronę',
  'Picture: {title}': 'Obraz: {title}',
  'Pictures in answers': 'Obrazy w odpowiedziach',
  'Show the picture of the Wikipedia article an answer used, with its author and licence (Online lookup on; off saves data).':
    'Pokazuje obraz z artykułu w Wikipedii użytego w odpowiedzi, z autorem i licencją (wyszukiwanie online włączone; wyłączone oszczędza dane).',
  'The live camera is off, so I can’t see anything right now. Tap the camera button to take a photo, or switch Seeing on in Context (top right), then ask again.':
    'Aparat na żywo jest wyłączony, więc teraz nic nie widzę. Dotknij przycisku aparatu, aby zrobić zdjęcie, albo włącz „Wzrok” w „Kontekst” (prawy górny róg), a potem zapytaj ponownie.',
  'Switch Seeing on in Context (top right) to turn the camera on.':
    'Włącz „Wzrok” w „Kontekst” (prawy górny róg), aby włączyć aparat.',
  'Switch Seeing on in Context (top right) so I can see.':
    'Włącz „Wzrok” w „Kontekst” (prawy górny róg), żebym mógł widzieć.',
  'On iPhone the live camera works while Sidekick is open: switch Seeing on in Context (top right), then ask what it sees or ask it to watch for something. iPhone apps can’t film in the background, so nothing is recorded while it is closed and there is no video; what the camera saw while open is kept as pictures in your memory (not while Off the record). A photo you take is kept if Remember photos is on.':
    'Na iPhonie aparat na żywo działa, gdy Sidekick jest otwarty: włącz „Wzrok” w „Kontekst” (prawy górny róg), a potem zapytaj, co widzi, albo poproś, by na coś uważał. Aplikacje na iPhonie nie mogą nagrywać w tle, więc nic nie jest nagrywane, gdy aplikacja jest zamknięta, i nie ma wideo; to, co aparat widział przy otwartej aplikacji, zostaje jako obrazy w Twojej pamięci (nie przy „Poufne”). Zrobione zdjęcie zostaje zachowane, jeśli „Zapamiętuj zdjęcia” jest włączone.',
  'This iPhone has too little memory to watch with the camera while I answer. Ask what I see instead, with Seeing on in Context.':
    'Ten iPhone ma za mało pamięci, by wypatrywać czegoś aparatem, gdy odpowiadam. Zapytaj zamiast tego, co widzę, z włączonym „Wzrok” w „Kontekst”.',
  'I won’t help find where a private person lives, or other private details about someone. I haven’t searched for it.':
    'Nie pomagam ustalać, gdzie mieszka osoba prywatna, ani szukać innych prywatnych danych o kimś. Niczego nie wyszukałem.',
  'I couldn’t check that search, so I haven’t sent it. Please ask again.':
    'Nie udało się sprawdzić tego wyszukiwania, więc go nie wysłano. Zapytaj jeszcze raz.',
  'That isn’t saved on this phone, and it isn’t something the web would have, so I haven’t searched for it.':
    'Tego nie ma zapisanego w tym telefonie i nie jest to coś, co można znaleźć w internecie, więc niczego nie wyszukano.',
  'Saved on this phone: “{note}”': 'Zapisane w tym telefonie: „{note}”',
  'I won’t search for that.': 'Nie będę tego szukać.',
  'For well-known people, I could answer with the Wikipedia download in Settings → Offline knowledge.':
    'O znanych osobach mogę odpowiedzieć po pobraniu Wikipedii w Ustawienia → Wiedza offline.',
  '{name} is in your contacts, with no address saved.':
    '{name} jest w Twoich kontaktach, ale bez zapisanego adresu.',
  'It won’t go back by itself at {time}. Switch it back yourself, or ask me for a reminder.':
    'O {time} nie wróci to samo do poprzedniego stanu. Przełącz to z powrotem lub poproś mnie o przypomnienie.',
  'Your phone hides what some notifications say from me ({apps}). Open the app to read them.':
    'Telefon ukrywa przede mną treść niektórych powiadomień ({apps}). Otwórz aplikację, aby je przeczytać.',
  'every day': 'codziennie',
  'Monday to Friday': 'od poniedziałku do piątku',
  'every month': 'co miesiąc',
  'every year': 'co rok',
  'every month on day {n}': 'co miesiąc, dnia {n}',
  'every week: {day}': 'co tydzień: {day}',
  'first {when}': 'pierwszy raz {when}',
  'Sends {when}': 'Wysyłka: {when}',
  'Set up this routine?': 'Ustawić tę rutynę?',
  'until {when}': 'do: {when}',
  '(or its last day)': '(lub ostatniego dnia)',
  'no day or time, so I won’t remind you': 'bez dnia i godziny, więc nie przypomnę',
  'This version of Sidekick can’t see your call history.':
    'Ta wersja Sidekicka nie widzi historii połączeń.',
  'With notification access, under Settings → Connections → Notifications, I can read out missed-call notifications. Your Phone app has the full list.':
    'Z dostępem do powiadomień (Ustawienia → Połączenia → Powiadomienia) mogę odczytywać powiadomienia o nieodebranych połączeniach. Pełna lista jest w aplikacji Telefon.',
  'I see no notification from your phone app that answers this. Your Phone app has the full list.':
    'Nie widzę powiadomienia z aplikacji telefonu, które by na to odpowiadało. Pełna lista jest w aplikacji Telefon.',
  'Your phone app’s notifications show:': 'Powiadomienia z aplikacji telefonu pokazują:',
  'This version of Sidekick can’t see your call history, so I can’t tell who rang last. Tell me who to call.':
    'Ta wersja Sidekicka nie widzi historii połączeń, więc nie wiem, kto dzwonił ostatnio. Powiedz, do kogo zadzwonić.',
  'Sidekick can get things wrong. Check anything important.':
    'Sidekick może się mylić. Sprawdzaj wszystko, co ważne.',
};

export default table;
