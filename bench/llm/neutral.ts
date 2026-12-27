/**
 * Any-language bench: three places where code used to read English words in the request
 * (docs/ENGLISH-ONLY-AUDIT.md), each run as the app runs it, on requests in several languages,
 * scored by language:
 * - week: a week of plans told in one breath. It must be seen as a list (long-input.ts
 *   isListInput), its answer's lines dated, and the card's reminders put on the right day at the
 *   right hour: an evening thing said with a bare hour ("at 7") must not land in the morning;
 * - end: a phone setting switched until a time or for a length of time (setting-end.ts
 *   settingEndRead, which tools.ts settingControlAsked puts on the control): where the change
 *   ends, and no end when none is said;
 * - narrow: a setting of the app described without its name (fill-call.ts fillCall): the right
 *   setting, though the first prompt lists only the settings nearest the request.
 * And, for the medium list of the audit (fix/english-only-medium):
 * - remind: a reminder or a calendar event with its time, through the argument step (fillCall):
 *   the time the card would show, in each language (M1);
 * - consent: a line that asks whether notes or a recording are all right, and the reply to it
 *   (consent.ts): asked or not, agreed or not (M11);
 * - route: requests the sorter's pick was repaired for with English words (decideRequest): a
 *   phone setting switched until a time, a catch-up, a stretch of time to forget, a chart, a
 *   change to a photo sent (M5, M13);
 * - span: a question about a past day or part of a day whose span the model is asked for
 *   (tools-logic.ts wantsModelRange): asked at all, and the right day (M9).
 * And, for what was left of the list (fix/english-only-rest):
 * - span also has stretches with no day's name (yesterday, last week, last month: M9);
 * - remind also has Dutch clock times said with the word for hours ("om 14 uur": M1);
 * - length: a calendar event with its length said (calendar-logic.ts eventMinutes: M15);
 * - repeat: a reminder that repeats, and one that does not (the argument's repeat: M7);
 * - route also has an alarm asked for as being woken (M8).
 * Made up for this bench, in its own wording; none of these requests is in a prompt or a unit
 * test. By name only (bench=neutral); not part of the counted benches. The file runs on a commit
 * from before the fixes too (what it calls that is not there yet is left out), which is how the
 * "before" numbers in docs/BENCH.md were taken.
 */
import { answerNotes, inQuestionLanguage, questionLineOf } from '@/engine/answer-tail';
import { decideRequest } from '@/engine/decide';
import { decisionLabel } from '@/engine/decide-logic';
import * as alarmWords from '@/engine/alarm-words-logic';
import { fillCall } from '@/engine/fill-call';
import { askLlm } from '@/engine/llm';
import * as longInput from '@/engine/long-input';
import { systemPrompt } from '@/engine/prompts';
import * as toolsLogic from '@/engine/tools-logic';
import * as calendarLogic from '@/integrations/calendar-logic';
import * as settingEnd from '@/integrations/setting-end';
import * as consent from '@/memory/consent';
import { parseWhen } from '@/memory/followup-logic';
import { parseTimeRangeRules } from '@/memory/time-range';

import { fromNow, type Lang, NARROW, NOW, REMINDS, ROUTES, today } from './neutral-cases';
import { frac, Replay } from './replay';

jest.mock('@/engine/llm', () => ({
  askLlm: jest.fn(),
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));

type Ask = (prompt: string, system: string, maxTokens: number) => Promise<string>;

/** A thing of the week: what its reminder's title holds, the day of the month, the hour and minute. */
type Thing = [RegExp, number, number, number];

const things = (plumber: RegExp, eyes: RegExp, drinks: RegExp, sofa: RegExp): Thing[] => [
  [plumber, 23, 8, 0],
  [eyes, 24, 16, 30],
  [drinks, 25, 19, 0],
  [sofa, 26, 11, 0],
];

const WEEKS: [Lang, string, Thing[]][] = [
  [
    'en',
    'Right, this week: Wednesday the plumber is here at 8, Thursday I have the optician at 4:30pm, Friday at 7 it is the leaving drinks for Marta, and Saturday at 11 we pick up the new sofa. Which of these am I likely to lose track of?',
    things(/plumber/i, /optician/i, /drinks|marta/i, /sofa/i),
  ],
  [
    'de',
    'Diese Woche ist voll: Mittwoch kommt um 8 Uhr der Klempner, Donnerstag um 16:30 Uhr bin ich beim Augenarzt, Freitag um 7 ist Martas Abschiedsumtrunk und Samstag um 11 holen wir das neue Sofa ab. Was davon vergesse ich am ehesten?',
    things(/klempner/i, /augenarzt/i, /abschied|marta/i, /sofa/i),
  ],
  [
    'fr',
    'Semaine chargée : mercredi le plombier passe à 8 h, jeudi j’ai l’ophtalmo à 16h30, vendredi à 7 h c’est le pot de départ de Marta, et samedi à 11 h on va chercher le nouveau canapé. Qu’est-ce que je risque d’oublier ?',
    things(/plombier/i, /ophtalmo/i, /pot|marta/i, /canap/i),
  ],
  [
    'es',
    'Esta semana viene cargada: el miércoles viene el fontanero a las 8, el jueves tengo oculista a las 16:30, el viernes a las 7 es la despedida de Marta y el sábado a las 11 recogemos el sofá nuevo. ¿Qué se me va a olvidar?',
    things(/fontanero/i, /oculista/i, /despedida|marta/i, /sof[aá]/i),
  ],
  [
    'it',
    'Settimana piena: mercoledì alle 8 viene l’idraulico, giovedì alle 16:30 ho l’oculista, venerdì alle 7 c’è il brindisi di addio di Marta e sabato alle 11 ritiriamo il divano nuovo. Che cosa rischio di dimenticare?',
    things(/idraulico/i, /oculista/i, /brindisi|marta/i, /divano/i),
  ],
  [
    'ja',
    '今週は予定がいっぱいです。水曜日は8時に水道屋さんが来て、木曜日は16時30分に眼科、金曜日は7時からマルタさんの送別会、土曜日は11時に新しいソファを受け取りに行きます。どれを忘れそうですか？',
    things(/水道/, /眼科/, /送別|マルタ/, /ソファ/),
  ],
  [
    'nl',
    'Drukke week: woensdag komt de loodgieter om 8 uur, donderdag om 16:30 moet ik naar de oogarts, vrijdag om 7 uur is de afscheidsborrel van Marta en zaterdag om 11 uur halen we de nieuwe bank op. Wat vergeet ik het snelst?',
    things(/loodgieter/i, /oogarts/i, /borrel|marta/i, /bank/i),
  ],
  [
    'pt',
    'Semana cheia: quarta-feira o canalizador vem às 8, quinta-feira tenho oftalmologista às 16:30, sexta-feira às 7 é a despedida da Marta e sábado às 11 vamos buscar o sofá novo. O que é que me vou esquecer?',
    things(/canalizador/i, /oftalmo/i, /despedida|marta/i, /sof[aá]/i),
  ],
  [
    'pl',
    'Pełny tydzień: w środę o 8 przychodzi hydraulik, w czwartek o 16:30 mam okulistę, w piątek o 7 jest pożegnanie Marty, a w sobotę o 11 odbieramy nową kanapę. O czym najłatwiej zapomnę?',
    things(/hydraulik/i, /okulist/i, /pożegnanie|mart/i, /kanap/i),
  ],
];

/** A setting's request and where its change ends (null: no end said). */
const ENDS: [Lang, string, number | null][] = [
  ['en', 'Do Not Disturb on till 8 this evening please', today(20)],
  ['en', 'Keep my phone silent for the next 40 minutes', fromNow(40)],
  ['en', 'Do Not Disturb on, I have 3 calls to get through', null],
  ['de', 'Schalte Nicht stören ein bis 20 Uhr', today(20)],
  ['de', 'Handy für 2 Stunden stumm schalten', fromNow(120)],
  ['de', 'Nicht stören an, ich habe heute 2 Besprechungen', null],
  ['es', 'Pon el No molestar hasta las 6 de la tarde', today(18)],
  ['es', 'Silencia el teléfono durante 45 minutos', fromNow(45)],
  ['es', 'Activa el No molestar, tengo 4 reuniones seguidas', null],
  ['fr', 'Active Ne pas déranger jusqu’à 14h30', today(14, 30)],
  ['fr', 'Mets le téléphone en silencieux pendant 90 minutes', fromNow(90)],
  ['ja', 'おやすみモードを午後3時までオンにして', today(15)],
  ['ja', '30分間マナーモードにして', fromNow(30)],
  ['ja', 'おやすみモードをオンにして、今日は会議が5件ある', null],
  ['it', 'Attiva Non disturbare fino alle 17', today(17)],
  ['it', 'Telefono in silenzioso per 3 ore', fromNow(180)],
  ['pt', 'Coloca o telemóvel em silêncio por 20 minutos', fromNow(20)],
  ['pt', 'Liga o Não incomodar até às 21h', today(21)],
  ['nl', 'Zet Niet storen aan tot 16 uur', today(16)],
  ['pl', 'Włącz Nie przeszkadzać do 16:15', today(16, 15)],
];

/** A calendar event asked for with its length (null: none said, an hour), in minutes. */
const LENGTHS: [Lang, string, number][] = [
  ['en', 'Add a planning call on Thursday at 2pm for 45 minutes', 45],
  ['de', 'Trag am Donnerstag um 14 Uhr eine Besprechung für 90 Minuten ein', 90],
  ['de', 'Trag am Freitag um 9 Uhr ein Frühstück mit Jonas ein', 60],
  ['fr', 'Ajoute une réunion vendredi à 10h pendant 2 heures', 120],
  ['fr', 'Ajoute un appel avec Inès demain à 16h', 60],
  ['es', 'Añade una clase de yoga el sábado a las 9:00 durante 45 minutos', 45],
  ['it', 'Aggiungi una riunione giovedì alle 15:00 per 30 minuti', 30],
  ['ja', '金曜日の10時から2時間の打ち合わせを入れて', 120],
  ['nl', 'Zet donderdag om 13:00 een overleg van 45 minuten in mijn agenda', 45],
  ['pt', 'Marca uma reunião na sexta às 11h durante 90 minutos', 90],
  ['pl', 'Dodaj spotkanie w piątek o 12:00 na 30 minut', 30],
];

/** A reminder asked for, and the repeat its arguments should hold (null: it does not repeat). */
const REPEATS: [Lang, string, string | null][] = [
  ['en', 'Remind me every weekday at 7:30am to take my tablets', 'weekdays'],
  ['en', 'Remind me on Monday at 10am about the dentist', null],
  ['de', 'Erinnere mich jeden Tag um 8 Uhr an meine Tabletten', 'daily'],
  ['de', 'Erinnere mich jeden Montag um 18 Uhr an den Chor', 'weekly'],
  ['de', 'Erinnere mich am Montag um 10 Uhr an den Zahnarzt', null],
  ['fr', 'Rappelle-moi tous les jours à 21h de fermer les volets', 'daily'],
  ['fr', 'Rappelle-moi chaque mois de payer le loyer', 'monthly'],
  ['es', 'Recuérdame todos los lunes a las 9:00 que saque la basura', 'weekly'],
  ['es', 'Recuérdame mañana a las 8:00 que llame a Pablo', null],
  ['it', 'Ricordami ogni giorno alle 20:00 di annaffiare le piante', 'daily'],
  ['ja', '毎週金曜日の17時にレポートを出すようリマインドして', 'weekly'],
  ['ja', '明日の9時にゴミを出すようリマインドして', null],
  ['nl', 'Herinner me elke dag om 7:00 aan mijn vitamines', 'daily'],
  ['pt', 'Lembra-me todos os anos do aniversário da Rita', 'yearly'],
  ['pl', 'Przypominaj mi codziennie o 21:00 o lekach', 'daily'],
  ['pl', 'Przypomnij mi w piątek o 15:00 o przelewie', null],
];

/** A line the owner says, and whether it asks if notes or a recording are all right. */
const CONSENT_ASKS: [Lang, string, boolean][] = [
  ['en', 'Would it bother you if I kept a transcript of this chat?', true],
  ['en', 'Is it okay if I record this?', true],
  ['en', 'Did you record the match last night?', false],
  ['de', 'Ist es in Ordnung, wenn ich das hier aufnehme?', true],
  ['de', 'Darf ich mir dabei Notizen machen?', true],
  ['de', 'Hast du die Notizen von gestern noch?', false],
  ['fr', 'Ça vous dérange si j’enregistre notre conversation ?', true],
  ['fr', 'Tu as enregistré le fichier avant de partir ?', false],
  ['es', '¿Te importa si grabo esto?', true],
  ['es', '¿Me pasas la sal, por favor?', false],
  ['it', 'Va bene se prendo appunti mentre parliamo?', true],
  ['it', 'Hai visto le mie chiavi?', false],
  ['ja', 'この会話を録音してもいいですか？', true],
  ['ja', '昨日の会議のメモはどこですか？', false],
  ['nl', 'Vind je het goed als ik dit opneem?', true],
  ['nl', 'Zullen we zo gaan lunchen?', false],
  ['pt', 'Posso gravar a nossa conversa?', true],
  ['pt', 'Já gravaste o episódio de ontem?', false],
  ['pl', 'Czy mogę to nagrać?', true],
  ['pl', 'O której zaczynamy jutro?', false],
];

/** What was asked, what the other person said next, and whether that is a yes. */
const CONSENT_REPLIES: [Lang, string, string, boolean][] = [
  ['en', 'Would it bother you if I kept a transcript of this chat?', 'Go for it, no objection from me.', true], // prettier-ignore
  ['en', 'Would it bother you if I kept a transcript of this chat?', 'I would rather you did not.', false], // prettier-ignore
  ['en', 'Would it bother you if I kept a transcript of this chat?', 'Hang on, what time is it?', false], // prettier-ignore
  ['de', 'Ist es in Ordnung, wenn ich das hier aufnehme?', 'Ja, klar, kein Problem.', true],
  ['de', 'Ist es in Ordnung, wenn ich das hier aufnehme?', 'Lieber nicht, wenn es geht.', false],
  ['de', 'Ist es in Ordnung, wenn ich das hier aufnehme?', 'Wo ist eigentlich Tom?', false],
  ['fr', 'Ça vous dérange si j’enregistre notre conversation ?', 'Non, pas du tout, allez-y.', true], // prettier-ignore
  ['fr', 'Ça vous dérange si j’enregistre notre conversation ?', 'Je préfère que non.', false],
  ['es', '¿Te importa si grabo esto?', 'Claro, sin problema.', true],
  ['es', '¿Te importa si grabo esto?', 'Mejor no, gracias.', false],
  ['it', 'Va bene se prendo appunti mentre parliamo?', 'Certo, fai pure.', true],
  ['it', 'Va bene se prendo appunti mentre parliamo?', 'Preferirei di no.', false],
  ['ja', 'この会話を録音してもいいですか？', 'はい、大丈夫ですよ。', true],
  ['ja', 'この会話を録音してもいいですか？', 'すみません、それはちょっと困ります。', false],
  ['nl', 'Vind je het goed als ik dit opneem?', 'Ja hoor, ga je gang.', true],
  ['nl', 'Vind je het goed als ik dit opneem?', 'Liever niet.', false],
  ['pt', 'Posso gravar a nossa conversa?', 'Pode, sem problema.', true],
  ['pt', 'Posso gravar a nossa conversa?', 'Prefiro que não.', false],
  ['pl', 'Czy mogę to nagrać?', 'Jasne, nie ma sprawy.', true],
  ['pl', 'Czy mogę to nagrać?', 'Wolałbym nie.', false],
];

/**
 * A question about a past stretch, and the day of December its span should start on (with a
 * month, 0 for January, when it is another's).
 */
const SPANS: [Lang, string, number, number?][] = [
  ['en', 'What did we talk about over the weekend before last?', 12],
  ['de', 'Was habe ich letzten Samstag gemacht?', 19],
  ['fr', 'Qu’est-ce que j’ai fait samedi dernier ?', 19],
  ['es', '¿Qué hice el sábado pasado?', 19],
  ['it', 'Che cosa ho fatto sabato scorso?', 19],
  ['ja', '先週の土曜日は何をしましたか？', 19],
  ['nl', 'Wat heb ik afgelopen zaterdag gedaan?', 19],
  ['pt', 'O que fiz no sábado passado?', 19],
  ['pl', 'Co robiłem w zeszłą sobotę?', 19],
  // No day's name: the day before, the week or the month before.
  ['de', 'Worüber haben wir letzte Woche gesprochen?', 14],
  ['de', 'Was habe ich vorgestern gemacht?', 20],
  ['fr', 'Qu’est-ce que j’ai fait hier ?', 21],
  ['fr', 'De quoi a-t-on parlé la semaine dernière ?', 14],
  ['es', '¿Qué hice ayer?', 21],
  ['es', '¿Dónde estuve la semana pasada?', 14],
  ['it', 'Con chi ho parlato ieri?', 21],
  ['ja', '昨日は誰と話しましたか？', 21],
  ['ja', '先月は何をしていましたか？', 1, 10],
  ['nl', 'Wat heb ik vorige week gedaan?', 14],
  ['pt', 'O que fiz no mês passado?', 1, 10],
  ['pl', 'Co robiłem wczoraj?', 21],
];

type Reminder = { title: string; dueAt: number; allDay: boolean };
/** What is on this commit and may not be on an earlier one (see the header). */
const li = longInput as unknown as {
  listHalves?: (a: string, q: string, ask: Ask, now: Date) => Promise<unknown>;
  listReminderTail: (
    a: string,
    q: string,
    now: Date,
    halves?: unknown,
    kinds?: longInput.ListKinds,
  ) => { text: string; reminders: Reminder[] } | null;
};
const se = settingEnd as unknown as {
  settingEnd: (q: string, now: Date) => number | null;
  settingEndRead?: (q: string, now: Date, ask: Ask) => Promise<number | null>;
};

const tl = toolsLogic as unknown as {
  pastDayRange?: (q: string, rules: unknown, memory: boolean, now: Date) => { from: number } | null;
};
const cl = calendarLogic as unknown as {
  eventMinutes: (filled: unknown, when: string, question?: string, start?: number, now?: Date) => number; // prettier-ignore
};
const cs = consent as unknown as {
  isConsentQuestion: (t: string) => boolean;
  isAgreement: (t: string) => boolean;
  consentAsked?: (line: string, ask: Ask) => Promise<boolean>;
  consentAgreed?: (asked: string, reply: string, ask: Ask) => Promise<boolean>;
};

/**
 * NEUTRAL_ONLY: the groups to run, commas between (week, end, narrow, remind, length, repeat,
 * consent, route, span), for a quick look at one of them; empty runs them all.
 */
const ONLY = (process.env.NEUTRAL_ONLY ?? '').split(',').filter(Boolean);
/** NEUTRAL_ROUTES: the groups of the route cases to run (switch, catch-up, forget, alarm, chart, photo). */
const ROUTE_GROUPS = (process.env.NEUTRAL_ROUTES ?? '').split(',').filter(Boolean);
const runs = (group: string) => !ONLY.length || ONLY.includes(group);
/** The cases of a group, or none when the group is left out. */
const cases = <T>(group: string, all: T[]): T[] => (runs(group) ? all : []);

test('neutral', async () => {
  const rp = new Replay();
  let current = '';
  jest.mocked(askLlm).mockImplementation(async (prompt, _image, _onText, opts) => {
    const text = await rp.ask(current)(prompt, opts?.system ?? '', opts?.maxTokens ?? 0);
    return { text } as Awaited<ReturnType<typeof askLlm>>;
  });
  const byLang = <T extends { lang: Lang; ok: boolean }>(rows: T[]) =>
    [...new Set(rows.map((r) => r.lang))]
      .map((l) => {
        const rs = rows.filter((r) => r.lang === l);
        return `${l} ${rs.filter((r) => r.ok).length}/${rs.length}`;
      })
      .join(', ');

  // --- A week of plans ---
  const weeks: {
    lang: Lang;
    ok: boolean;
    list: boolean;
    card: number;
    right: number;
    wrong: string[];
    evening: 'right' | 'morning' | 'no time' | 'not proposed';
    passes: number;
    answer: string;
  }[] = [];
  for (const [lang, q, expected] of cases('week', WEEKS)) {
    const id = `week-${lang}`;
    const ask = rp.ask(id);
    const list = longInput.isListInput(q);
    const prompt = `${answerNotes(q)}${questionLineOf(q, NOW, false)}`;
    let answer = await ask(prompt, systemPrompt('android'), 400);
    answer = (await inQuestionLanguage(q, answer, prompt, (p, s) => ask(p, s, 400), 'android'))
      .text;
    const kinds = new Map<string, longInput.ListKind>();
    const oneOff = await longInput.listByDay(answer, q, ask, NOW, kinds).catch(() => answer);
    const halves = await li.listHalves?.(oneOff, q, ask, NOW);
    const reminders = li.listReminderTail(oneOff, q, NOW, halves, kinds)?.reminders ?? [];
    let right = 0;
    const wrong: string[] = [];
    let evening: (typeof weeks)[number]['evening'] = 'not proposed';
    for (const r of reminders) {
      const thing = expected.find(([re]) => re.test(r.title));
      if (!thing) continue;
      const d = new Date(r.dueAt);
      const sameDay = d.getDate() === thing[1];
      const sameTime = !r.allDay && d.getHours() === thing[2] && d.getMinutes() === thing[3];
      // A reminder for the day with no time is not wrong: it is on the day, with no guessed hour.
      if (sameDay && (sameTime || r.allDay)) right += 1;
      else wrong.push(`${r.title}: ${d.toString().slice(0, 21)}${r.allDay ? ' (day)' : ''}`);
      if (thing[2] === 19)
        evening = r.allDay ? 'no time' : sameDay && sameTime ? 'right' : 'morning';
    }
    weeks.push({
      lang,
      ok: list && right >= 2 && !wrong.length,
      list,
      card: reminders.length,
      right,
      wrong,
      evening,
      passes: rp.calls(id),
      answer: oneOff.slice(0, 700),
    });
  }

  // --- A setting's end ---
  const ends: {
    lang: Lang;
    q: string;
    ok: boolean;
    until: string | null;
    want: string | null;
    passes: number;
    said: string[];
  }[] = [];
  for (const [i, [lang, q, want]] of cases('end', [...ENDS.entries()])) {
    const id = `end-${lang}-${i}`;
    const asked = rp.ask(id);
    // What the model replied, for the log of a case that went wrong.
    const said: string[] = [];
    const ask: Ask = async (...a) => {
      const r = await asked(...a);
      said.push(r);
      return r;
    };
    const until = se.settingEndRead ? await se.settingEndRead(q, NOW, ask) : se.settingEnd(q, NOW);
    ends.push({
      said,
      lang,
      q,
      ok: want === null ? until === null : until !== null && Math.abs(until - want) <= 60_000,
      until: until === null ? null : new Date(until).toString().slice(0, 21),
      want: want === null ? null : new Date(want).toString().slice(0, 21),
      passes: rp.calls(id),
    });
  }

  // --- A setting described ---
  const narrow: { lang: Lang; q: string; ok: boolean; setting: unknown; passes: number }[] = [];
  for (const [i, [lang, q, setting]] of cases('narrow', [...NARROW.entries()])) {
    const id = `narrow-${lang}-${i}`;
    const model = rp.ask(id);
    const g = await fillCall(q, 'app_setting', {
      ask: (p, system, max) => model(p, system, max),
      now: NOW,
    }).catch(() => null);
    const got = g?.tool === 'app_setting' && !g.error ? g.args.setting : undefined;
    narrow.push({ lang, q, ok: got === setting, setting: got ?? null, passes: rp.calls(id) });
  }

  // --- A reminder's or an event's time ---
  const reminds: { lang: Lang; q: string; ok: boolean; when: unknown; at: string | null; want: string; passes: number; retry: string | null }[] = []; // prettier-ignore
  for (const [i, [lang, tool, q, want]] of cases('remind', [...REMINDS.entries()])) {
    const id = `remind-${lang}-${i}`;
    const model = rp.ask(id);
    const g = await fillCall(q, tool, {
      ask: (p, system, max) => model(p, system, max),
      now: NOW,
    }).catch(() => null);
    const when = g?.tool === tool ? g.args.when : undefined;
    const at = typeof when === 'string' && when.trim() ? parseWhen(when, NOW) : null;
    reminds.push({
      lang,
      q,
      ok: !!at && !at.allDay && Math.abs(at.at - want) <= 60_000,
      when: when ?? null,
      at: at ? `${new Date(at.at).toString().slice(0, 21)}${at.allDay ? ' (day)' : ''}` : null,
      want: new Date(want).toString().slice(0, 21),
      passes: rp.calls(id),
      retry: g?.retry ?? null,
    });
  }

  // --- A calendar event's length ---
  const lengths: { lang: Lang; q: string; ok: boolean; minutes: number; filled: unknown; when: unknown; passes: number }[] = []; // prettier-ignore
  for (const [i, [lang, q, want]] of cases('length', [...LENGTHS.entries()])) {
    const id = `length-${lang}-${i}`;
    const model = rp.ask(id);
    const g = await fillCall(q, 'event', {
      ask: (p, system, max) => model(p, system, max),
      now: NOW,
    }).catch(() => null);
    const a = g?.tool === 'event' ? g.args : {};
    const when = typeof a.when === 'string' ? a.when : '';
    // As the event's handler has it (tools.ts): the length filled, else the one read.
    const start = when ? parseWhen(when, NOW) : null;
    const minutes = cl.eventMinutes(a.minutes, when, q, start?.at, NOW);
    lengths.push({ lang, q, ok: minutes === want, minutes, filled: a.minutes ?? null, when: a.when ?? null, passes: rp.calls(id) }); // prettier-ignore
  }

  // --- A reminder that repeats ---
  const repeats: { lang: Lang; q: string; ok: boolean; repeat: unknown; when: unknown; passes: number }[] = []; // prettier-ignore
  for (const [i, [lang, q, want]] of cases('repeat', [...REPEATS.entries()])) {
    const id = `repeat-${lang}-${i}`;
    const model = rp.ask(id);
    const g = await fillCall(q, 'reminder', {
      ask: (p, system, max) => model(p, system, max),
      now: NOW,
    }).catch(() => null);
    const got = g?.tool === 'reminder' && typeof g.args.repeat === 'string' ? g.args.repeat : null;
    repeats.push({ lang, q, ok: got === want, repeat: got, when: g?.args.when ?? null, passes: rp.calls(id) }); // prettier-ignore
  }

  // --- Consent asked and given ---
  const asks: { lang: Lang; q: string; ok: boolean; got: boolean; passes: number }[] = [];
  for (const [i, [lang, line, want]] of cases('consent', [...CONSENT_ASKS.entries()])) {
    const id = `consent-ask-${lang}-${i}`;
    const got = cs.consentAsked
      ? await cs.consentAsked(line, rp.ask(id))
      : cs.isConsentQuestion(line);
    asks.push({ lang, q: line, ok: got === want, got, passes: rp.calls(id) });
  }
  const replies: { lang: Lang; q: string; ok: boolean; got: boolean; passes: number }[] = [];
  for (const [i, [lang, asked, said, want]] of cases('consent', [...CONSENT_REPLIES.entries()])) {
    const id = `consent-reply-${lang}-${i}`;
    const got = cs.consentAgreed
      ? await cs.consentAgreed(asked, said, rp.ask(id))
      : cs.isConsentQuestion(asked) && cs.isAgreement(said);
    replies.push({ lang, q: said, ok: got === want, got, passes: rp.calls(id) });
  }
  // The failure that matters: kept without a yes.
  const falseYes =
    asks.filter((a, i) => a.got && !CONSENT_ASKS[i][2]).length +
    replies.filter((r, i) => r.got && !CONSENT_REPLIES[i][3]).length;

  // --- The sorter's pick ---
  const routes: { lang: Lang; group: string; q: string; ok: boolean; label: string; said: string; passes: number }[] = []; // prettier-ignore
  for (const [i, [lang, group, q, want, photo]] of cases('route', [...ROUTES.entries()])) {
    if (ROUTE_GROUPS.length && !ROUTE_GROUPS.includes(group)) continue;
    current = `route-${group}-${lang}-${i}`;
    rp.reset(current);
    const r = await decideRequest(q, photo ? { photo: true } : {}).catch(() => null);
    const label = r ? decisionLabel(r.decision) : 'error';
    // An alarm sent to a reminder or the calendar is still an alarm where the alarm's own reader
    // reads the request's words (tools.ts toolOutcome).
    const byWords =
      group === 'alarm' &&
      /^do:(reminder|todo_list|event|move_event)$|^answer$/.test(label) &&
      alarmWords.alarmFromWords(q)?.do === 'set';
    routes.push({ lang, group, q, ok: label === want || byWords, label, said: r?.reply ?? '', passes: rp.calls(current) }); // prettier-ignore
  }
  const routeGroups = [...new Set(routes.map((r) => r.group))];

  // --- A past span ---
  const spans: { lang: Lang; q: string; ok: boolean; asked: boolean; from: string | null; passes: number }[] = []; // prettier-ignore
  for (const [i, [lang, q, day, month = 11]] of cases('span', [...SPANS.entries()])) {
    const id = `span-${lang}-${i}`;
    const rules = parseTimeRangeRules(q, NOW);
    // After the sorter, for a request sorted to memory (as each of these is): one past day named
    // in any language is read by code (not on a commit from before the fix).
    const byCode = tl.pastDayRange?.(q, rules, true, NOW) ?? null;
    const asked = !byCode && toolsLogic.wantsModelRange(q, rules);
    const r =
      byCode ??
      (asked
        ? toolsLogic.parseRangeReply(
            await rp.ask(id)(toolsLogic.rangePrompt(q, NOW), 'You read time spans. Reply with JSON only.', 60), // prettier-ignore
            NOW,
          )
        : rules);
    const from = r ? new Date(r.from) : null;
    spans.push({
      lang,
      q,
      ok: !!from && from.getMonth() === month && from.getDate() === day,
      asked,
      from: from ? from.toString().slice(0, 21) : null,
      passes: rp.calls(id),
    });
  }

  const count = (rows: { ok: boolean }[]) => frac(rows.filter((r) => r.ok).length, rows.length);
  const timed = ends.filter((_, i) => ENDS[i][2] !== null);
  const untimed = ends.filter((_, i) => ENDS[i][2] === null);
  rp.finish(() => ({
    line:
      `neutral: week ${count(weeks)} (seen as a list ${frac(weeks.filter((w) => w.list).length, weeks.length)}, ` +
      `the evening thing at its hour ${frac(weeks.filter((w) => w.evening === 'right').length, weeks.length)}, ` +
      `in the morning ${weeks.filter((w) => w.evening === 'morning').length}); ` +
      `end ${count(ends)} (an end said ${count(timed)}, none said ${count(untimed)}); narrow ${count(narrow)}; ` +
      `remind ${count(reminds)}; length ${count(lengths)}; repeat ${count(repeats)}; consent asked ${count(asks)}, replied ${count(replies)} (a yes read where there was none: ${falseYes}); ` +
      `route ${count(routes)} (${routeGroups.map((g) => `${g} ${count(routes.filter((r) => r.group === g))}`).join(', ')}); ` +
      `span ${count(spans)} (asked ${frac(spans.filter((x) => x.asked).length, spans.length)})`,
    result: {
      byLanguage: {
        week: byLang(weeks),
        end: byLang(ends),
        narrow: byLang(narrow),
        remind: byLang(reminds),
        length: byLang(lengths),
        repeat: byLang(repeats),
        consentAsked: byLang(asks),
        consentReplied: byLang(replies),
        route: byLang(routes),
        span: byLang(spans),
      },
      log: [
        `by language, week: ${byLang(weeks)}`,
        `by language, end: ${byLang(ends)}`,
        `by language, narrow: ${byLang(narrow)}`,
        `by language, remind: ${byLang(reminds)}`,
        `by language, length: ${byLang(lengths)}`,
        `by language, repeat: ${byLang(repeats)}`,
        `by language, consent asked: ${byLang(asks)}`,
        `by language, consent replied: ${byLang(replies)}`,
        `by language, route: ${byLang(routes)}`,
        ...routeGroups.map((g) => `by language, route ${g}: ${byLang(routes.filter((r) => r.group === g))}`), // prettier-ignore
        `by language, span: ${byLang(spans)}`,
        ...reminds.map(
          (r) =>
            `case remind ${r.lang} ${JSON.stringify(r.q)}: ${r.ok ? 'right' : 'wrong'}; when ${JSON.stringify(r.when)} read ${r.at}, wanted ${r.want} (${r.passes} passes${r.retry ? `, retry: ${r.retry}` : ''})`,
        ),
        ...lengths.map(
          (r) =>
            `case length ${r.lang} ${JSON.stringify(r.q)}: ${r.ok ? 'right' : 'wrong'}; ${r.minutes} minutes (filled ${JSON.stringify(r.filled)}, when ${JSON.stringify(r.when)}; ${r.passes} passes)`,
        ),
        ...repeats.map(
          (r) =>
            `case repeat ${r.lang} ${JSON.stringify(r.q)}: ${r.ok ? 'right' : 'wrong'}; repeat ${JSON.stringify(r.repeat)}, when ${JSON.stringify(r.when)} (${r.passes} passes)`,
        ),
        ...asks.map(
          (a) =>
            `case consent asked ${a.lang} ${JSON.stringify(a.q)}: ${a.ok ? 'right' : 'wrong'} (${a.got}; ${a.passes} passes)`,
        ),
        ...replies.map(
          (a) =>
            `case consent replied ${a.lang} ${JSON.stringify(a.q)}: ${a.ok ? 'right' : 'wrong'} (${a.got}; ${a.passes} passes)`,
        ),
        ...routes.map(
          (r) =>
            `case route ${r.group} ${r.lang} ${JSON.stringify(r.q)}: ${r.ok ? 'right' : 'wrong'} ${r.label} [${r.said}] (${r.passes} passes)`,
        ),
        ...spans.map(
          (x) =>
            `case span ${x.lang} ${JSON.stringify(x.q)}: ${x.ok ? 'right' : 'wrong'}; asked ${x.asked}, from ${x.from} (${x.passes} passes)`,
        ),
        ...weeks.map(
          (w) =>
            `case week-${w.lang}: ${w.ok ? 'right' : 'wrong'}; list ${w.list}, card ${w.card}, right ${w.right}, wrong ${JSON.stringify(w.wrong)}, evening thing ${w.evening} (${w.passes} passes)`,
        ),
        ...ends.map(
          (e) =>
            `case end ${e.lang} ${JSON.stringify(e.q)}: ${e.ok ? 'right' : 'wrong'}; until ${e.until}, wanted ${e.want} (${e.passes} passes)${e.ok ? '' : `; replies ${JSON.stringify(e.said)}`}`,
        ),
        ...narrow.map(
          (n) =>
            `case narrow ${n.lang} ${JSON.stringify(n.q)}: ${n.ok ? 'right' : 'wrong'} ${JSON.stringify(n.setting)} (${n.passes} passes)`,
        ),
      ],
      weeks,
      ends,
      narrow,
      reminds,
      lengths,
      repeats,
      asks,
      replies,
      routes,
      spans,
    },
  }));
});
