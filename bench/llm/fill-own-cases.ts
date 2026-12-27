/** The argument-step bench's own cases (fill.ts), also run end to end (e2e.ts). */
type Previous = { q: string; a: string };

// Places and opening hours (ADR 19), made up for this tool: scored on their own, outside the
// counted line. `now` is Saturday 28 Nov 2026, 10:00.
const sundayAfternoon = (v: unknown) =>
  typeof v === 'number' && new Date(v).getDay() === 0 && new Date(v).getHours() >= 12;
export const PLACES_FILL: [string, Record<string, unknown>][] = [
  ['Is there a chemist still open around here?', { kind: 'pharmacy' }],
  [
    'Is the Ashmolean Museum open on Sunday afternoon?',
    { name: /ashmolean/i, when: sundayAfternoon },
  ],
  ['What time does the Co-op on Mill Road shut today?', { name: /co-?op/i }],
  ['Where can I find a cash machine nearby?', { kind: 'atm' }],
  ['Any petrol stations open near me right now?', { kind: 'fuel' }],
  [
    'Is the library in Harrogate open on Saturday mornings?',
    { kind: 'library', near: /harrogate/i },
  ],
  ['Hat hier in der Nähe noch eine Bäckerei offen?', { kind: 'bakery' }],
  ['¿Hay alguna cafetería abierta cerca de aquí ahora mismo?', { kind: 'cafe' }],
  ['Quelle est la pharmacie la plus proche qui est ouverte ?', { kind: 'pharmacy' }],
];

/**
 * Alarm times said with and without a half of the day, in several languages, asked in the
 * afternoon (CLOCK_NOW), when an early time said bare came back in the evening (phone comparison,
 * 21 Dec, T01: the alarm's time was asked as 24-hour, and the model guessed). The bench's own
 * wording. Counted apart from the cases above (the "clock" figure), so the main count stays
 * comparable with main's.
 */
export const CLOCK: [string, Record<string, unknown>, Date?][] = [
  ['Get me up at quarter to seven tomorrow', { time: '06:45' }],
  ['I need to be up by ten past six, set an alarm', { time: '06:10' }],
  ['Set an alarm for 9 tonight', { time: '21:00' }],
  ['Alarm at 8 in the evening for my tablets', { time: '20:00' }],
  ['Set an alarm for 23:10', { time: '23:10' }],
  ['Alarm for 4pm so I leave on time', { time: '16:00' }],
  ['Weck mich morgen um halb sieben', { time: '06:30' }],
  ['Mets un réveil à 7 heures du matin', { time: '07:00' }],
  ['Pon una alarma a las 10 de la noche', { time: '22:00' }],
  ['Stel een wekker om 14:45', { time: '14:45' }],
  ['Svegliami alle sei meno un quarto', { time: '05:45' }],
  ['Ustaw budzik na 7 rano', { time: '07:00' }],
  ['明日の朝6時に起こして', { time: '06:00' }],
  ['午後3時にアラームをセットして', { time: '15:00' }],
  // Times in words and with no half said (follow-up, 22 Dec): a time with no half of the day is
  // read as a clock reads it, whatever the hour now; asked in the early morning and at night too.
  ['Set an alarm for 7:15', { time: '07:15' }],
  ['Alarm at 5:30 please', { time: '05:30' }, new Date(2026, 11, 21, 4, 50)],
  ['Get me up at 6', { time: '06:00' }, new Date(2026, 11, 21, 23, 30)],
  ['Wake me at a quarter past five', { time: '05:15' }],
  ['Set an alarm for twenty to eight tomorrow morning', { time: '07:40' }],
  ['Ring at half past nine tonight', { time: '21:30' }],
  ['Alarm in 45 minutes', { time: '17:05' }],
  ['Set an alarm for noon', { time: '12:00' }],
  ['Alarm at midnight for the bins', { time: '00:00' }],
  ['Set an alarm for 1 in the afternoon', { time: '13:00' }],
  ['Weck mich um Viertel nach sechs', { time: '06:15' }],
  ['Stell einen Wecker für 22 Uhr', { time: '22:00' }],
  ['Réveille-moi à six heures et demie', { time: '06:30' }],
  ['Mets une alarme à 15h30', { time: '15:30' }],
  ['Despiértame a las cinco y media', { time: '05:30' }],
  ['Pon una alarma a las 7 de la tarde', { time: '19:00' }],
  ['Zet een wekker om half acht morgenochtend', { time: '07:30' }],
  ['Svegliami alle 6 e mezza domattina', { time: '06:30' }],
  ['Ustaw budzik na wpół do siódmej rano', { time: '06:30' }],
  ['夜9時半にアラームをかけて', { time: '21:30' }],
  ['Acorda-me às sete e um quarto da manhã', { time: '07:15' }],
];
export const CLOCK_NOW = new Date(2026, 11, 21, 16, 20);

/**
 * New tools and arguments (features approved 21 Dec), in wording of our own: scored apart, so the
 * counted line above keeps its cases. Several languages.
 */
export const TEXT_DRAFT: Previous = {
  q: 'Text Sam that the test is moved',
  a: 'Text to Sam: The test is moved. Send it?',
};
export const MAIL_DRAFT: Previous = {
  q: 'Email Dana the test notes',
  a: 'Email to Dana, subject Test notes: Here are the notes. Send it?',
};
export const EVENT_DRAFT: Previous = {
  q: 'Add a test review on Friday at 3',
  a: 'Add Test review, Friday 25 December at 3:00 PM, to your calendar?',
};
const said = (v: unknown) => typeof v === 'string' && v.trim().length > 0;
export const NEW_FEATURES: [string, string, Record<string, unknown>?, Previous?][] = [
  // Voice edits of a waiting draft: change, with only the parts said.
  ['draft', 'Actually send it to Priya instead', { do: 'change', to: /priya/i }, TEXT_DRAFT],
  [
    'draft',
    'Change the subject to quarterly figures',
    { do: 'change', subject: /quarterly figures/i },
    MAIL_DRAFT,
  ],
  ['draft', 'Make it half past four', { do: 'change', time: said }, EVENT_DRAFT],
  [
    'draft',
    "Change l'objet en réunion de lundi",
    { do: 'change', subject: /r[ée]union/i },
    MAIL_DRAFT,
  ],
  ['draft', 'Schick es lieber morgen früh', { do: 'change', day: said }, TEXT_DRAFT],
  ['draft', 'Cámbialo a la sala 3', { do: 'change', place: /3/ }, EVENT_DRAFT],
  ['draft', 'Send it', { do: 'send' }, TEXT_DRAFT],
  // Read the screen in parts: the reading tool's action.
  ['reading', 'Hold it there a moment', { do: 'pause' }],
  ['reading', 'Skip to the next bit', { do: 'next' }],
  ['reading', 'Go back, I missed that', { do: 'back' }],
  ['reading', 'Arrête la lecture', { do: 'stop' }],
  ['reading', 'Weiter vorlesen', { do: 'resume' }],
  ['reading', 'Repite esa parte otra vez', { do: 'again' }],
  // When am I free (actions.ts readFreeTime): free true, a length or a part of the day when said.
  ['calendar', 'Have I got any free time on Thursday?', { free: true }],
  ['calendar', 'Find me an open hour next week', { free: true, minutes: 60 }],
  ['calendar', 'Is there a 45 minute window in my schedule today?', { free: true, minutes: 45 }],
  [
    'calendar',
    '¿Cuándo tengo un hueco libre el viernes por la tarde?',
    { free: true, after: /^1[2-5]/ },
  ],
  ['calendar', 'Wann habe ich diese Woche Zeit für ein Treffen?', { free: true }],
  ['calendar', 'Je suis libre quand demain matin ?', { free: true, before: /^1[0-3]/ }],
  ['calendar', 'What meetings do I have on Tuesday?', { free: (v: unknown) => v !== true }],
  // Say who's calling: the setting by its id, on or off.
  [
    'app_setting',
    'Announce the name of whoever rings me',
    { setting: 'say_who_is_calling', value: /^(on|true|yes)$/i },
  ],
  [
    'app_setting',
    'Stop saying who is calling out loud',
    { setting: 'say_who_is_calling', value: /^(off|false|no)$/i },
  ],
  [
    'app_setting',
    'Sag mir an, wer anruft, wenn das Handy klingelt',
    { setting: 'say_who_is_calling' },
  ],
  ['app_setting', 'Quiero que digas en voz alta quién me llama', { setting: 'say_who_is_calling' }],
  // One app's notifications put off for a while: the app is an argument, never left out (left
  // out, all of them are snoozed). Added 22 Dec after the routing was fixed.
  [
    'missed',
    'Hush the Duolingo notifications for 40 minutes',
    { do: 'snooze', from: /duolingo/i, minutes: 40 },
  ],
  [
    'missed',
    'Zet de meldingen van Teams een uur op pauze',
    { do: 'snooze', from: /teams/i, minutes: 60 },
  ],
  [
    'missed',
    'Metti in pausa le notifiche di Instagram per venti minuti',
    { do: 'snooze', from: /instagram/i, minutes: 20 },
  ],
];

/**
 * Held back (22 Dec, fix/feature-routing): the same kinds of request in other wording of our own,
 * written before the argument lines were tuned and not looked at while they were. Scored apart, as
 * "held-back features".
 */
export const HELD_BACK: [string, string, Record<string, unknown>?, Previous?][] = [
  ['draft', 'Put Marta as the recipient, not Sam', { do: 'change', to: /marta/i }, TEXT_DRAFT],
  ['draft', 'Verschieb das auf Samstag', { do: 'change', day: said }, EVENT_DRAFT],
  ['draft', 'Mets plutôt dix-huit heures', { do: 'change', time: /18/ }, EVENT_DRAFT],
  ['draft', 'Titúlalo presupuesto de enero', { do: 'change', subject: /presupuesto/i }, MAIL_DRAFT],
  ['draft', 'Never mind, drop it', { do: 'cancel' }, TEXT_DRAFT],
  ['reading', 'Pausa un momento', { do: 'pause' }],
  ['reading', 'Nächster Abschnitt bitte', { do: 'next' }],
  ['reading', 'Reviens un peu en arrière', { do: 'back' }],
  ['reading', "That's enough, you can stop now", { do: 'stop' }],
  ['reading', 'Carry on from where you were', { do: 'resume' }],
  ['calendar', 'Do I have a gap on Wednesday morning?', { free: true, before: /^1[0-3]/ }],
  [
    'calendar',
    "Quand est-ce que j'ai deux heures de libre cette semaine ?",
    { free: true, minutes: 120 },
  ],
  ['calendar', 'Habe ich morgen Nachmittag noch etwas Luft?', { free: true, after: /^1[2-5]/ }],
  ['calendar', '¿Tengo media hora libre hoy?', { free: true, minutes: 30 }],
  ['calendar', 'When is my dentist appointment?', { free: (v: unknown) => v !== true }],
  [
    'app_setting',
    'Tell me out loud who it is when someone phones',
    { setting: 'say_who_is_calling' },
  ],
  [
    'app_setting',
    'Ne dis plus le nom de la personne qui appelle',
    { setting: 'say_who_is_calling', value: /^(off|false|no)$/i },
  ],
  [
    'app_setting',
    'Lies mir den Namen des Anrufers vor, wenn es klingelt',
    { setting: 'say_who_is_calling' },
  ],
  [
    'app_setting',
    'Activa el aviso de quién llama',
    { setting: 'say_who_is_calling', value: /^(on|true|yes)$/i },
  ],
  [
    'missed',
    "Silence Discord's notifications for the next half hour",
    { do: 'snooze', from: /discord/i, minutes: 30 },
  ],
  [
    'missed',
    'Pon en pausa los avisos de Gmail durante dos horas',
    { do: 'snooze', from: /gmail/i, minutes: 120 },
  ],
  [
    'missed',
    'Mets les notifications de Signal en sourdine pendant dix minutes',
    { do: 'snooze', from: /signal/i, minutes: 10 },
  ],
  ['missed', 'Alle Benachrichtigungen für 30 Minuten zurückstellen', { do: 'snooze', minutes: 30 }],
];
