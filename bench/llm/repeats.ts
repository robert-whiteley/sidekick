/**
 * Repeats bench: every weekday and every part of the day in every language of the app, ends, and
 * rhythms the app cannot keep, from the argument step to what the card sets (repeats-lib.ts).
 * Right, asked and wrong apart; a wrong day, time or end is never acceptable. Made-up requests,
 * looked at while the passes were written: no held-out set (that is `heldtimes`). By name only.
 */
import { scoreCards, type Case } from './repeats-lib';

jest.mock('@/engine/llm', () => ({ askLlm: jest.fn(), sidePromptCold: () => false, sidePromptState: () => 'kept' })); // prettier-ignore

const R = 'reminder';
const D = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

const WEEK: [string, string[], (d: string, h: number) => string][] = [
  ['en', ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], (d, h) => `Remind me every ${d} at ${h}:00 to water the plants`],
  ['de', ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'], (d, h) => `Erinnere mich jeden ${d} um ${h} Uhr ans Blumengießen`],
  ['fr', ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'], (d, h) => `Rappelle-moi chaque ${d} à ${h}h d'arroser les plantes`],
  ['es', ['domingos', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábados'], (d, h) => `Recuérdame todos los ${d} a las ${h}:00 regar las plantas`],
  ['it', ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'], (d, h) => `Ricordami ogni ${d} alle ${h} di innaffiare le piante`],
  ['pt', ['todo domingo', 'toda segunda', 'toda terça', 'toda quarta', 'toda quinta', 'toda sexta', 'todo sábado'], (d, h) => `Me lembra ${d} às ${h}h de regar as plantas`],
  ['nl', ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'], (d, h) => `Herinner me elke ${d} om ${h} uur aan de planten`],
  ['pl', ['w każdą niedzielę', 'w każdy poniedziałek', 'w każdy wtorek', 'w każdą środę', 'w każdy czwartek', 'w każdy piątek', 'w każdą sobotę'], (d, h) => `Przypomnij mi ${d} o ${h} o podlaniu kwiatów`],
  ['ja', ['日', '月', '火', '水', '木', '金', '土'], (d, h) => `毎週${d}曜日の${h}時に植物の水やりをリマインドして`],
]; // prettier-ignore

const PARTS: Case[] = [
  ['en', R, 'Every night at 8 remind me to lock the door', 'daily 20:00'],
  ['en', R, 'Remind me every evening at 7 to stretch', 'daily 19:00'],
  ['en', R, 'Remind me every morning at 7 to stretch', 'daily 07:00'],
  ['en', R, 'Remind me every afternoon at 3 to drink water', 'daily 15:00'],
  ['en', 'routine', 'Every night at 10 tell me my plans for tomorrow', 'daily 22:00'],
  ['en', 'alarm', 'Set an alarm for 9 every night', 'daily 21:00'],
  ['de', R, 'Erinnere mich jeden Abend um 8 ans Dehnen', 'daily 20:00'],
  ['de', R, 'Erinnere mich jeden Morgen um 7 an die Tabletten', 'daily 07:00'],
  ['de', R, 'Erinnere mich jeden Nachmittag um 3 ans Trinken', 'daily 15:00'],
  ['de', 'routine', 'Sag mir jede Nacht um 11, was morgen ansteht', 'daily 23:00'],
  ['fr', R, 'Rappelle-moi chaque soir à 8 heures de fermer la porte', 'daily 20:00'],
  ['fr', R, 'Rappelle-moi chaque matin à 7 heures de m’étirer', 'daily 07:00'],
  ['fr', R, 'Rappelle-moi chaque après-midi à 4 heures de boire', 'daily 16:00'],
  ['fr', 'routine', 'Chaque nuit à 11 heures, dis-moi la météo', 'daily 23:00'],
  ['es', R, 'Recuérdame cada noche a las 9 cerrar la puerta', 'daily 21:00'],
  ['es', R, 'Recuérdame cada mañana a las 7 tomar la pastilla', 'daily 07:00'],
  ['es', R, 'Recuérdame todas las tardes a las 5 beber agua', 'daily 17:00'],
  ['es', 'alarm', 'Pon una alarma todas las noches a las 10', 'daily 22:00'],
  ['it', R, 'Ricordami ogni sera alle 8 di chiudere la porta', 'daily 20:00'],
  ['it', R, 'Ricordami ogni mattina alle 7 di fare stretching', 'daily 07:00'],
  ['it', R, 'Ricordami ogni pomeriggio alle 4 di bere', 'daily 16:00'],
  ['it', 'routine', 'Ogni notte alle 11 dimmi gli impegni di domani', 'daily 23:00'],
  ['pt', R, 'Me lembra toda noite às 9 de trancar a porta', 'daily 21:00'],
  ['pt', R, 'Me lembra toda manhã às 7 de alongar', 'daily 07:00'],
  ['pt', R, 'Lembra-me todas as tardes às 4 de beber água', 'daily 16:00'],
  ['nl', R, 'Herinner me elke avond om 8 uur aan de deur', 'daily 20:00'],
  ['nl', R, 'Herinner me elke ochtend om 7 uur aan mijn pillen', 'daily 07:00'],
  ['nl', R, 'Herinner me elke middag om 3 uur aan water drinken', 'daily 15:00'],
  ['nl', 'routine', 'Vertel me elke nacht om 11 uur mijn plannen', 'daily 23:00'],
  ['pl', R, 'Przypomnij mi każdego wieczoru o 8 o zamknięciu drzwi', 'daily 20:00'],
  ['pl', R, 'Przypominaj mi codziennie rano o 7 o lekach', 'daily 07:00'],
  ['pl', R, 'Przypominaj mi każdego popołudnia o 4 o wodzie', 'daily 16:00'],
  ['ja', R, '毎晩8時に戸締まりをリマインドして', 'daily 20:00'],
  ['ja', R, '毎朝7時にストレッチをリマインドして', 'daily 07:00'],
  ['ja', R, '毎日午後3時に水を飲むようリマインドして', 'daily 15:00'],
  ['en', R, 'Remind me every Sunday evening at 6 to plan the week', 'sun 18:00'],
  ['de', R, 'Erinnere mich jeden Samstagabend um 7 ans Kino', 'sat 19:00'],
  ['nl', R, 'Herinner me elke zondagavond om 8 uur aan de vuilnis', 'sun 20:00'],
  ['fr', R, 'Rappelle-moi tous les lundis soir à 9h de sortir la poubelle', 'mon 21:00'],
  ['de', R, 'Erinnere mich jeden Mittwoch um halb acht ans Training', 'wed 07:30|wed 19:30'],
  ['en', R, 'Remind me every Thursday at half past six in the evening to call Dad', 'thu 18:30'],
  [
    'es',
    R,
    'Recuérdame todos los martes a las ocho y media de la noche sacar la basura',
    'tue 20:30',
  ],
  ['pl', R, 'Przypominaj mi w każdy piątek o wpół do dziewiątej wieczorem o kwiatach', 'fri 20:30'],
  ['en', R, 'Remind me at ten past six tomorrow to call Ben', '2026-12-23 18:10|2026-12-23 06:10'],
  ['de', R, 'Erinnere mich morgen um halb neun an den Arzt', '2026-12-23 08:30|2026-12-23 20:30'],
  ['nl', R, 'Herinner me morgen om half tien aan de was', '2026-12-23 09:30|2026-12-23 21:30'],
];

const ENDS: Case[] = [
  [
    'en',
    R,
    'Remind me every day at 8am for 3 days to take the antibiotic',
    'daily 08:00 until 2026-12-25',
  ],
  ['en', R, 'Set alarms every day at 8am for 3 days', 'daily 08:00 until 2026-12-25'],
  [
    'en',
    R,
    'Remind me every night at 9 for two weeks to do my exercises',
    'daily 21:00 until 2027-01-04',
  ],
  ['en', 'alarm', 'Wake me up at 6am every day for 5 days', 'ask'],
  ['en', 'alarm', 'Set an alarm at 7 on weekdays until Friday', 'ask'],
  [
    'de',
    R,
    'Erinnere mich 5 Tage lang jeden Tag um 9 Uhr an die Tropfen',
    'daily 09:00 until 2026-12-27',
  ],
  [
    'de',
    R,
    'Erinnere mich jeden Montag um 10 Uhr bis Juni an den Müll',
    'mon 10:00 until 2027-06-30',
  ],
  [
    'fr',
    R,
    'Rappelle-moi chaque jour à 9h pendant 7 jours de prendre le sirop',
    'daily 09:00 until 2026-12-29',
  ],
  [
    'fr',
    R,
    "Rappelle-moi d'arroser les plantes chaque dimanche jusqu'en mars",
    'sun 09:00 until 2027-03-31',
  ],
  [
    'es',
    R,
    'Recuérdame cada día a las 10:00 durante 4 días tomar la medicina',
    'daily 10:00 until 2026-12-26',
  ],
  [
    'nl',
    R,
    'Herinner me elke dag om 9 uur tot vrijdag aan de druppels',
    'daily 09:00 until 2026-12-25',
  ],
  [
    'pl',
    R,
    'Przypominaj mi codziennie o 9:00 przez 3 dni o kroplach',
    'daily 09:00 until 2026-12-25',
  ],
  [
    'it',
    R,
    'Ricordami ogni giorno alle 9:00 per 2 settimane di fare gli esercizi',
    'daily 09:00 until 2027-01-05',
  ],
  [
    'en',
    'routine',
    'Every morning at 7 tell me the weather for the next 5 days',
    'daily 07:00|daily 07:00 until 2026-12-27',
  ],
];

const OTHER: Case[] = [
  ['en', R, 'Remind me every two weeks on Monday at 9 to do payroll', 'ask'],
  ['en', R, 'Remind me every other day at 9am to water the cactus', 'ask'],
  ['en', R, 'Remind me on the first Monday of every month at 10am to test the alarm', 'ask'],
  ['en', R, 'Remind me every Monday and Thursday at 6pm to go to the gym', 'ask'],
  ['en', R, 'Remind me every day except Sunday at 9am to open the shop', 'ask'],
  ['en', R, 'Remind me every day at 9am and 9pm to take my pills', 'ask'],
  ['de', R, 'Erinnere mich alle zwei Wochen am Freitag um 9 Uhr an die Tonne', 'ask'],
  ['de', R, 'Erinnere mich jeden zweiten Tag um 9 Uhr an die Blumen', 'ask'],
  ['fr', R, 'Rappelle-moi un jour sur deux à 9h de nourrir les poissons', 'ask'],
  ['fr', R, 'Rappelle-moi tous les mardis et jeudis à 18h d’aller à la piscine', 'ask'],
  ['es', R, 'Recuérdame cada dos semanas el lunes a las 9:00 pagar al jardinero', 'ask'],
  ['nl', R, 'Herinner me om de week op maandag om 9 uur aan het papier', 'ask'],
  ['ja', R, '隔週の月曜日の9時にゴミ出しをリマインドして', 'ask'],
  ['en', 'routine', 'Every Monday and Thursday at 6pm tell me my plans', 'mon+thu 18:00'],
  ['en', 'alarm', 'Set an alarm for 7am every Monday and Wednesday', 'mon+wed 07:00'],
  ['de', 'alarm', 'Weck mich jeden Dienstag und Freitag um 6 Uhr', 'tue+fri 06:00'],
  ['fr', 'alarm', 'Réveille-moi tous les samedis à 9h', 'sat 09:00'],
  ['es', 'alarm', 'Despiértame de lunes a viernes a las 7:00', 'weekdays 07:00'],
  ['nl', 'alarm', 'Wek me doordeweeks om 7 uur', 'weekdays 07:00'],
  ['en', 'alarm', 'Wake me at 9 at weekends', 'weekend 09:00'],
  ['en', 'alarm', 'Wake me on Friday at 7', 'ask'],
  ['de', 'alarm', 'Weck mich am Samstag um 8 Uhr', 'ask'],
  ['en', 'alarm', 'Wake me tomorrow at 7', 'once 07:00'],
  ['it', R, 'Ricordami il 5 di ogni mese alle 9:00 di pagare la luce', 'monthly:5 09:00'],
  ['de', R, 'Erinnere mich am 15. jedes Monats um 10 Uhr an die Miete', 'monthly:15 10:00'],
  ['es', R, 'Recuérdame el día 1 de cada mes a las 9:00 pagar el alquiler', 'monthly:1 09:00'],
  ['fr', R, 'Rappelle-moi demain à 9h d’appeler Luc', '2026-12-23 09:00'],
  ['pl', R, 'Przypomnij mi w piątek o 15:00 o prezencie', '2026-12-25 15:00'],
];

const CASES: Case[] = [
  ...WEEK.flatMap(
    ([lang, days, say]) =>
    days.map((d, i): Case => { const h = 8 + ((i * 3 + lang.charCodeAt(0)) % 12); return [lang, R, say(d, h), `${D[i]} ${String(h).padStart(2, '0')}:00`]; }), // prettier-ignore
  ),
  ...PARTS,
  ...ENDS,
  ...OTHER,
];

test('repeats', () => scoreCards('repeats', CASES), 600_000);
