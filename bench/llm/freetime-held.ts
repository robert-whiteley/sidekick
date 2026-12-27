/**
 * Held back for bench/llm/freetime.ts: written on 23 Dec 2026 before any of the fix, scored once
 * when the code was settled, and not used to change it.
 */
import type { FreeCase } from './freetime';

export const FREE_HELD: FreeCase[] = [
  ['free', 'en', 'Do I have any time tomorrow evening?', { part: 'evening' }],
  ['free', 'en', 'Is my Thursday morning still open?', { part: 'morning' }],
  ['free', 'en', 'What gaps do I have on Monday?'],
  ['free', 'de', 'Bin ich übermorgen am Nachmittag frei?', { part: 'afternoon' }],
  ['free', 'de', 'Wann hätte ich am Montag Zeit für einen Kaffee?'],
  ['free', 'es', '¿Tengo la tarde libre el martes?', { part: 'afternoon' }],
  ['free', 'fr', "Est-ce que j'ai du temps mercredi après-midi ?", { part: 'afternoon' }],
  ['free', 'it', 'Domani mattina sono libero?', { part: 'morning' }],
  ['free', 'pt', 'Quando é que tenho tempo na sexta-feira?'],
  ['free', 'nl', 'Wanneer heb ik morgen tijd?'],
  ['free', 'pl', 'Czy mam jutro wolne popołudnie?', { part: 'afternoon' }],
  ['free', 'ja', '明日の午前中は空いてる?', { part: 'morning' }],
  ['events', 'en', 'What have I got on tomorrow afternoon?'],
  ['events', 'en', 'When is the school play?'],
  ['events', 'de', 'Was steht am Freitag an?'],
  ['events', 'es', '¿Qué reuniones tengo mañana?'],
  ['events', 'fr', "Qu'est-ce que j'ai de prévu jeudi ?"],
  ['events', 'it', 'A che ora ho il dentista?'],
  ['events', 'nl', 'Welke afspraken heb ik morgenmiddag?'],
  ['events', 'ja', '金曜日の予定を教えて'],
  ['move', 'en', 'Push the interview back to 11', { clock: '11:00' }],
  ['move', 'en', 'Put the budget call at 2 instead', { clock: '14:00' }],
  ['move', 'de', 'Verleg das Meeting auf 16 Uhr', { clock: '16:00' }],
  ['move', 'es', 'Pasa la reunión a las 17:00', { clock: '17:00' }],
  ['move', 'fr', 'Décale le rendez-vous à 15h', { clock: '15:00' }],
  ['move', 'it', 'Sposta la riunione alle 18', { clock: '18:00' }],
  ['move', 'nl', 'Verzet de vergadering naar 14:30', { clock: '14:30' }],
  ['hours', 'en', 'My working day begins at 7:45', { setting: 'work_hours_start', value: '07:45' }],
  ['hours', 'en', 'Change the end of my working hours to 18:00', { setting: 'work_hours_end', value: '18:00' }], // prettier-ignore
  ['hours', 'de', 'Stell den Beginn meiner Arbeitszeit auf 9:15', { setting: 'work_hours_start', value: '09:15' }], // prettier-ignore
  ['hours', 'es', 'Pon el final de mi horario de trabajo a las 16:30', { setting: 'work_hours_end', value: '16:30' }], // prettier-ignore
  ['hours', 'fr', 'Mes heures de travail commencent à 8h15, règle-le', { setting: 'work_hours_start', value: '08:15' }], // prettier-ignore
  ['hours', 'nl', 'Zet het begin van mijn werktijd op 8:45', { setting: 'work_hours_start', value: '08:45' }], // prettier-ignore
  ['near', 'en', 'Remind me at 8:30 to log my working hours', { tools: ['reminder'] }],
  ['near', 'en', 'Wake me at 8:30 on work days', { tools: ['alarm'] }],
  ['near', 'de', 'Erinnere mich um 17 Uhr an die Arbeitszeiten', { tools: ['reminder'] }],
  ['near', 'es', 'Pon una reunión de trabajo mañana a las 8:30', { tools: ['event'] }],
  ['near', 'fr', 'Rappelle-moi de partir du travail à 18h', { tools: ['reminder'] }],
];
