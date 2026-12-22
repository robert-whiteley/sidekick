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
 * Made up for this bench, in its own wording; none of these requests is in a prompt or a unit
 * test. By name only (bench=neutral); not part of the counted benches. The file runs on a commit
 * from before the fixes too (what it calls that is not there yet is left out), which is how the
 * "before" numbers in docs/BENCH.md were taken.
 */
import { answerNotes, inQuestionLanguage, questionLineOf } from '@/engine/answer-tail';
import { fillCall } from '@/engine/fill-call';
import * as longInput from '@/engine/long-input';
import { systemPrompt } from '@/engine/prompts';
import * as settingEnd from '@/integrations/setting-end';

import { frac, Replay } from './replay';

type Lang = 'en' | 'de' | 'es' | 'fr' | 'it' | 'ja' | 'nl' | 'pl' | 'pt';
type Ask = (prompt: string, system: string, maxTokens: number) => Promise<string>;

/** Tuesday 22 December 2026, 10:00. */
const NOW = new Date(2026, 11, 22, 10, 0);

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

const today = (h: number, m = 0) => new Date(2026, 11, 22, h, m).getTime();
const fromNow = (minutes: number) => NOW.getTime() + minutes * 60_000;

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

/** A setting described without its name, and the setting it is. */
const NARROW: [Lang, string, string][] = [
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

type Reminder = { title: string; dueAt: number; allDay: boolean };
/** What is on this commit and may not be on an earlier one (see the header). */
const li = longInput as unknown as {
  listHalves?: (a: string, q: string, ask: Ask, now: Date) => Promise<unknown>;
  listReminderTail: (
    a: string,
    q: string,
    now: Date,
    halves?: unknown,
  ) => { text: string; reminders: Reminder[] } | null;
};
const se = settingEnd as unknown as {
  settingEnd: (q: string, now: Date) => number | null;
  settingEndRead?: (q: string, now: Date, ask: Ask) => Promise<number | null>;
};

test('neutral', async () => {
  const rp = new Replay();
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
  for (const [lang, q, expected] of WEEKS) {
    const id = `week-${lang}`;
    const ask = rp.ask(id);
    const list = longInput.isListInput(q);
    const prompt = `${answerNotes(q)}${questionLineOf(q, NOW, false)}`;
    let answer = await ask(prompt, systemPrompt('android'), 400);
    answer = (await inQuestionLanguage(q, answer, prompt, (p, s) => ask(p, s, 400), 'android'))
      .text;
    const oneOff = await longInput.withoutRegular(answer, q, ask, NOW).catch(() => answer);
    const halves = await li.listHalves?.(oneOff, q, ask, NOW);
    const reminders = li.listReminderTail(oneOff, q, NOW, halves)?.reminders ?? [];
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
  for (const [i, [lang, q, want]] of ENDS.entries()) {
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
  for (const [i, [lang, q, setting]] of NARROW.entries()) {
    const id = `narrow-${lang}-${i}`;
    const model = rp.ask(id);
    const g = await fillCall(q, 'app_setting', {
      ask: (p, system, max) => model(p, system, max),
      now: NOW,
    }).catch(() => null);
    const got = g?.tool === 'app_setting' && !g.error ? g.args.setting : undefined;
    narrow.push({ lang, q, ok: got === setting, setting: got ?? null, passes: rp.calls(id) });
  }

  const count = (rows: { ok: boolean }[]) => frac(rows.filter((r) => r.ok).length, rows.length);
  const timed = ends.filter((_, i) => ENDS[i][2] !== null);
  const untimed = ends.filter((_, i) => ENDS[i][2] === null);
  rp.finish(() => ({
    line:
      `neutral: week ${count(weeks)} (seen as a list ${frac(weeks.filter((w) => w.list).length, weeks.length)}, ` +
      `the evening thing at its hour ${frac(weeks.filter((w) => w.evening === 'right').length, weeks.length)}, ` +
      `in the morning ${weeks.filter((w) => w.evening === 'morning').length}); ` +
      `end ${count(ends)} (an end said ${count(timed)}, none said ${count(untimed)}); narrow ${count(narrow)}`,
    result: {
      byLanguage: { week: byLang(weeks), end: byLang(ends), narrow: byLang(narrow) },
      log: [
        `by language, week: ${byLang(weeks)}`,
        `by language, end: ${byLang(ends)}`,
        `by language, narrow: ${byLang(narrow)}`,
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
    },
  }));
});
