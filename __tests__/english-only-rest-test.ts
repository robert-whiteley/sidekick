/**
 * What was left of docs/ENGLISH-ONLY-AUDIT.md after its high and medium lists: readings that
 * now work in any language of the app, with the platform's locale data or a one-letter reading
 * by the model. The sentences are made up for this test; none is in a prompt or a bench.
 */
import {
  HALF_SYSTEM,
  halfPrompt,
  isLongInput,
  listItems,
  LONG_INPUT_CHARS,
  parseHalf,
} from '@/engine/long-input';
import {
  parseRepeats,
  REPEAT_SYSTEM,
  repeatOutOfWhen,
  repeatPrompt,
  withAskedRepeat,
} from '@/engine/clarify-logic';
import { pickedLine, type Decision } from '@/engine/decide-logic';
import { fillCall } from '@/engine/fill-call';
import { plainlyEnglish } from '@/engine/language-logic';
import {
  catchUpPrompt,
  forgetPrompt,
  mayBeCatchUp,
  mayBeForget,
  parseYesNo,
} from '@/engine/look-back-logic';
import { datesInLine } from '@/engine/screen-extract-logic';
import { pastDayRange } from '@/engine/tools-logic';
import {
  HOUR_OR_LENGTH_SYSTEM,
  hourOrLengthPrompt,
  hourSaidAsLength,
  neutralWhen,
  parseHourOrLength,
  readWhenWords,
  saidDayFor,
  saidWhen,
  type HalfPass,
} from '@/engine/when-neutral-logic';
import { DEFAULT_EVENT_MINUTES, eventMinutes, saidLength } from '@/integrations/calendar-logic';
import { parseWhen } from '@/memory/followup-logic';
import {
  hourOrLength,
  marksIn,
  momentsIn,
  pastSpanRange,
  pastSpansIn,
} from '@/memory/moment-words';

/** Tuesday 22 December 2026, 10:00. */
const NOW = new Date(2026, 11, 22, 10, 0);
const at = (date: number, h: number, m = 0) => new Date(2026, 11, date, h, m).getTime();
const HALF: HalfPass = { system: HALF_SYSTEM, prompt: halfPrompt, parse: parseHalf };

/** A model that answers every prompt with [reply] and keeps the prompts. */
const model = (reply: string) => {
  const calls: { prompt: string; system: string; max: number }[] = [];
  const ask = async (prompt: string, system: string, max: number) => {
    calls.push({ prompt, system, max });
    return reply;
  };
  return { ask, calls };
};

describe('a stretch gone by with no day’s name (M9)', () => {
  const day = (r: { from: number } | null) => (r ? new Date(r.from).toString().slice(4, 15) : null);
  const range = (q: string) => pastDayRange(q, null, true, NOW);

  test('yesterday and the day before, in seven languages', () => {
    for (const [q, want] of [
      ['Wen habe ich gestern getroffen?', 'Dec 21 2026'],
      ['Où est-ce que j’ai mangé avant-hier ?', 'Dec 20 2026'],
      ['¿Con quién hablé anteayer?', 'Dec 20 2026'],
      ['Wie belde mij gisteren?', 'Dec 21 2026'],
      ['Quem me ligou ontem?', 'Dec 21 2026'],
      ['Gdzie byłem przedwczoraj?', 'Dec 20 2026'],
      ['一昨日は何を食べましたか？', 'Dec 20 2026'],
    ])
      expect([q, day(range(q))]).toEqual([q, want]);
    const r = range('Wen habe ich gestern getroffen?')!;
    expect(r.to - r.from).toBe(86_400_000);
    expect(r.label).toBe('Mon Dec 21');
  });

  test('last week from its Monday, last month, last year, and the ones under way', () => {
    for (const [q, from, to] of [
      ['Wo war ich letzte Woche überall?', at(14, 0), at(21, 0)],
      ['Qui ai-je vu la semaine dernière ?', at(14, 0), at(21, 0)],
      ['¿De qué hablamos la semana pasada?', at(14, 0), at(21, 0)],
      ['Dove sono andata la settimana scorsa?', at(14, 0), at(21, 0)],
      ['先週は誰に会いましたか？', at(14, 0), at(21, 0)],
      ['Wie zag ik vorige week?', at(14, 0), at(21, 0)],
      ['Z kim rozmawiałem w zeszłym tygodniu?', at(14, 0), at(21, 0)],
      ['Was habe ich letzten Monat gelesen?', new Date(2026, 10, 1).getTime(), at(1, 0)],
      ['Qu’est-ce que j’ai lu le mois dernier ?', new Date(2026, 10, 1).getTime(), at(1, 0)],
      ['Dove sono stato l’anno scorso?', new Date(2025, 0, 1).getTime(), new Date(2026, 0, 1).getTime()], // prettier-ignore
      // Under way: up to now.
      ['Was habe ich diese Woche erledigt?', at(21, 0), NOW.getTime()],
      ['今月は何冊読みましたか？', at(1, 0), NOW.getTime()],
    ] as const) {
      const r = range(q);
      expect([q, r?.from, r?.to]).toEqual([q, from, to]);
    }
    expect(range('Wie zag ik vorige week?')?.label).toBe('Mon Dec 14 to Sun Dec 20');
  });

  test('a word that changes its ending is still read', () => {
    expect(day(range('Was haben wir in der letzten Woche besprochen?'))).toBe('Dec 14 2026');
    expect(day(range('Was habe ich im letzten Jahr gelernt?'))).toBe('Jan 01 2025');
  });

  test('a weekday said with last week is that week’s day', () => {
    // On a Friday, last week's Wednesday is nine days back, not the Wednesday just gone.
    const friday = new Date(2026, 11, 25, 10, 0);
    const r = pastDayRange('Wat at ik vorige week woensdag?', null, true, friday);
    expect(day(r)).toBe('Dec 16 2026');
    expect(day(pastDayRange('Was war letzte Woche Sonntag los?', null, true, friday))).toBe(
      'Dec 20 2026',
    );
    // With no such word the weekday is the last one gone by, as before.
    expect(day(pastDayRange('Wat at ik woensdag?', null, true, friday))).toBe('Dec 23 2026');
  });

  test('a short word of another language is not a day', () => {
    // "hier" is yesterday in French, here in German and Dutch.
    for (const q of ['Wer hat hier angerufen?', 'Wie was hier vanochtend?', 'Hier ist es'])
      expect([q, range(q)]).toEqual([q, null]);
    expect(day(range('Qui est-ce que j’ai vu hier ?'))).toBe('Dec 21 2026');
  });

  test('not with a number beside it, a clock, two stretches, or before the sorter', () => {
    for (const q of [
      'Was war gestern um 15:30?',
      'Was war gestern und letzte Woche?',
      'Was habe ich vor 3 Wochen gemacht, nicht letzte Woche?',
      'Combien de pages le mois dernier, 200 ?',
    ])
      expect([q, range(q)]).toEqual([q, null]);
    expect(pastDayRange('Wen habe ich gestern getroffen?', null, false, NOW)).toBeNull();
    // What the rules read stays the rules'.
    expect(pastDayRange('Wen habe ich gestern getroffen?', { from: 1 }, true, NOW)).toBeNull();
  });

  test('the words carry their languages, and the ranges count from a Monday', () => {
    const spans = pastSpansIn('La semaine dernière, pas cette semaine');
    expect(spans.map((s) => [s.unit, s.back])).toEqual([
      ['week', 1],
      ['week', 0],
    ]);
    expect(spans[0].locales).toContain('fr');
    // A Sunday: the week under way began six days back.
    const sunday = new Date(2026, 11, 27, 9, 0);
    expect(pastSpanRange({ unit: 'week', back: 0 }, sunday).from).toBe(at(21, 0));
    expect(pastSpanRange({ unit: 'week', back: 1 }, sunday).from).toBe(at(14, 0));
    // A Monday: "this week" has only today in it, so it is the week before up to now.
    const monday = new Date(2026, 11, 21, 9, 0);
    expect(pastSpanRange({ unit: 'week', back: 0 }, monday).from).toBe(at(14, 0));
  });
});

describe('a clock said with the word for hours (Dutch)', () => {
  test('beside a day the number is that day’s hour', () => {
    for (const [words, day, h] of [
      ['donderdag om 15 uur', 24, 15],
      ['om 9 uur morgen', 23, 9],
      ['zaterdag 20 uur', 26, 20],
    ] as const) {
      const ms = momentsIn(words, NOW);
      expect([words, ms.length, ms[0]?.day, ms[0]?.clock?.h]).toEqual([words, 1, at(day, 0), h]);
    }
    // A length of time in other languages is no clock, with or without a day.
    for (const words of ['in 3 Stunden', 'morgen in 3 Stunden', 'dans 2 heures', '3時間後'])
      expect([words, marksIn(words).some((m) => m.kind === 'clock')]).toEqual([words, false]);
    // In writing without spaces the hour mark opens the word for hours: a length, read as one.
    expect(readWhenWords('3時間後', NOW)).toEqual({ kind: 'span', minutes: 180 });
    expect(readWhenWords('明日の3時', NOW)).toMatchObject({
      kind: 'moment',
      clock: { h: 3, m: 0 },
    });
  });

  test('alone it may be either, and only one such number is asked about', () => {
    expect(hourOrLength('om 18 uur')).toBe(18);
    expect(hourOrLength('over 3 uur')).toBe(3);
    expect(hourOrLength('donderdag om 15 uur')).toBeNull();
    expect(hourOrLength('van 2 uur tot 4 uur')).toBeNull();
    expect(hourOrLength('in 3 Stunden')).toBeNull();
    expect(hourOrLength('om 18:30')).toBeNull();
  });

  test('the model says which, with one letter; the clock only on a clear answer', async () => {
    const q = 'Herinner me om 18 uur aan de vuilnisbak';
    const clock = model('B');
    const words = await neutralWhen({ when: 'om 18 uur' }, q, NOW, clock.ask, HALF, true);
    expect(parseWhen(words ?? '', NOW)?.at).toBe(at(22, 18));
    expect(clock.calls).toHaveLength(1);
    expect(clock.calls[0].system).toBe(HOUR_OR_LENGTH_SYSTEM);
    expect(clock.calls[0].prompt).toBe(hourOrLengthPrompt(q, 18));
    expect(clock.calls[0].prompt).toContain(q);
    // A length, or no clear letter: from now, as before.
    for (const reply of ['A', '', 'maybe']) {
      const m = model(reply);
      const w = await neutralWhen({ when: 'over 3 uur' }, 'Herinner me over 3 uur aan de pan', NOW, m.ask, HALF, true); // prettier-ignore
      expect([reply, parseWhen(w ?? '', NOW)?.at]).toEqual([reply, NOW.getTime() + 180 * 60_000]);
    }
    expect(parseHourOrLength(' "B"')).toBe(true);
    expect(parseHourOrLength('A.')).toBe(false);
    expect(parseHourOrLength('Both')).toBeNull();
  });

  test('nothing is asked for a length in a language with its own hour mark, or with a day', async () => {
    for (const [when, q] of [
      ['in 3 Stunden', 'Erinnere mich in 3 Stunden an den Kuchen'],
      ['donderdag om 15 uur', 'Herinner me donderdag om 15 uur aan de garage'],
      ['dans 2 heures', 'Rappelle-moi dans 2 heures de sortir le pain'],
    ]) {
      const m = model('B');
      await neutralWhen({ when }, q, NOW, m.ask, HALF, true);
      expect([when, m.calls.length]).toEqual([when, 0]);
    }
    expect(readWhenWords('donderdag om 15 uur', NOW)).toMatchObject({ kind: 'moment', clock: { h: 15, m: 0 } }); // prettier-ignore
  });

  test('a reminder filled with the day alone takes the request’s hour on that day', async () => {
    const m = model('');
    const q = 'Herinner me donderdag om 15 uur aan de garage';
    const w = await saidWhen({ when: 'Thursday' }, q, NOW, m.ask, HALF, at(24, 0));
    expect(parseWhen(w ?? '', NOW)?.at).toBe(at(24, 15));
  });
});

describe('an event’s length from the request’s own words (M15)', () => {
  test('one length beside the clock the event starts at, in nine languages', () => {
    for (const [q, want] of [
      ['Book the dentist on Monday at 9am for 40 minutes', 40],
      ['Zahnarzt am Montag um 9 Uhr für 40 Minuten eintragen', 40],
      ['Ajoute le dentiste lundi à 9h pendant 40 minutes', 40],
      ['Añade el dentista el lunes a las 9:00 durante 40 minutos', 40],
      ['Aggiungi il dentista lunedì alle 9:00 per 40 minuti', 40],
      ['月曜日の9時から3時間の研修を入れて', 180],
      ['Zet de tandarts maandag om 9:00 voor 40 minuten in de agenda', 40],
      ['Marca o dentista na segunda às 9h durante 2 horas', 120],
      ['Dodaj dentystę w poniedziałek o 9:00 na 40 minut', 40],
    ] as const)
      expect([q, saidLength(q)]).toEqual([q, want]);
  });

  test('not a length that says when it starts, two lengths, or one with no clock', () => {
    for (const q of [
      'Trag in 2 Stunden einen Anruf mit Jonas ein',
      'Ajoute un point avec Léa dans 30 minutes',
      'Besprechung am Montag um 9 Uhr, 30 Minuten Pause nach 2 Stunden',
      'Zahnarzt am Montag eintragen',
      '',
    ])
      expect([q, saidLength(q)]).toEqual([q, null]);
    // The length that leads from now to the start is the start said another way.
    const q = 'Rückruf um 10:45 Uhr, also in 45 Minuten';
    expect(saidLength(q, NOW.getTime() + 45 * 60_000, NOW)).toBeNull();
  });

  test('the filled length and the English words come first; else the request’s; else an hour', () => {
    const q = 'Zahnarzt am Montag um 9 Uhr für 40 Minuten eintragen';
    expect(eventMinutes(25, 'Monday at 9am', q)).toBe(25);
    expect(eventMinutes(undefined, 'Monday at 9am for 2 hours', q)).toBe(120);
    expect(eventMinutes(undefined, 'Monday at 9am', q)).toBe(40);
    expect(eventMinutes(undefined, 'Monday at 9am')).toBe(DEFAULT_EVENT_MINUTES);
    // A length the model filled as the reminder's lead is not the event's.
    const lead = 'Zahnarzt am Montag um 9 Uhr, erinnere mich 40 Minuten vorher';
    expect(eventMinutes(undefined, 'Monday at 9am', lead, undefined, undefined, 40)).toBe(
      DEFAULT_EVENT_MINUTES,
    );
  });
});

describe('a date on a screen in another language (M24)', () => {
  const read = (line: string) => {
    const [d] = datesInLine(line, NOW);
    return d ? [d.text, new Date(d.at!).toString().slice(4, 21), d.allDay] : null;
  };

  test('a day of a month by its name, with the clock written beside it', () => {
    for (const [line, want] of [
      ['Ihr Termin: 29. Dezember um 15:30 Uhr', ['29. Dezember', 'Dec 29 2026 15:30', false]],
      ['Rendez-vous le 29 décembre à 9h15', ['29 décembre', 'Dec 29 2026 09:15', false]],
      ['Entrega prevista: 4 de enero', ['4 de enero', 'Jan 04 2027 00:00', true]],
      ['Consegna prevista il 4 gennaio', ['4 gennaio', 'Jan 04 2027 00:00', true]],
      ['お届け予定日 12月29日 15時', ['12月29日', 'Dec 29 2026 15:00', false]],
      ['Bezorging op 29 december', ['29 december', 'Dec 29 2026 00:00', true]],
      ['Wizyta 29 grudnia o 14:00', ['29 grudnia', 'Dec 29 2026 14:00', false]],
    ] as const)
      expect([line, read(line)]).toEqual([line, want]);
  });

  test('English lines are read as before, and a weekday or tomorrow alone is no date', () => {
    expect(read('Collection on 29 December at 3pm')).toEqual(['29 December', 'Dec 29 2026 15:00', false]); // prettier-ignore
    for (const line of ['Lieferung morgen', 'Ouvert le samedi', 'Noch 3 Tage', 'Seite 29 von 31'])
      expect([line, read(line)]).toEqual([line, null]);
  });
});

describe('lengths counted as letters (L30)', () => {
  test('a page in a dense script is long at fewer characters; English as before', () => {
    const ja = '今日は朝から会議が続いて、昼食をとる時間もほとんどありませんでした。'.repeat(20);
    expect(ja.length).toBeLessThan(LONG_INPUT_CHARS);
    expect(isLongInput(ja)).toBe(true);
    const en = 'The meetings ran from the morning and there was hardly time to eat. '.repeat(20);
    expect(en.length).toBeLessThan(LONG_INPUT_CHARS);
    expect(isLongInput(en)).toBe(false);
    expect(isLongInput(`${en}${en}`)).toBe(true);
  });

  test('a sentence’s clauses in a dense script are not a list’s short items', () => {
    // Three clauses of some twenty characters each: as long as English clauses, so one item.
    const story =
      '昨日は雨が降っていたので家で本を読んで過ごし、夕方になってから近くの店まで歩いて行き、帰りに友人と偶然会って長く話しました';
    expect(listItems(story)).toBe(1);
    expect(listItems('牛乳、卵、パン、バター、りんご、米、味噌、豆腐')).toBe(8);
    expect(listItems('milk, eggs, bread, butter, apples, rice, miso, tofu')).toBe(8);
  });
});

describe('an hour the model wrote as a length, a clock on the wrong day', () => {
  const reads = (w: string) => parseWhen(w, NOW);

  test('"in 18 hours" for a request that says 18 with the word for hours: asked, then the clock', async () => {
    const q = 'Herinner me om 18 uur aan de vuilnisbak';
    const english = parseWhen('in 18 hours', NOW)!;
    const m = model('B');
    const w = await hourSaidAsLength(english, q, NOW, m.ask);
    expect(parseWhen(w ?? '', NOW)?.at).toBe(at(22, 18));
    expect(m.calls).toHaveLength(1);
    // A length, by the model's letter: left as written.
    expect(await hourSaidAsLength(english, q, NOW, model('A').ask)).toBeNull();
    // Not asked: another number of hours, a request with a day or in another language.
    for (const [when, request] of [
      ['in 5 hours', q],
      ['in 18 hours', 'Herinner me donderdag om 18 uur aan de vuilnisbak'],
      ['in 3 hours', 'Erinnere mich in 3 Stunden an den Kuchen'],
      ['in 3 hours', 'Remind me in 3 hours to check the oven'],
    ]) {
      const none = model('B');
      expect(await hourSaidAsLength(parseWhen(when, NOW)!, request, NOW, none.ask)).toBeNull();
      expect([when, request, none.calls.length]).toEqual([when, request, 0]);
    }
  });

  test('the right clock on a day the request does not name takes the request’s day', () => {
    const q = 'Zet zondag om 10 uur brunch met Lotte in mijn agenda';
    // The model wrote today's date with the request's hour.
    const filled = { at: at(22, 10), allDay: false };
    expect(parseWhen(saidDayFor(filled, q, NOW, reads) ?? '', NOW)?.at).toBe(at(27, 10));
    // An afternoon hour written as such keeps its half of the day.
    const pm = 'Trag am Sonntag um 4 Uhr Kaffee bei Oma ein';
    expect(parseWhen(saidDayFor({ at: at(22, 16), allDay: false }, pm, NOW, reads) ?? '', NOW)?.at).toBe(at(27, 16)); // prettier-ignore
    // The same day, another clock, two moments, or English words: nothing to repair.
    expect(saidDayFor({ at: at(27, 10), allDay: false }, q, NOW, reads)).toBeNull();
    expect(saidDayFor({ at: at(22, 11), allDay: false }, q, NOW, reads)).toBeNull();
    expect(saidDayFor(filled, 'Zet zondag om 10 uur en maandag om 12 uur iets in mijn agenda', NOW, reads)).toBeNull(); // prettier-ignore
    expect(saidDayFor(filled, 'Put brunch with Lotte in my calendar for Sunday at 10am', NOW, reads)).toBeNull(); // prettier-ignore
  });
});

describe('a reminder’s repeat in any language (M7)', () => {
  test('a repeat written as the time words is the repeat, the when left to be read', () => {
    expect(repeatOutOfWhen({ what: 'Tabletten', when: 'daily' })).toEqual({ what: 'Tabletten', repeat: 'daily' }); // prettier-ignore
    expect(repeatOutOfWhen({ what: 'Miete', when: 'every month' })).toEqual({ what: 'Miete', repeat: 'monthly' }); // prettier-ignore
    expect(repeatOutOfWhen({ what: 'Geburtstag', when: 'yearly' })).toEqual({ what: 'Geburtstag', repeat: 'yearly' }); // prettier-ignore
    // Words with a time, a day's own rule, or a repeat already there: as they are.
    for (const args of [
      { what: 'x', when: 'daily at 8am' },
      { what: 'x', when: 'every Monday' },
      { what: 'x', when: 'daily', repeat: 'weekly' },
      { what: 'x', when: 'tomorrow at 9' },
      { what: 'x' },
    ])
      expect(repeatOutOfWhen(args)).toBe(args);
  });

  test('a repeat the English reader does not read in the request is asked about, yes or no', async () => {
    const q = 'Erinnere mich am Mittwoch um 11 Uhr an die Werkstatt';
    const once = model('no');
    expect(await withAskedRepeat({ what: 'Werkstatt', repeat: 'weekly' }, q, once.ask)).toEqual({ what: 'Werkstatt' }); // prettier-ignore
    expect(once.calls).toEqual([{ prompt: repeatPrompt(q), system: REPEAT_SYSTEM, max: 3 }]);
    // A repeat, or no clear answer: what the argument pass wrote stands.
    for (const reply of ['yes', '', 'Maybe']) {
      const args = { what: 'Chor', repeat: 'weekly' };
      expect(await withAskedRepeat(args, 'Erinnere mich jeden Mittwoch an den Chor', model(reply).ask)).toBe(args); // prettier-ignore
    }
    expect(parseRepeats('Yes')).toBe(true);
    expect(parseRepeats(' no.')).toBe(false);
    expect(parseRepeats('not sure')).toBeNull();
    expect(parseRepeats('once')).toBeNull();
  });

  test('nothing is asked with no repeat filled, or where the English reader reads one', async () => {
    for (const [args, q] of [
      [{ what: 'bins' }, 'Remind me on Wednesday at 11 about the bins'],
      [{ what: 'bins', repeat: 'weekly' }, 'Remind me every Wednesday at 11 about the bins'],
      [{ what: 'pills', repeat: 'daily' }, 'Remind me daily at 8 to take my pills'],
    ] as const) {
      const m = model('no');
      expect(await withAskedRepeat(args, q, m.ask)).toBe(args);
      expect([q, m.calls.length]).toEqual([q, 0]);
    }
  });

  test('through the argument step: the rule kept, the request’s clock read, a one-off left alone', async () => {
    // The model writes the repeat as the time words; the request's own clock is its time.
    const daily = 'Erinnere mich jeden Tag um 19:30 Uhr an die Blumen';
    const replies = (first: string) => async (_p: string, system: string) =>
      system === REPEAT_SYSTEM ? 'yes' : first;
    const g = await fillCall(daily, 'reminder', {
      ask: replies('{"tool":"reminder","args":{"what":"Blumen gießen","when":"daily"}}'),
      now: NOW,
    });
    expect(g?.args.repeat).toBe('daily');
    expect(parseWhen(String(g?.args.when), NOW)?.at).toBe(at(22, 19, 30));
    // A reminder for one day that came back weekly: the model says it has no word for every.
    const one = 'Erinnere mich am Mittwoch um 11:15 Uhr an die Werkstatt';
    const asked: string[] = [];
    const h = await fillCall(one, 'reminder', {
      ask: async (_p, system) => {
        asked.push(system);
        return system === REPEAT_SYSTEM
          ? 'no'
          : '{"tool":"reminder","args":{"what":"Werkstatt","when":"Wednesday at 11:15am","repeat":"weekly"}}';
      },
      now: NOW,
    });
    expect(h?.args.repeat).toBeUndefined();
    expect(parseWhen(String(h?.args.when), NOW)?.at).toBe(at(23, 11, 15));
    expect(asked.filter((x) => x === REPEAT_SYSTEM)).toHaveLength(1);
  });
});

describe('a catch-up and a forget in any language (M13)', () => {
  const recap: Decision = { kind: 'do', tool: 'recap' };
  const tool = (name: string): Decision => ({ kind: 'do', tool: name });

  test('the forget question: a short request with a length of time or today, not English', () => {
    for (const q of [
      'Lösch die letzten fünf Minuten',
      'Efface la dernière heure',
      'Borra los últimos veinte minutos',
      'Cancella l’ultima ora',
      '直前の15分を消して',
      'Wis de laatste tien minuten',
      'Usuń ostatnie pół godziny',
      'Vergiss das von heute',
    ])
      expect([q, mayBeForget(recap, q, NOW)]).toEqual([q, true]);
    // The picks such a request strays to, and the honest answer; never a timer or a reminder.
    const q = 'Lösch die letzten fünf Minuten';
    for (const name of ['missed', 'activity', 'memory_search', 'todo_list', 'delete_event'])
      expect([name, mayBeForget(tool(name), q, NOW)]).toEqual([name, true]);
    expect(mayBeForget({ kind: 'answer', cannot: 'I cannot do that.' }, q, NOW)).toBe(true);
    expect(mayBeForget({ kind: 'answer', memory: true }, q, NOW)).toBe(true);
    for (const d of [
      tool('timer'),
      tool('reminder'),
      tool('app_setting'),
      { kind: 'answer' },
      { kind: 'answer', care: 'support', memory: true },
      { kind: 'lookup' },
      { kind: 'do', tool: 'recap', args: { topic: 'x' } },
    ] as Decision[])
      expect([d, mayBeForget(d, q, NOW)]).toEqual([d, false]);
  });

  test('not asked of English, of a span the English reader reads, a clock, or a long request', () => {
    for (const q of [
      'Wipe what you kept from the last ten minutes',
      'Sum up the last hour',
      'What did I do for 20 minutes after lunch?',
      'Was war um 14:30 Uhr los?',
      'Fasse zusammen, was ich gesagt habe',
      'Was habe ich in den letzten zehn Minuten gesagt, als wir über die Reise nach Lissabon und das Hotel gesprochen haben?',
    ])
      expect([q, mayBeForget(recap, q, NOW)]).toEqual([q, false]);
  });

  test('the catch-up question: a recap or the honest "cannot", not English, no chat before', () => {
    for (const q of [
      'Was ist passiert, während ich geschlafen habe?',
      'Quoi de neuf depuis que je suis parti ?',
      '¿Me he perdido algo mientras conducía?',
      '寝ている間に何かありましたか？',
    ]) {
      expect([q, mayBeCatchUp(recap, q, false)]).toEqual([q, true]);
      expect([q, mayBeCatchUp({ kind: 'answer', cannot: 'x' }, q, false)]).toEqual([q, true]);
      // A chat a recap could be about: left with the recap.
      expect([q, mayBeCatchUp(recap, q, true)]).toEqual([q, false]);
      // Any other pick is not asked about.
      for (const d of [tool('missed'), tool('memory_search'), { kind: 'answer' }] as Decision[])
        expect([q, d, mayBeCatchUp(d, q, false)]).toEqual([q, d, false]);
    }
    for (const q of ['Sum up what I did this morning', 'What did I miss while I was out?'])
      expect([q, mayBeCatchUp(recap, q, false)]).toEqual([q, false]);
  });

  test('what reads as English: plain letters, and no other language’s short words ahead', () => {
    for (const q of [
      'Sum up my day',
      'Recap today',
      'Give me a summary of yesterday',
      'What did I say about the budget?',
    ])
      expect([q, plainlyEnglish(q)]).toEqual([q, true]);
    for (const q of [
      'Che cosa è successo mentre dormivo?',
      'Wat heb ik gemist?',
      'Podsumuj mój dzień',
      'Resume o meu dia',
      '今日のまとめ',
    ])
      expect([q, plainlyEnglish(q)]).toEqual([q, false]);
  });

  test('the prompts carry the request, and only a yes is a yes', () => {
    const q = 'Lösch die letzten fünf Minuten';
    expect(forgetPrompt(q)).toContain(JSON.stringify(q));
    expect(catchUpPrompt(q)).toContain(JSON.stringify(q));
    expect(forgetPrompt(q)).toMatch(/yes or no:$/);
    expect(parseYesNo('yes')).toBe(true);
    expect(parseYesNo('"No."')).toBe(false);
    expect(parseYesNo('Yesterday')).toBeNull();
    expect(parseYesNo('')).toBeNull();
  });
});

describe('a setting switched until a clock time, sent to the world clock (M5)', () => {
  test('the world clock’s line in the pick check says what it cannot do', () => {
    expect(pickedLine({ kind: 'do', tool: 'time_in' })).toMatch(
      /^time_in: .*; it cannot switch a setting of the phone on or off until a time/,
    );
  });
});
