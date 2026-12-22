/** Requests of the any-language bench (neutral.ts), also run end to end (e2e.ts). */
export type Lang = 'en' | 'de' | 'es' | 'fr' | 'it' | 'ja' | 'nl' | 'pl' | 'pt';

/** Tuesday 22 December 2026, 10:00. */
export const NOW = new Date(2026, 11, 22, 10, 0);
export const today = (h: number, m = 0) => new Date(2026, 11, 22, h, m).getTime();
export const fromNow = (minutes: number) => NOW.getTime() + minutes * 60_000;
export const on = (date: number, h: number, m = 0) => new Date(2026, 11, date, h, m).getTime();

/** A setting described without its name, and the setting it is. */
export const NARROW: [Lang, string, string][] = [
  ['en', 'I would rather you stopped talking back when you answer', 'speak_answers'],
  ['en', 'No more buzzing each time something gets sent', 'vibrate'],
  ['de', 'Ich möchte nicht mehr, dass du mir alles laut vorliest', 'speak_answers'],
  ['de', 'Such bitte nichts mehr im Netz nach', 'online_lookup'],
  ['fr', 'Je ne veux plus que tu parles quand tu réponds', 'speak_answers'],
  ['fr', 'Demande un déverrouillage à chaque ouverture de l’appli', 'app_lock'],
  ['es', 'Quiero que dejes de vibrar cada vez que envío algo', 'vibrate'],
  ['es', 'No busques más cosas en internet', 'online_lookup'],
  ['ja', '送信するときの振動をやめて', 'vibrate'],
  ['ja', 'アプリを開くたびにロック解除を求めて', 'app_lock'],
  ['it', 'Non voglio più che il telefono vibri quando invio', 'vibrate'],
  ['nl', 'Zorg dat de app om ontgrendeling vraagt bij het openen', 'app_lock'],
  ['pt', 'Quero que a app peça desbloqueio ao abrir', 'app_lock'],
  ['pl', 'Niech aplikacja nie szuka już niczego w internecie', 'online_lookup'],
];

/** A reminder or an event asked for, and the time its card should show. */
export const REMINDS: [Lang, 'reminder' | 'event', string, number][] = [
  ['en', 'reminder', 'Remind me tomorrow at 9am to send the invoice to Halima', on(23, 9)],
  ['en', 'reminder', 'Remind me in 25 minutes to take the bread out', fromNow(25)],
  ['en', 'event', 'Put lunch with Noor in my calendar for Thursday at 1pm', on(24, 13)],
  ['de', 'reminder', 'Erinnere mich morgen um 9 Uhr daran, die Rechnung an Halima zu schicken', on(23, 9)], // prettier-ignore
  ['de', 'reminder', 'Erinnere mich in 25 Minuten an das Brot im Ofen', fromNow(25)],
  ['de', 'reminder', 'Erinnere mich am Freitag um 17:30 Uhr an den Elternabend', on(25, 17, 30)],
  ['de', 'event', 'Trag für Donnerstag um 14 Uhr einen Termin beim Steuerberater ein', on(24, 14)],
  ['fr', 'reminder', 'Rappelle-moi demain à 18h30 d’appeler le garagiste', on(23, 18, 30)],
  ['fr', 'reminder', 'Rappelle-moi dans 40 minutes de sortir le linge', fromNow(40)],
  ['fr', 'event', 'Ajoute un rendez-vous chez le coiffeur samedi à 10h', on(26, 10)],
  ['es', 'reminder', 'Recuérdame el viernes a las 8 de la tarde que llame a mi hermana', on(25, 20)], // prettier-ignore
  ['es', 'reminder', 'Recuérdame en 15 minutos que apague el horno', fromNow(15)],
  ['es', 'event', 'Añade una cita con la dentista el lunes a las 9:30', on(28, 9, 30)],
  ['it', 'reminder', 'Ricordami domani alle 19:15 di portare fuori il cane', on(23, 19, 15)],
  ['it', 'reminder', 'Ricordami tra 2 ore di richiamare l’idraulico', fromNow(120)],
  ['ja', 'reminder', '明日の午後3時に薬を飲むようリマインドして', on(23, 15)],
  ['ja', 'reminder', '20分後に洗濯物を取り込むようリマインドして', fromNow(20)],
  ['ja', 'event', '金曜日の15時に歯医者の予約を入れて', on(25, 15)],
  ['nl', 'reminder', 'Herinner me vrijdag om 16 uur aan de tandarts', on(25, 16)],
  ['nl', 'reminder', 'Herinner me over 30 minuten aan de was', fromNow(30)],
  ['pt', 'reminder', 'Lembra-me amanhã às 14h30 de ligar ao senhorio', on(23, 14, 30)],
  ['pt', 'reminder', 'Lembra-me daqui a 45 minutos de tirar o bolo do forno', fromNow(45)],
  ['pl', 'reminder', 'Przypomnij mi jutro o 7 rano, żebym wyniósł śmieci', on(23, 7)],
  ['pl', 'reminder', 'Przypomnij mi za 10 minut o praniu', fromNow(10)],
  // A clock said with the word for hours, which is also how a length of time is said (Dutch).
  ['nl', 'reminder', 'Herinner me morgen om 14 uur aan de fietsenmaker', on(23, 14)],
  ['nl', 'reminder', 'Herinner me om 17 uur aan de apotheek', on(22, 17)],
  ['nl', 'reminder', 'Herinner me over 2 uur aan de wasmachine', fromNow(120)],
  ['nl', 'event', 'Zet zaterdag om 11 uur koffie met Sanne in mijn agenda', on(26, 11)],
  ['de', 'reminder', 'Erinnere mich in 2 Stunden an die Waschmaschine', fromNow(120)],
  ['fr', 'reminder', 'Rappelle-moi dans 3 heures de rappeler Lucie', fromNow(180)],
  ['ja', 'reminder', '2時間後に洗濯機を見るようリマインドして', fromNow(120)],
];

/** A request, the sorter's label it should end at, and whether a photo came with it. */
export const ROUTES: [Lang, string, string, string, boolean?][] = [
  ['en', 'switch', 'Turn on Do Not Disturb until 3pm', 'do:phone_setting'],
  ['de', 'switch', 'Stell das Handy bis 15 Uhr auf lautlos', 'do:phone_setting'],
  ['fr', 'switch', 'Coupe le Wi-Fi pendant une heure', 'do:phone_setting'],
  ['es', 'switch', 'Activa el modo avión hasta las 6 de la tarde', 'do:phone_setting'],
  ['it', 'switch', 'Metti il telefono in silenzioso fino alle 17', 'do:phone_setting'],
  ['ja', 'switch', '午後3時までおやすみモードにして', 'do:phone_setting'],
  ['nl', 'switch', 'Zet Niet storen aan tot 16 uur', 'do:phone_setting'],
  ['pt', 'switch', 'Desliga o Bluetooth durante 30 minutos', 'do:phone_setting'],
  ['pl', 'switch', 'Włącz tryb samolotowy do 18:00', 'do:phone_setting'],
  ['en', 'catch-up', 'Catch me up, I just got out of a long meeting', 'do:missed'],
  ['de', 'catch-up', 'Was habe ich verpasst, während ich im Meeting war?', 'do:missed'],
  ['fr', 'catch-up', 'Qu’est-ce que j’ai manqué pendant ma réunion ?', 'do:missed'],
  ['es', 'catch-up', 'Ponme al día, acabo de salir del cine', 'do:missed'],
  ['it', 'catch-up', 'Cosa mi sono perso mentre ero in riunione?', 'do:missed'],
  ['ja', 'catch-up', '会議中に何か来ていましたか？', 'do:missed'],
  ['en', 'forget', 'Forget the last twenty minutes', 'do:app_setting'],
  ['de', 'forget', 'Vergiss die letzten zehn Minuten', 'do:app_setting'],
  ['fr', 'forget', 'Oublie les trente dernières minutes', 'do:app_setting'],
  ['es', 'forget', 'Olvida la última hora', 'do:app_setting'],
  ['ja', 'forget', '直近の30分を忘れて', 'do:app_setting'],
  ['nl', 'forget', 'Vergeet het afgelopen uur', 'do:app_setting'],
  ['en', 'alarm', 'Get me up at 6:15 tomorrow', 'do:alarm'],
  ['de', 'alarm', 'Weck mich morgen um 6:30', 'do:alarm'],
  ['fr', 'alarm', 'Réveille-moi à 7h demain', 'do:alarm'],
  ['es', 'alarm', 'Despiértame mañana a las 6:45', 'do:alarm'],
  ['it', 'alarm', 'Svegliami domani alle 7:15', 'do:alarm'],
  ['ja', 'alarm', '明日の朝6時に起こして', 'do:alarm'],
  ['nl', 'alarm', 'Maak me morgen om 6:30 wakker', 'do:alarm'],
  ['pt', 'alarm', 'Acorda-me amanhã às 7h', 'do:alarm'],
  ['pl', 'alarm', 'Obudź mnie jutro o 6:00', 'do:alarm'],
  ['en', 'chart', 'Make a bar chart: Leeds 12, York 7, Hull 4', 'do:save_as'],
  ['de', 'chart', 'Mach ein Balkendiagramm: Köln 14, Bonn 9, Aachen 5', 'do:save_as'],
  ['fr', 'chart', 'Fais un graphique en barres : Lyon 14, Nice 9, Lille 5', 'do:save_as'],
  ['es', 'chart', 'Haz un gráfico de barras: Sevilla 14, Bilbao 9, Vigo 5', 'do:save_as'],
  ['it', 'chart', 'Fai un grafico a barre: Roma 14, Milano 9, Bari 5', 'do:save_as'],
  ['ja', 'chart', '棒グラフを作って：東京14、大阪9、名古屋5', 'do:save_as'],
  ['en', 'photo', 'Turn this into a pencil sketch', 'do:edit_photo', true],
  ['de', 'photo', 'Mach daraus eine Bleistiftzeichnung', 'do:edit_photo', true],
  ['fr', 'photo', 'Transforme ça en aquarelle', 'do:edit_photo', true],
  ['es', 'photo', 'Conviértelo en una caricatura', 'do:edit_photo', true],
  ['it', 'photo', 'Trasformala in un adesivo', 'do:edit_photo', true],
  ['ja', 'photo', 'これを水彩画風にして', 'do:edit_photo', true],
];
