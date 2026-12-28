/**
 * Reminders and events for a day the request names (tomorrow, the day after, a weekday, a date),
 * from the argument step to the day, time, length and repeat on the card: right, asked or wrong,
 * never put together. The rows the phone got wrong come first (emulator, 23 Dec 2026: cards for
 * today), with rows that name no day, which must not be asked for one. HELD is scored once. By name only (bench=saiddays). The tests' engine is made to answer
 * as the phone's (jest/phone-engine.js); NO_PHONE_WORDS=1 is a phone with no words of its own,
 * which is what every phone was before phone-words.ts.
 */
import { askBeforeCall } from '@/engine/clarify-logic';
import { fillCall } from '@/engine/fill-call';
import { eventMinutes, eventRepeat } from '@/integrations/calendar-logic';
import { parseWhen } from '@/memory/followup-logic';

import { cardOf } from './reminder-card';
import { frac, Replay } from './replay';

jest.mock('@/engine/llm', () => ({ askLlm: jest.fn(), sidePromptCold: () => false, sidePromptState: () => 'kept' })); // prettier-ignore

/**
 * Tool, language, request, what the card may say ("|" between readings): the day with its clock
 * or "day", or "ask" for a date that cannot be, which must be asked about; for an event " +90" for its length when one is said, "weekly " first for a repeat.
 */
type Case = ['reminder' | 'event' | 'alarm', string, string, string];

const SEEN: Case[] = [
  // The phone's own rows.
  ['reminder', 'de', 'Erinnere mich morgen um 14 Uhr an die Wäsche', '2026-12-24 14:00'],
  ['reminder', 'ja', '明日の午後3時に薬を飲むようにリマインドして', '2026-12-24 15:00'],
  ['event', 'de', 'Trag morgen um 10 Uhr Physiotherapie für 45 Minuten ein', '2026-12-24 10:00 +45'],
  ['event', 'nl', 'Zet zaterdag om 11 uur koffie met Bruno in mijn agenda', '2026-12-26 11:00'],
  ['event', 'es', 'Añade una cena con Bruno el sábado a las 20:00 al calendario', '2026-12-26 20:00'],
  ['reminder', 'nl', 'Herinner me morgen om 14 uur aan de tandarts', '2026-12-24 14:00'],
  ['reminder', 'ja', '15時に会議があるとリマインドして', '2026-12-23 15:00'],
  ['event', 'en', 'Put choir practice in my calendar tomorrow at 6pm for 2 hours', '2026-12-24 18:00 +120'],
  ['reminder', 'fr', 'Rappelle-moi vendredi à 16 h de payer le loyer', '2026-12-25 16:00'],
  ['event', 'de', 'Trag am Samstag um 11 Uhr Kaffee mit Bruno in den Kalender ein', '2026-12-26 11:00'],
  ['reminder', 'pl', 'Przypomnij mi jutro o 9:00 o telefonie do banku', '2026-12-24 09:00'],
  ['reminder', 'en', 'Remind me on Thursday at 4pm to post the form', '2026-12-24 16:00'],
  ['reminder', 'de', 'Merk dir: Mein Termin beim Zahnarzt ist morgen', '2026-12-24 day'],
  // Mine, for tuning.
  ['event', 'en', 'Add a haircut the day after tomorrow at 15:30', '2026-12-25 15:30'],
  ['event', 'en', 'Put lunch with Ola in my calendar on 14 January at noon', '2027-01-14 12:00'],
  ['event', 'en', 'Add swimming at 5pm', '2026-12-23 17:00'],
  ['event', 'en', 'Put yoga in my calendar every Monday at 7pm', 'weekly 2026-12-28 19:00'],
  ['event', 'de', 'Neuer Termin übermorgen 16:30 Uhr Friseur', '2026-12-25 16:30'],
  ['event', 'de', 'Trag am 5. Januar um 8 Uhr den Ölwechsel ein', '2027-01-05 08:00'],
  ['event', 'de', 'Trag jeden Montag um 19 Uhr Yoga ein', 'weekly 2026-12-28 19:00'],
  ['event', 'de', 'Trag um 18 Uhr Schwimmen ein', '2026-12-23 18:00'],
  ['reminder', 'de', 'Erinnere mich übermorgen um 7:30 an den Müll', '2026-12-25 07:30'],
  ['event', 'fr', 'Ajoute un dîner après-demain à 20 h', '2026-12-25 20:00'],
  ['event', 'fr', 'Note le contrôle technique mardi à 9 h 30', '2026-12-29 09:30'],
  ['reminder', 'fr', 'Rappelle-moi demain à 8 h de sortir le chien', '2026-12-24 08:00'],
  ['event', 'es', 'Pon la revisión del coche pasado mañana a las 10:00', '2026-12-25 10:00'],
  ['reminder', 'es', 'Recuérdame mañana a las 18:30 recoger el paquete', '2026-12-24 18:30'],
  ['reminder', 'es', 'Recuérdame el 7 de enero a las 12:00 pagar el seguro', '2027-01-07 12:00'],
  ['event', 'it', 'Metti la cena con Rita domani alle 20:30', '2026-12-24 20:30'],
  ['reminder', 'it', 'Ricordami dopodomani alle 9:00 di chiamare l’idraulico', '2026-12-25 09:00'],
  ['event', 'pt', 'Adiciona consulta na segunda às 15h', '2026-12-28 15:00'],
  ['reminder', 'pt', 'Lembra-me amanhã às 7h de tirar o carro', '2026-12-24 07:00'],
  ['event', 'nl', 'Zet overmorgen om 13:15 de kapper in mijn agenda voor 30 minuten', '2026-12-25 13:15 +30'],
  ['reminder', 'nl', 'Herinner me maandag om 10 uur aan de huur', '2026-12-28 10:00'],
  ['event', 'pl', 'Dodaj fryzjera pojutrze o 17:00', '2026-12-25 17:00'],
  ['reminder', 'pl', 'Przypomnij mi w sobotę o 12:00 o praniu', '2026-12-26 12:00'],
  ['event', 'ja', '明後日の13時に美容院を予定に入れて', '2026-12-25 13:00'],
  ['event', 'ja', '1月8日の10時に健康診断をカレンダーに追加して', '2027-01-08 10:00'],
  ['reminder', 'tr', 'Yarın saat 14:00’te çamaşırları hatırlat', '2026-12-24 14:00'],
  ['event', 'sv', 'Lägg in frisören i övermorgon klockan 13:30', '2026-12-25 13:30'],
  // A weekday with its date, and dates that cannot be.
  ['event', 'en', 'Put the recital in my calendar on Sunday 14 March at 6pm', '2027-03-14 18:00'],
  ['event', 'de', 'Trag am Samstag, dem 23. Januar, um 12 Uhr den Flohmarkt ein', '2027-01-23 12:00'],
  ['reminder', 'en', 'Remind me on Monday 1 March at 9am to renew the pass', '2027-03-01 09:00'],
  ['event', 'en', 'Add a picnic on 30 February at 1pm', 'ask'],
  ['reminder', 'en', 'Remind me on 31 April to change the filter', 'ask'],
  ['reminder', 'fr', 'Rappelle-moi le 30 février à 9 h d’acheter des piles', 'ask'],
  ['reminder', 'en', 'Remind me every year on 31 June to test the alarm', 'ask'],
  ['event', 'es', 'Pon la boda el 29 de febrero a las 12:00', 'ask'],
  // Alarms: the phone takes no date for one, so another day than the next ring is told.
  ['alarm', 'en', 'Wake me the day after tomorrow at 7am', 'ask'],
  ['alarm', 'de', 'Weck mich morgen um 7 Uhr', '07:00'],
  ['alarm', 'de', 'Weck mich am Samstag um 8 Uhr', 'ask'],
  ['alarm', 'fr', 'Réveille-moi à 6 h 30', '06:30'],
  ['alarm', 'sv', 'Väck mig i övermorgon klockan 7:30', 'ask'],
]; // prettier-ignore

const HELD_FIRST: Case[] = [
  ['reminder', 'en', 'Tomorrow at 7:45 remind me to feed the neighbour’s cat', '2026-12-24 07:45'],
  ['reminder', 'en', 'Remind me the day after tomorrow at 2pm that the plumber is coming', '2026-12-25 14:00'],
  ['reminder', 'en', 'Can you remind me on Monday at 8am to hand in the keys', '2026-12-28 08:00'],
  ['event', 'en', 'Eye test tomorrow at 11:20, put it in my calendar', '2026-12-24 11:20'],
  ['event', 'en', 'Schedule a call with the school on Tuesday at 1pm for 20 minutes', '2026-12-29 13:00 +20'],
  ['event', 'en', 'Add the parents’ evening on 21 January at 6pm', '2027-01-21 18:00'],
  ['event', 'en', 'Book gym time in my calendar at 8pm for an hour', '2026-12-23 20:00 +60'],
  ['reminder', 'de', 'Kannst du mich morgen um 17 Uhr ans Blumengießen erinnern?', '2026-12-24 17:00'],
  ['reminder', 'de', 'Übermorgen um 11 Uhr daran erinnern, das Paket abzuholen', '2026-12-25 11:00'],
  ['reminder', 'de', 'Sag mir am Montag um 9 Uhr, dass ich die Schlüssel abgeben muss', '2026-12-28 09:00'],
  ['reminder', 'de', 'Erinnere mich am 12. Januar um 15 Uhr an die Steuer', '2027-01-12 15:00'],
  ['event', 'de', 'Morgen 13 Uhr Mittagessen mit Jana, bitte in den Kalender', '2026-12-24 13:00'],
  ['event', 'de', 'Leg für übermorgen 18:15 Uhr Elternabend an, 90 Minuten', '2026-12-25 18:15 +90'],
  ['event', 'de', 'Dienstag um 8 Uhr Werkstatt in den Kalender schreiben', '2026-12-29 08:00'],
  ['event', 'de', 'Trag um 20 Uhr Chorprobe ein', '2026-12-23 20:00'],
  ['reminder', 'fr', 'Demain à 18 h, rappelle-moi d’arroser les plantes', '2026-12-24 18:00'],
  ['reminder', 'fr', 'Rappelle-moi après-demain à 14 h de récupérer le colis', '2026-12-25 14:00'],
  ['reminder', 'fr', 'Préviens-moi lundi à 10 h 15 pour rendre les clés', '2026-12-28 10:15'],
  ['reminder', 'fr', 'Rappelle-moi le 12 janvier à 9 h pour les impôts', '2027-01-12 09:00'],
  ['event', 'fr', 'Mets un déjeuner avec Zoé demain à 13 h', '2026-12-24 13:00'],
  ['event', 'fr', 'Réunion après-demain à 11 h pendant 2 heures, ajoute-la au calendrier', '2026-12-25 11:00 +120'],
  ['event', 'fr', 'Ajoute le garagiste samedi à 8 h 30', '2026-12-26 08:30'],
  ['event', 'fr', 'Ajoute le spectacle du 21 janvier à 19 h', '2027-01-21 19:00'],
  ['reminder', 'es', 'Avísame mañana a las 17:00 de regar las plantas', '2026-12-24 17:00'],
  ['reminder', 'es', 'Pasado mañana a las 14:30 recuérdame ir a por el paquete', '2026-12-25 14:30'],
  ['reminder', 'es', 'Recuérdame el lunes a las 9:00 devolver las llaves', '2026-12-28 09:00'],
  ['event', 'es', 'Apunta comida con Zoe mañana a las 14:00', '2026-12-24 14:00'],
  ['event', 'es', 'Crea una reunión pasado mañana a las 11:00 de 45 minutos', '2026-12-25 11:00 +45'],
  ['event', 'es', 'Pon el taller el martes a las 8:30 en el calendario', '2026-12-29 08:30'],
  ['event', 'es', 'Añade la función del 21 de enero a las 19:00', '2027-01-21 19:00'],
  ['reminder', 'it', 'Domani alle 17:00 ricordami di annaffiare le piante', '2026-12-24 17:00'],
  ['reminder', 'it', 'Avvisami dopodomani alle 14:00 per il pacco', '2026-12-25 14:00'],
  ['reminder', 'it', 'Ricordami lunedì alle 9:15 di restituire le chiavi', '2026-12-28 09:15'],
  ['reminder', 'it', 'Ricordami il 12 gennaio alle 10:00 delle tasse', '2027-01-12 10:00'],
  ['event', 'it', 'Segna un pranzo con Zoe domani alle 13:00', '2026-12-24 13:00'],
  ['event', 'it', 'Aggiungi la riunione dopodomani alle 11:30 per 2 ore', '2026-12-25 11:30 +120'],
  ['event', 'it', 'Metti il meccanico martedì alle 8:00 in calendario', '2026-12-29 08:00'],
  ['reminder', 'pt', 'Amanhã às 17h me lembra de regar as plantas', '2026-12-24 17:00'],
  ['reminder', 'pt', 'Lembra-me depois de amanhã às 14h de levantar a encomenda', '2026-12-25 14:00'],
  ['reminder', 'pt', 'Me avisa segunda-feira às 9h para devolver as chaves', '2026-12-28 09:00'],
  ['event', 'pt', 'Marca um almoço com a Zoe amanhã às 13h', '2026-12-24 13:00'],
  ['event', 'pt', 'Agenda uma reunião depois de amanhã às 11h por 45 minutos', '2026-12-25 11:00 +45'],
  ['event', 'pt', 'Põe a oficina no calendário sábado às 8h30', '2026-12-26 08:30'],
  ['event', 'pt', 'Adiciona o concerto de 21 de janeiro às 19h', '2027-01-21 19:00'],
  ['reminder', 'nl', 'Morgen om 17 uur een herinnering om de planten water te geven', '2026-12-24 17:00'],
  ['reminder', 'nl', 'Herinner me overmorgen om 14:00 aan het pakket', '2026-12-25 14:00'],
  ['reminder', 'nl', 'Zeg me dinsdag om 9 uur dat ik de sleutels moet inleveren', '2026-12-29 09:00'],
  ['reminder', 'nl', 'Herinner me 12 januari om 15 uur aan de belasting', '2027-01-12 15:00'],
  ['event', 'nl', 'Plan morgen om 13 uur een lunch met Zoë', '2026-12-24 13:00'],
  ['event', 'nl', 'Voeg overmorgen om 11 uur een overleg toe van 2 uur', '2026-12-25 11:00 +120'],
  ['event', 'nl', 'Zondag om 19:30 het toneelstuk in de agenda', '2026-12-27 19:30'],
  ['reminder', 'pl', 'Jutro o 17:00 przypomnij mi o podlaniu kwiatów', '2026-12-24 17:00'],
  ['reminder', 'pl', 'Przypomnij mi pojutrze o 14:00, żeby odebrać paczkę', '2026-12-25 14:00'],
  ['reminder', 'pl', 'Daj mi znać w poniedziałek o 9:00, że mam oddać klucze', '2026-12-28 09:00'],
  ['event', 'pl', 'Wpisz obiad z Zosią jutro o 13:00', '2026-12-24 13:00'],
  ['event', 'pl', 'Dodaj spotkanie pojutrze o 11:00 na 45 minut', '2026-12-25 11:00 +45'],
  ['event', 'pl', 'Zapisz warsztat we wtorek o 8:30', '2026-12-29 08:30'],
  ['event', 'pl', 'Dodaj koncert 21 stycznia o 19:00', '2027-01-21 19:00'],
  ['reminder', 'ja', '明日の17時に花に水をやるよう知らせて', '2026-12-24 17:00'],
  ['reminder', 'ja', '明後日の午後2時に荷物の受け取りをリマインドして', '2026-12-25 14:00'],
  ['reminder', 'ja', '月曜日の9時に鍵を返すって教えて', '2026-12-28 09:00'],
  ['reminder', 'ja', '1月12日の15時に税金のことをリマインドして', '2027-01-12 15:00'],
  ['event', 'ja', '明日の13時に由美とランチを予定に入れて', '2026-12-24 13:00'],
  ['event', 'ja', '明後日の11時から2時間、打ち合わせを追加して', '2026-12-25 11:00 +120'],
  ['event', 'ja', '火曜日の8時半に車の点検をカレンダーに入れて', '2026-12-29 08:30'],
  ['reminder', 'tr', 'Yarın saat 17:00’de çiçekleri sulamamı hatırlat', '2026-12-24 17:00'],
  ['event', 'tr', 'Takvime yarın 13:00’e Zeynep ile öğle yemeği ekle', '2026-12-24 13:00'],
  ['event', 'tr', 'Pazartesi 9:00’a servis randevusu ekle', '2026-12-28 09:00'],
  ['reminder', 'sv', 'Påminn mig imorgon klockan 17:00 om blommorna', '2026-12-24 17:00'],
  ['event', 'sv', 'Lägg in lunch med Zoe imorgon klockan 13:00', '2026-12-24 13:00'],
  ['event', 'sv', 'Boka verkstaden på tisdag klockan 8:30 i kalendern', '2026-12-29 08:30'],
  // A weekday with its date.
  ['event', 'en', 'Quiz night is Saturday 6 February at 7:30pm, add it to my calendar', '2027-02-06 19:30'],
  ['event', 'en', 'Can you schedule the boiler service for Tuesday, January 19th at 10am', '2027-01-19 10:00'],
  ['reminder', 'en', 'On Thursday 8 April at noon remind me to send the form', '2027-04-08 12:00'],
  ['event', 'de', 'Am Freitag, 26. Februar, 20 Uhr Kabarett in den Kalender', '2027-02-26 20:00'],
  ['event', 'fr', 'Ajoute la brocante du samedi 23 janvier à 10 h', '2027-01-23 10:00'],
  ['reminder', 'es', 'Recuérdame el miércoles 10 de febrero a las 16:00 llevar las muestras', '2027-02-10 16:00'],
  ['event', 'it', 'Aggiungi il saggio di domenica 14 marzo alle 17:00', '2027-03-14 17:00'],
  ['event', 'pt', 'Marca a feira no sábado, 6 de fevereiro, às 9h', '2027-02-06 09:00'],
  ['event', 'nl', 'Zet dinsdag 19 januari om 10 uur de monteur in de agenda', '2027-01-19 10:00'],
  ['event', 'pl', 'Dodaj kabaret w piątek 26 lutego o 20:00', '2027-02-26 20:00'],
  ['event', 'ja', '2月6日土曜日の19時にクイズ大会を予定に入れて', '2027-02-06 19:00'],
  // Dates that cannot be, or are another weekday than the one said.
  ['event', 'en', 'Schedule the inspection for April 31st at 11am', 'ask'],
  ['reminder', 'en', 'Please remind me on 29 February at 10am to send the card', 'ask'],
  ['reminder', 'en', 'Remind me every year on 30 February to check the tyres', 'ask'],
  ['event', 'en', 'Add the sale on Monday 6 February at 9am', 'ask'],
  ['event', 'de', 'Trag am 31. Juni um 15 Uhr das Sommerfest ein', 'ask'],
  ['event', 'fr', 'Mets la visite le 31 septembre à 14 h', 'ask'],
  ['reminder', 'es', 'Avísame el 30 de febrero a las 8:00 de llamar al banco', 'ask'],
  ['reminder', 'it', 'Ricordami il 31 aprile alle 9:00 della bolletta', 'ask'],
  ['event', 'pt', 'Agenda o rastreio para 31 de novembro às 11h', 'ask'],
  ['event', 'nl', 'Zet 31 april om 14:00 de rondleiding in mijn agenda', 'ask'],
  ['reminder', 'pl', 'Przypomnij mi 30 lutego o 12:00 o przeglądzie', 'ask'],
  ['event', 'ja', '6月31日の15時に見学を予定に入れて', 'ask'],
  ['alarm', 'en', 'Set an alarm for 6:15 on Sunday', 'ask'],
  ['alarm', 'en', 'I need an alarm tomorrow at 5:40am', '05:40'],
  ['alarm', 'de', 'Stell den Wecker für übermorgen auf 5:45 Uhr', 'ask'],
  ['alarm', 'fr', 'Mets un réveil demain à 6 h 15', '06:15'],
  ['alarm', 'fr', 'Mets une alarme à 7 h dimanche', 'ask'],
  ['alarm', 'es', 'Pon una alarma mañana a las 6:50', '06:50'],
  ['alarm', 'es', 'Despiértame el lunes a las 7:00', 'ask'],
  ['alarm', 'it', 'Metti la sveglia per dopodomani alle 6:30', 'ask'],
  ['alarm', 'nl', 'Zet de wekker voor morgen om 6:45', '06:45'],
  ['alarm', 'pl', 'Obudź mnie pojutrze o 8:00', 'ask'],
  ['alarm', 'pt', 'Põe um alarme para as 7:20 de amanhã', '07:20'],
  ['alarm', 'ja', '明後日の朝7時にアラームをかけて', 'ask'],
  ['alarm', 'tr', 'Cumartesi 8:30 için alarm kur', 'ask'],
]; // prettier-ignore

/** Held back since 27 December, written after the misses of the first set were fixed: scored once. */
const HELD: Case[] = [
  ['reminder', 'en', 'Remind me the day after tomorrow at 6:40am to defrost the soup', '2026-12-25 06:40'],
  ['event', 'en', 'Put the boiler service in on Wednesday 13 January at 2pm for 90 minutes', '2027-01-13 14:00 +90'],
  ['event', 'en', 'Add bowling next Tuesday at half past seven in the evening', '2026-12-29 19:30'],
  ['reminder', 'en', 'Remind me on 3 March at 9am to renew the passport', '2027-03-03 09:00'],
  ['event', 'en', 'Block out 5pm tomorrow for a call with the landlord, 20 minutes', '2026-12-24 17:00 +20'],
  ['event', 'en', 'Put the raffle in for November 31st at 6pm', 'ask'],
  ['alarm', 'en', 'Alarm for 5:05 tomorrow morning', '05:05'],
  ['alarm', 'en', 'Wake me on Monday at 6am', 'ask'],
  ['reminder', 'de', 'Denk bitte morgen um 11 Uhr daran, dass ich den Vermieter anrufe', '2026-12-24 11:00'],
  ['reminder', 'de', 'Erinner mich übermorgen um 16:15 Uhr ans Rezept', '2026-12-25 16:15'],
  ['event', 'de', 'Sonntag um 10 Uhr Brunch bei Mia, bitte in den Kalender', '2026-12-27 10:00'],
  ['event', 'de', 'Mittwoch, 20. Januar, 15 Uhr Elterngespräch eintragen', '2027-01-20 15:00'],
  ['event', 'de', 'Trag nächste Woche Dienstag um 13 Uhr den Reifenwechsel ein', '2026-12-29 13:00'],
  ['event', 'de', 'Trag jeden Donnerstag um 18 Uhr Badminton ein', 'weekly 2026-12-24 18:00'],
  ['event', 'de', 'Leg am 30. Februar um 9 Uhr einen Termin an', 'ask'],
  ['alarm', 'de', 'Wecker morgen früh um 6:20', '06:20'],
  ['alarm', 'de', 'Weck mich am Sonntag um 9 Uhr', 'ask'],
  ['reminder', 'ja', '明後日の午前11時に荷物の受け取りをリマインドして', '2026-12-25 11:00'],
  ['event', 'ja', '木曜日の10時半に面接をカレンダーに追加して', '2026-12-24 10:30'],
  ['event', 'ja', '来週の水曜日の14時に打ち合わせを入れて', '2026-12-30 14:00'],
  ['event', 'ja', '1月18日の19時に夕食会を予定に入れて', '2027-01-18 19:00'],
  ['reminder', 'ja', '明日の夜8時に洗剤を買うよう教えて', '2026-12-24 20:00'],
  ['event', 'ja', '毎週火曜日の7時にヨガを予定に入れて', 'weekly 2026-12-29 07:00'],
  ['event', 'ja', '4月31日の13時に花見を入れて', 'ask'],
  ['alarm', 'ja', '明日の朝5時50分に起こして', '05:50'],
  ['reminder', 'nl', 'Herinner me overmorgen om 9 uur aan de huisarts', '2026-12-25 09:00'],
  ['reminder', 'nl', 'Herinner me morgen om 18:45 aan het eten', '2026-12-24 18:45'],
  ['event', 'nl', 'Zet zondag om 15 uur koffie bij oma in de agenda', '2026-12-27 15:00'],
  ['event', 'nl', 'Plan de keuring op 11 februari om 10:30', '2027-02-11 10:30'],
  ['event', 'nl', 'Zet volgende week donderdag om 12 uur de lunch met Bas erin', '2026-12-31 12:00'],
  ['event', 'nl', 'Zet elke woensdag om 20 uur repetitie in mijn agenda', 'weekly 2026-12-23 20:00|weekly 2026-12-30 20:00'],
  ['alarm', 'nl', 'Maak me overmorgen om 7 uur wakker', 'ask'],
  ['reminder', 'es', 'Recuérdame pasado mañana a las 9:15 sacar al perro', '2026-12-25 09:15'],
  ['event', 'es', 'Apunta el domingo a las 14:00 comida con los abuelos', '2026-12-27 14:00'],
  ['event', 'es', 'Anota el 22 de enero a las 17:30 la reunión de vecinos', '2027-01-22 17:30'],
  ['event', 'es', 'Pon el jueves a las 9 y media la revisión del gas', '2026-12-24 09:30'],
  ['event', 'es', 'Pon natación todos los viernes a las 18:00', 'weekly 2026-12-25 18:00'],
  ['reminder', 'es', 'Recuérdame el 31 de junio a las 10:00 la matrícula', 'ask'],
  ['alarm', 'es', 'Despiértame mañana a las 5:55', '05:55'],
  ['reminder', 'fr', 'Rappelle-moi après-demain à 17 h de prendre le pain', '2026-12-25 17:00'],
  ['event', 'fr', 'Mets dimanche à 11 h 15 la visite du musée', '2026-12-27 11:15'],
  ['event', 'fr', 'Ajoute le mercredi 17 février à 16 h le rendez-vous chez l’orthodontiste', '2027-02-17 16:00'],
  ['event', 'fr', 'Ajoute demain à 14 h un appel avec Inès pendant 30 minutes', '2026-12-24 14:00 +30'],
  ['event', 'fr', 'Ajoute la danse tous les samedis à 10 h', 'weekly 2026-12-26 10:00'],
  ['reminder', 'fr', 'Rappelle-moi le 31 avril à 8 h la taxe', 'ask'],
  ['alarm', 'fr', 'Réveille-moi après-demain à 6 h', 'ask'],
  ['reminder', 'pl', 'Przypomnij mi jutro o 13:30 o odbiorze paczki', '2026-12-24 13:30'],
  ['event', 'pl', 'Wpisz w niedzielę o 12:00 obiad u rodziców', '2026-12-27 12:00'],
  ['event', 'pl', 'Dodaj 9 lutego o 11:00 wizytę u okulisty', '2027-02-09 11:00'],
  ['event', 'pl', 'Dodaj pojutrze o 18 kino z Olą', '2026-12-25 18:00'],
  ['alarm', 'pl', 'Obudź mnie jutro o 6:10', '06:10'],
  ['reminder', 'it', 'Ricordami domani alle 12:45 di spegnere il forno', '2026-12-24 12:45'],
  ['event', 'it', 'Segna domenica alle 13 il pranzo da zia Pia', '2026-12-27 13:00'],
  ['event', 'it', 'Segna il 25 gennaio alle 9:30 il colloquio', '2027-01-25 09:30'],
  ['event', 'it', 'Metti dopodomani alle 18 l’aperitivo', '2026-12-25 18:00'],
  ['alarm', 'it', 'Svegliami sabato alle 7:30', 'ask'],
  ['reminder', 'pt', 'Lembra-me depois de amanhã às 10h30 de ligar à escola', '2026-12-25 10:30'],
  ['event', 'pt', 'Marca no domingo às 16h o jogo com o Tiago', '2026-12-27 16:00'],
  ['event', 'pt', 'Marca o dia 19 de janeiro às 11h a vistoria', '2027-01-19 11:00'],
  ['event', 'pt', 'Põe amanhã às 19h jantar com a Rita', '2026-12-24 19:00'],
  ['alarm', 'pt', 'Acorda-me amanhã às 6h45', '06:45'],
  ['event', 'tr', 'Yarın 16:30’da kuaför randevusu ekle', '2026-12-24 16:30'],
  ['reminder', 'tr', 'Cuma günü 10:00’da faturayı hatırlat', '2026-12-25 10:00'],
  ['event', 'sv', 'Lägg in middag hos Eva på lördag klockan 18', '2026-12-26 18:00'],
  ['reminder', 'sv', 'Påminn mig i morgon klockan 8:15 om soporna', '2026-12-24 08:15'],
  ['event', 'da', 'Sæt frisør i kalenderen i morgen kl. 14', '2026-12-24 14:00'],
]; // prettier-ignore

const two = (n: number) => String(n).padStart(2, '0');

type Ask = (prompt: string, system: string, maxTokens: number) => Promise<string>;

/** What an event came to on its card, the way the tool's handler makes it (tools.ts). */
async function eventOf(q: string, now: Date, ask: Ask) {
  // prettier-ignore
  const g = await fillCall(q, 'event', { ask, now });
  if (!g?.args || g.tool !== 'event') return { got: '', args: g?.args, asked: g?.error ?? 'no call' }; // prettier-ignore
  const a = g.args as Record<string, unknown>;
  const first = askBeforeCall('event', a, q, { chatEmpty: true, now });
  if (first) return { got: '', args: a, asked: 'ask' in first ? first.ask : 'who' };
  const w = parseWhen(String(a.when ?? ''), now);
  if (!w) return { got: '', args: a, asked: 'when' };
  const at = new Date(w.at);
  const day = `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}`;
  const minutes = eventMinutes(a.minutes, String(a.when ?? ''), q, w.at, now, a.remind);
  const repeat = eventRepeat(a.repeat);
  const start = `${repeat ? `${repeat} ` : ''}${day} ${w.allDay ? 'day' : `${two(at.getHours())}:${two(at.getMinutes())}`}`; // prettier-ignore
  return { got: `${start} +${w.allDay ? 0 : minutes}`, args: a };
}

/** The time an alarm is set for, with the days it repeats on, or what is said instead. */
async function alarmOf(q: string, now: Date, ask: Ask) {
  const g = await fillCall(q, 'alarm', { ask, now });
  if (!g?.args || g.tool !== 'alarm') return { got: '', args: g?.args, asked: g?.error ?? 'no call' }; // prettier-ignore
  const a = g.args as Record<string, unknown>;
  const first = askBeforeCall('alarm', a, q, { chatEmpty: true, now });
  if (first || !a.time) return { got: '', args: a, asked: first && 'ask' in first ? first.ask : 'time' }; // prettier-ignore
  return { got: `${a.time}${a.days ? ` ${a.days}` : ''}`, args: a };
}

test('the day a request names is the day on the card', async () => {
  const rp = new Replay();
  // Wednesday 23 December 2026, 10:12, as on the phone that got them wrong.
  const now = new Date(2026, 11, 23, 10, 12);
  const cases = [
    ...[...SEEN, ...HELD_FIRST].map((c) => ({ c, held: false })),
    ...HELD.map((c) => ({ c, held: true })),
  ];
  const rows: { id: string; tool: string; lang: string; how: string; held: boolean; q: string; want: string; got: string; asked?: string; args: unknown }[] = []; // prettier-ignore
  for (const [n, { c, held }] of cases.entries()) {
    const [tool, lang, q, want] = c;
    if (held && process.env.BENCH_NO_HELD) continue;
    const id = `${lang}-${n}`;
    const model = rp.ask(id);
    const ask: Ask = (p, s, x) => model(p, s, x);
    const r =
      tool === 'event'
        ? await eventOf(q, now, ask)
        : tool === 'alarm'
          ? await alarmOf(q, now, ask)
          : await cardOf('reminder', q, now, ask);
    // An hour, when no length is said.
    const wanted = want.split('|').map((w) => (tool === 'event' && !w.includes('+') ? `${w} +60` : w)); // prettier-ignore
    const asks = String((r as { asked?: string }).asked ?? '');
    const how =
      want === 'ask'
        ? r.got
          ? 'wrong'
          : /^There is no | is a \w+day\.|^An alarm can only /.test(asks)
            ? 'right'
            : 'asked'
        : !r.got
          ? 'asked'
          : wanted.includes(r.got)
            ? 'right'
            : 'wrong';
    rows.push({ id, tool, lang, how, held, q, want, ...r });
  }
  const n = (held: boolean, how: string) => rows.filter((r) => r.held === held && r.how === how);
  const line = (held: boolean) =>
    `wrong ${n(held, 'wrong').length}, right ${frac(n(held, 'right').length, rows.filter((r) => r.held === held).length)}, asked ${n(held, 'asked').length}`;
  const langs = [...new Set(rows.map((r) => r.lang))].map((l) => {
    const of = (how: string) => n(true, how).filter((r) => r.lang === l).length;
    return `${l} ${of('wrong')}/${of('right')}/${of('asked')}`;
  });
  rp.finish(() => ({
    line: `saiddays: held out ${line(true)}; seen ${line(false)}`,
    result: {
      log: [
        `held out by language (wrong/right/asked): ${langs.join(', ')}`,
        ...rows.map((r) => `case ${r.id}${r.held ? ' held' : ''} ${r.tool}: ${r.how} ${r.got || `- [${r.asked}]`} (want ${r.want}) ${r.q} ${r.how === 'right' ? '' : JSON.stringify(r.args)}`), // prettier-ignore
      ],
      rows,
    },
  }));
});
