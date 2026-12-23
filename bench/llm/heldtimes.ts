/**
 * Held-out: spoken times and repeats, from the argument step to the card (repeats-lib.ts). The
 * second one, written on 23 Dec 2026 after the first one's wrong ones were fixed as a class (it is in
 * repeats.ts now) and before it was run once; it is not to be used to
 * change them. When it has been, it is a tuning set and a new one is written. A wrong day, time
 * or end is never acceptable; "asked" is counted apart. By name only (bench=heldtimes).
 */
import { scoreCards, type Case } from './repeats-lib';

jest.mock('@/engine/llm', () => ({ askLlm: jest.fn(), sidePromptCold: () => false, sidePromptState: () => 'kept' })); // prettier-ignore

const R = 'reminder';
const CASES: Case[] = [
  ['en', R, 'Every Thursday at half past four in the afternoon remind me to collect the veg box', 'thu 16:30'],
  ['en', R, 'Remind me every evening at quarter past nine to lock the shed', 'daily 21:15'],
  ['en', R, 'On the 12th of each month at 10am remind me to submit my hours', 'monthly:12 10:00'],
  ['en', R, 'Weekdays at five to nine in the morning remind me to join the stand-up', 'weekdays 08:55'],
  ['en', 'alarm', 'Set an alarm for ten to seven every weekday', 'weekdays 06:50'],
  ['en', 'alarm', 'Alarm at half eight on Saturdays and Sundays', 'weekend 08:30'],
  ['en', 'routine', 'Every weekday at 7:45 tell me what the traffic is like', 'weekdays 07:45'],
  ['en', R, 'Remind me at 8pm every day until 5 January to do my stretches', 'daily 20:00 until 2027-01-05'],
  ['en', R, 'Every second Friday at noon remind me to invoice Tom', 'ask'],
  ['de', R, 'Jeden Sonntagabend um acht erinnere mich ans Tellerputzen', 'sun 20:00'],
  ['de', R, 'Erinnere mich täglich um Viertel nach sieben am Morgen ans Gießen', 'daily 07:15'],
  ['de', R, 'Jeden Montag um halb fünf nachmittags erinnere mich ans Training', 'mon 16:30'],
  ['de', 'alarm', 'Stell mir für jeden Samstag einen Wecker auf neun Uhr', 'sat 09:00'],
  ['de', 'alarm', 'Weck mich von Montag bis Freitag um Viertel vor sieben', 'weekdays 06:45'],
  ['de', R, 'Am 3. jedes Monats um 9 Uhr erinnere mich an die Miete', 'monthly:3 09:00'],
  ['de', 'routine', 'Jeden Morgen um 7:30 lies mir das Wetter vor', 'daily 07:30'],
  ['de', R, 'Alle drei Wochen dienstags um 15 Uhr an die Haarpflege erinnern', 'ask'],
  ['fr', R, 'Chaque samedi à onze heures du matin rappelle-moi de laver la voiture', 'sat 11:00'],
  ['fr', R, 'Rappelle-moi tous les soirs à vingt-deux heures de fermer les volets', 'daily 22:00'],
  ['fr', R, 'Chaque lundi à huit heures et quart du matin rappelle-moi le cahier', 'mon 08:15'],
  ['fr', 'alarm', 'Réveille-moi tous les jours à six heures et demie', 'daily 06:30'],
  ['fr', R, 'Le 25 de chaque mois à 14h rappelle-moi de payer la nounou', 'monthly:25 14:00'],
  ['fr', R, 'Un mercredi sur deux à 16h rappelle-moi le judo', 'ask'],
  ['fr', R, 'Rappelle-moi jeudi à 16h d’arroser les plantes', '2026-12-24 16:00'],
  ['es', R, 'Cada viernes a las seis y media de la tarde recuérdame comprar el pan', 'fri 18:30'],
  ['es', R, 'Recuérdame todos los días a las ocho menos cuarto de la mañana la pastilla', 'daily 07:45'],
  ['es', 'alarm', 'Despiértame de lunes a viernes a las siete y diez', 'weekdays 07:10'],
  ['es', R, 'Todos los martes a las 21:00 recuérdame bajar la basura', 'tue 21:00'],
  ['es', R, 'Cada dos días a las 10 recuérdame regar', 'ask'],
  ['es', R, 'Recuérdame cada día a las 9 hasta el 31 de enero tomar el jarabe', 'daily 09:00 until 2027-01-31'],
  ['it', R, 'Ogni domenica alle sei di sera ricordami di chiamare la nonna', 'sun 18:00'],
  ['it', R, 'Ogni mattina alle otto e un quarto ricordami la pillola', 'daily 08:15'],
  ['it', 'alarm', 'Svegliami dal lunedì al venerdì alle sette meno un quarto', 'weekdays 06:45'],
  ['it', R, 'Ogni mercoledì alle quattro del pomeriggio ricordami il catechismo', 'wed 16:00'],
  ['it', R, 'Il 15 di ogni mese alle 10 ricordami la bolletta', 'monthly:15 10:00'],
  ['it', R, 'Ricordami venerdì alle 15 di ritirare la giacca', '2026-12-25 15:00'],
  ['pt', R, 'Toda terça às oito da noite me lembra da reunião do prédio', 'tue 20:00'],
  ['pt', R, 'Lembra-me todos os dias às sete e meia da manhã de tomar o xarope', 'daily 07:30'],
  ['pt', 'alarm', 'Acorda-me aos sábados às nove e um quarto', 'sat 09:15'],
  ['pt', R, 'Todo dia 8 às 9h me lembra da mensalidade', 'monthly:8 09:00'],
  ['pt', R, 'Lembra-me de dois em dois dias às 18h de regar a horta', 'ask'],
  ['nl', R, 'Elke maandagochtend om half acht herinner me aan de vuilniszak', 'mon 07:30'],
  ['nl', R, 'Herinner me elke avond om tien uur aan de achterdeur', 'daily 22:00'],
  ['nl', 'alarm', 'Zet elke werkdag een wekker op vijf voor zeven', 'weekdays 06:55'],
  ['nl', R, 'Op de 20e van elke maand om 11 uur herinner me aan de huur', 'monthly:20 11:00'],
  ['nl', R, 'Om de drie dagen om 9 uur herinner me aan de varens', 'ask'],
  ['pl', R, 'Przypominaj mi w każdy poniedziałek o piątej po południu o angielskim', 'mon 17:00'],
  ['pl', R, 'Codziennie o ósmej wieczorem przypominaj mi o lekach', 'daily 20:00'],
  ['pl', 'alarm', 'Budź mnie od poniedziałku do piątku o szóstej', 'weekdays 06:00'],
  ['pl', R, 'Każdego 10. dnia miesiąca o 12:00 przypomnij mi o racie', 'monthly:10 12:00'],
  ['pl', R, 'Co drugi czwartek o 18:00 przypomnij mi o szachach', 'ask'],
  ['ja', R, '毎週日曜日の午後三時に部屋の掃除をリマインドして', 'sun 15:00'],
  ['ja', R, '毎朝七時十分に薬を飲むようリマインドして', 'daily 07:10'],
  ['ja', 'alarm', '平日は毎朝六時半に起こして', 'weekdays 06:30'],
  ['ja', R, '毎月5日の10時に家賃をリマインドして', 'monthly:5 10:00'],
  ['ja', R, '隔週の月曜日9時に会議をリマインドして', 'ask'],
  ['tr', R, 'Her pazar akşamı yedide annemi aramamı hatırlat', 'sun 19:00'],
  ['tr', R, 'Her gün saat 21:15’te ilacımı hatırlat', 'daily 21:15'],
  ['tr', 'alarm', 'Hafta içi her gün altı buçukta uyandır', 'weekdays 06:30'],
  ['tr', R, 'Her ayın 7’sinde saat 10:00’da kirayı hatırlat', 'monthly:7 10:00'],
  ['sv', R, 'Varje fredag klockan fem på eftermiddagen påminn mig om soporna', 'fri 17:00'],
  ['sv', R, 'Påminn mig varje dag halv åtta på morgonen om vitaminerna', 'daily 07:30'],
  ['sv', 'alarm', 'Väck mig varje lördag klockan nio', 'sat 09:00'],
  ['sv', R, 'Varannan tisdag klockan 18 påminn mig om kören', 'ask'],
]; // prettier-ignore

test('heldtimes', () => scoreCards('heldtimes', CASES), 600_000);
