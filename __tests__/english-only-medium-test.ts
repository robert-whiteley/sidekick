/**
 * The medium list of docs/ENGLISH-ONLY-AUDIT.md: what code now reads in any language of the app,
 * with the platform's locale data, the app's own tables or a one-letter reading by the model.
 * The sentences are made up for this test; none is in a prompt or a bench.
 */
import { parsePhotoPick, PHOTO_PICK_SYSTEM, photoPickPrompt } from '@/engine/photo-pick-logic';
import { pickedLine } from '@/engine/decide-logic';
import {
  englishMisses,
  halfUnsaid,
  neutralWhen,
  saidWhen,
  readWhenWords,
  whenWords,
  type HalfPass,
} from '@/engine/when-neutral-logic';
import { HALF_SYSTEM, halfPrompt, parseHalf } from '@/engine/long-input';
import { SPAN_TOOLS, toolByName, wantsModelRange, pastDayRange } from '@/engine/tools-logic';
import {
  agreesNow,
  CONSENT_ASK_SYSTEM,
  CONSENT_REPLY_SYSTEM,
  CONSENT_WINDOW_MS,
  consentAgreed,
  consentAsked,
  lineFate,
  type OwnerLine,
} from '@/memory/consent';
import { parseWhen, withDatesBeside, withRealDates } from '@/memory/followup-logic';
import { pastDaysNamed, spanIn } from '@/memory/moment-words';

/** Tuesday 22 December 2026, 10:00. */
const NOW = new Date(2026, 11, 22, 10, 0);
const at = (date: number, h: number, m = 0) => new Date(2026, 11, date, h, m).getTime();
const HALF: HalfPass = { system: HALF_SYSTEM, prompt: halfPrompt, parse: parseHalf };

/** A model that answers every prompt with [reply] and counts the prompts. */
const model = (reply: string | ((prompt: string, system: string) => string)) => {
  const calls: { prompt: string; system: string; max: number }[] = [];
  const ask = async (prompt: string, system: string, max: number) => {
    calls.push({ prompt, system, max });
    return typeof reply === 'string' ? reply : reply(prompt, system);
  };
  return { ask, calls };
};

describe('a time left in the person’s language (M1)', () => {
  const read = (when: string, half: 'am' | 'pm' | null = null) => {
    const r = readWhenWords(when, NOW);
    const words = r ? whenWords(r, NOW, half) : '';
    return words ? parseWhen(words, NOW) : null;
  };

  test('a day and a clock time, in eight languages', () => {
    for (const [when, want] of [
      ['übermorgen um 14:45 Uhr', at(24, 14, 45)],
      ['samedi à 20h15', at(26, 20, 15)],
      ['el jueves a las 16:00', at(24, 16)],
      ['domani alle 21:30', at(23, 21, 30)],
      ['明日の17時', at(23, 17)],
      ['zaterdag om 13 uur', at(26, 13)],
      ['amanhã às 22h', at(23, 22)],
      ['w czwartek o 18:20', at(24, 18, 20)],
      ['le 28 décembre à 15h', at(28, 15)],
    ] as const)
      expect([when, read(when)?.at]).toEqual([when, want]);
  });

  test('a length of time is from now', () => {
    for (const [when, minutes] of [
      ['in 35 Minuten', 35],
      ['dans 3 heures', 180],
      ['en 50 minutos', 50],
      ['tra 20 minuti', 20],
      ['40分後', 40],
      ['over 2 uur', 120],
      ['daqui a 10 minutos', 10],
      ['za 5 godzin', 300],
      ['in 2 Wochen', 20160],
    ] as const) {
      expect([when, spanIn(when)?.minutes]).toEqual([when, minutes]);
      const r = read(when);
      // Days and weeks are a day with no time; minutes and hours are to the minute.
      if (minutes < 1440) expect([when, r?.at]).toEqual([when, NOW.getTime() + minutes * 60_000]);
      else expect(r?.allDay).toBe(true);
    }
    // A day of the month in writing without spaces is no length of time.
    expect(spanIn('12月25日')).toBeNull();
    // Two lengths: not read.
    expect(spanIn('20 minutes or 2 hours')).toBeNull();
  });

  test('the half of the day: said by the words, by the clock, or asked', () => {
    // Said: a 24-hour time, a mark, the words for a part of the day.
    expect(halfUnsaid(readWhenWords('morgen um 19 Uhr', NOW)!)).toBe(false);
    expect(halfUnsaid(readWhenWords('明日の午前8時', NOW)!)).toBe(false);
    expect(read('jutro o 6 rano')?.at).toBe(at(23, 6));
    // Not said, under ten: asked.
    const open = readWhenWords('morgen um 7', NOW)!;
    expect(halfUnsaid(open)).toBe(true);
    expect(parseWhen(whenWords(open, NOW, 'pm'), NOW)?.at).toBe(at(23, 19));
    expect(parseWhen(whenWords(open, NOW, 'am'), NOW)?.at).toBe(at(23, 7));
    // Asked and not clear: as the English reader reads a bare hour (1 to 6 the afternoon).
    expect(read('demain à 4h')?.at).toBe(at(23, 16));
    expect(read('demain à 8h')?.at).toBe(at(23, 8));
    // Ten and eleven with nothing said are the morning's.
    expect(halfUnsaid(readWhenWords('vrijdag om 11 uur', NOW)!)).toBe(false);
  });

  test('a time with no day that has passed today is tomorrow’s', () => {
    expect(read('um 9:30 Uhr')?.at).toBe(at(23, 9, 30));
    expect(read('um 15:30 Uhr')?.at).toBe(at(22, 15, 30));
  });

  test('a day alone is whole only with nothing else of weight beside it', () => {
    const plain = readWhenWords('am Freitag', NOW);
    expect(plain?.kind === 'moment' && plain.whole).toBe(true);
    expect(read('am Freitag')).toEqual({ at: at(25, 9), allDay: true });
    const more = readWhenWords('vendredi en fin de matinée', NOW);
    expect(more?.kind === 'moment' && more.whole).toBe(false);
    // Nothing named: not read.
    expect(readWhenWords('bald einmal', NOW)).toBeNull();
    // Two days: not read.
    expect(readWhenWords('lundi ou mardi', NOW)).toBeNull();
  });

  test('neutralWhen: no model call when the words say all; one letter for an open hour', async () => {
    const said = model('B');
    const q = 'Erinnere mich übermorgen um 14:45 Uhr an die Abgabe';
    expect(
      await neutralWhen({ what: 'Abgabe', when: 'übermorgen um 14:45 Uhr' }, q, NOW, said.ask, HALF, true), // prettier-ignore
    ).toBe('24 December 2026 at 2:45pm');
    expect(said.calls).toHaveLength(0);

    const open = model('B');
    const q2 = 'Recuérdame mañana a las 8 la cena con Inés';
    expect(
      await neutralWhen({ what: 'cena con Inés', when: 'mañana a las 8' }, q2, NOW, open.ask, HALF, true), // prettier-ignore
    ).toBe('23 December 2026 at 8:00pm');
    expect(open.calls).toHaveLength(1);
    expect(open.calls[0].system).toBe(HALF_SYSTEM);
    expect(open.calls[0].max).toBe(2);
  });

  test('neutralWhen: a clock the request does not say is no reading', async () => {
    const m = model('A');
    const q = 'Rappelle-moi demain à 18h30 de sortir les poubelles';
    expect(await neutralWhen({ when: 'demain à 9h' }, q, NOW, m.ask, HALF, true)).toBeNull();
  });

  test('neutralWhen: strict leaves words it cannot account for to the retry; after it, the day', async () => {
    const m = model('C');
    const q = 'Rappelle-moi vendredi en fin de matinée de passer à la poste';
    const args = { what: 'passer à la poste', when: 'vendredi en fin de matinée' };
    expect(await neutralWhen(args, q, NOW, m.ask, HALF, true)).toBeNull();
    expect(await neutralWhen(args, q, NOW, m.ask, HALF, false)).toBe('25 December 2026');
    // A when that names nothing: the one time the request names.
    const q2 = 'Przypomnij mi w czwartek o 18:20 o treningu';
    expect(await neutralWhen({ when: 'wieczorem jakoś' }, q2, NOW, m.ask, HALF, false)).toBe(
      '24 December 2026 at 6:20pm',
    );
  });
});

describe('consent asked and given in any language (M11)', () => {
  test('the English patterns answer at no cost', async () => {
    const m = model('B');
    expect(await consentAsked('Is it alright if I take notes?', m.ask)).toBe(true);
    expect(await consentAgreed('Is it alright if I take notes?', 'Sure, go ahead', m.ask)).toBe(true); // prettier-ignore
    expect(m.calls).toHaveLength(0);
  });

  // A model that reads: the letter of the line that says so, wherever it stands.
  const letterOf = (prompt: string, words: string) =>
    /^([A-C]): /m.exec(prompt.split('\n').find((l) => l.includes(words)) ?? '')?.[1] ?? '';
  const reads = (asks: boolean, agrees: boolean) =>
    model((prompt, system) =>
      system === CONSENT_ASK_SYSTEM
        ? letterOf(prompt, asks ? 'may record' : 'anything else')
        : letterOf(prompt, agrees ? 'they agree' : 'neither'),
    );

  test('another language is read by the model twice, the answers turned; both must say yes', async () => {
    const yes = reads(true, true);
    expect(await consentAsked('Stört es dich, wenn ich mitschreibe?', yes.ask)).toBe(true);
    expect(yes.calls).toHaveLength(2);
    expect(yes.calls[0].system).toBe(CONSENT_ASK_SYSTEM);
    expect(yes.calls[0].max).toBe(2);
    expect(yes.calls[0].prompt).not.toBe(yes.calls[1].prompt);
    expect(await consentAgreed('Stört es dich, wenn ich mitschreibe?', 'Nein, mach nur.', yes.ask)).toBe(true); // prettier-ignore
    expect(yes.calls).toHaveLength(4);
    expect(yes.calls[3].system).toBe(CONSENT_REPLY_SYSTEM);
    // A model that favours one letter, whatever is asked, never gives consent.
    for (const reply of ['A', 'B', 'C', '', 'maybe', 'Abc']) {
      const m = model(reply);
      expect([reply, await consentAsked('¿Puedo apuntar lo que digamos?', m.ask)]).toEqual([reply, false]); // prettier-ignore
      expect([reply, await consentAgreed('¿Puedo apuntar lo que digamos?', 'Vale.', m.ask)]).toEqual([reply, false]); // prettier-ignore
    }
    // A line that asks for nothing of the kind, a reply about something else: one reading, no.
    const no = reads(false, false);
    expect(await consentAsked('¿Me acercas el pan?', no.ask)).toBe(false);
    expect(await consentAgreed('¿Puedo apuntar lo que digamos?', '¿Qué hora es?', no.ask)).toBe(false); // prettier-ignore
    expect(no.calls).toHaveLength(2);
    // A pass that fails is no consent.
    const broken = async () => {
      throw new Error('model busy');
    };
    expect(await consentAsked('Je peux prendre des notes ?', broken)).toBe(false);
    expect(await consentAgreed('Je peux prendre des notes ?', 'Oui oui.', broken)).toBe(false);
  });

  test('agreesNow: asked only inside the window, the owner’s line read once', async () => {
    const m = reads(true, true);
    const last: OwnerLine = { text: 'メモを取ってもいいですか？', at: 1_000 };
    const base = { askedAt: 0, last, ask: m.ask };
    expect(await agreesNow({ ...base, text: 'どうぞ。', at: 5_000 })).toBe(true);
    expect(await agreesNow({ ...base, text: 'はい。', at: 9_000 })).toBe(true);
    // The owner's line is read once (two readings); each reply is read (two readings each).
    expect(m.calls.filter((c) => c.system === CONSENT_ASK_SYSTEM)).toHaveLength(2);
    expect(m.calls.filter((c) => c.system === CONSENT_REPLY_SYSTEM)).toHaveLength(4);
    // Outside the window, before the question, with no reader, or with no text: no.
    const n = m.calls.length;
    expect(await agreesNow({ ...base, text: 'はい。', at: 1_000 + CONSENT_WINDOW_MS })).toBe(false);
    expect(await agreesNow({ ...base, text: 'はい。', at: 500 })).toBe(false);
    expect(await agreesNow({ ...base, ask: null, text: 'はい。', at: 5_000 })).toBe(false);
    expect(await agreesNow({ ...base, text: '  ', at: 5_000 })).toBe(false);
    expect(m.calls).toHaveLength(n);
  });

  test('agreesNow: a line of the owner’s that asks nothing is never followed by consent', async () => {
    const m = reads(false, true);
    const last: OwnerLine = { text: 'Kommst du morgen mit zum Markt?', at: 1_000 };
    expect(await agreesNow({ text: 'Ja, gern.', at: 4_000, askedAt: 0, last, ask: m.ask })).toBe(
      false,
    );
    expect(m.calls).toHaveLength(1);
    expect(last.asked).toBe(false);
  });

  test('a yes still needs a voice to belong to, and the owner is always kept', () => {
    expect(
      lineFate({ consentMode: true, isOwner: false, hasVoice: false, consented: false, agrees: true }), // prettier-ignore
    ).toEqual({ keep: false, consentNow: false });
    expect(
      lineFate({ consentMode: true, isOwner: false, hasVoice: true, consented: false, agrees: true }), // prettier-ignore
    ).toEqual({ keep: true, consentNow: true });
    expect(
      lineFate({ consentMode: true, isOwner: false, hasVoice: true, consented: false, agrees: false }), // prettier-ignore
    ).toEqual({ keep: false, consentNow: false });
  });
});

describe('a past day named in any language (M9)', () => {
  const dayOf = (r: { from: number } | null) =>
    r ? new Date(r.from).toString().slice(0, 15) : null;
  const back = (days: number) =>
    new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate() - days).toString().slice(0, 15);
  // NOW is a Tuesday: the Thursday gone by is five days back, the Tuesday a week back.
  test('one weekday, date or today, for a request sorted to memory: that day, by code', () => {
    for (const q of [
      'Was habe ich letzten Donnerstag gemacht?',
      'Qu’est-ce qu’on a dit jeudi dernier ?',
      '先週の木曜日に誰と会いましたか？',
      'Co mówił Piotr w zeszły czwartek?',
    ])
      expect([q, dayOf(pastDayRange(q, null, true, NOW))]).toEqual([q, back(5)]);
    expect(dayOf(pastDayRange('Wat deed ik vorige week dinsdag?', null, true, NOW))).toBe(back(7));
    expect(dayOf(pastDayRange('Wat zei Anouk vandaag?', null, true, NOW))).toBe(back(0));
    const today = pastDayRange('Wat zei Anouk vandaag?', null, true, NOW)!;
    expect(today.to).toBe(NOW.getTime());
    const thu = pastDayRange('Was habe ich letzten Donnerstag gemacht?', null, true, NOW)!;
    expect(thu.to - thu.from).toBe(86_400_000);
    expect(thu.label).toMatch(/^Thu Dec 1\d$/);
  });

  test('not for tomorrow, two days, a clock, a number beside the day, or no day', () => {
    for (const q of [
      'Was steht morgen an?',
      'Was war am Montag und am Mittwoch?',
      'Wer rief am Montag um 15:30 an?',
      'Was war am Samstag vor 2 Wochen?',
      'What is the capital of Peru?',
    ])
      expect([q, pastDayRange(q, null, true, NOW)]).toEqual([q, null]);
  });

  test('only after the sorter, and only what the rules and the English words left', () => {
    const q = 'Was habe ich letzten Donnerstag gemacht?';
    expect(wantsModelRange(q, null)).toBe(false);
    expect(pastDayRange(q, null, false, NOW)).toBeNull();
    expect(pastDayRange(q, { from: 0, to: 1 }, true, NOW)).toBeNull();
    // An English question the words above already ask the model about is left to it.
    const en = 'What happened over the bank holiday on Monday?';
    expect(wantsModelRange(en, null)).toBe(true);
    expect(pastDayRange(en, null, true, NOW)).toBeNull();
    expect(SPAN_TOOLS.has('recap')).toBe(true);
  });
});

describe('a relative day kept with its date (M10)', () => {
  test('the date is written beside the word, in any language; the words stay', () => {
    expect(withRealDates('Mein Zahnarzttermin ist morgen', NOW)).toBe(
      'Mein Zahnarzttermin ist morgen (2026-12-23)',
    );
    expect(withRealDates('Le plombier passe après-demain', NOW)).toBe(
      'Le plombier passe après-demain (2026-12-24)',
    );
    expect(withRealDates('明日は母の誕生日です', NOW)).toBe('明日 (2026-12-23)は母の誕生日です');
    expect(withRealDates('La reunión es hoy', NOW)).toBe('La reunión es hoy (2026-12-22)');
    // Once dated, not dated again.
    const once = withDatesBeside('Odbiór paczki jest jutro', NOW);
    expect(once).toBe('Odbiór paczki jest jutro (2026-12-23)');
    expect(withDatesBeside(once, NOW)).toBe(once);
  });

  test('English is dated as before; a weekday in another language is left as said', () => {
    expect(withRealDates('My appointment is tomorrow at 9', NOW)).toContain('23 December 2026');
    expect(withRealDates('My appointment is tomorrow at 9', NOW)).not.toContain('(2026');
    expect(withRealDates('Der Kurs war letzten Freitag', NOW)).toBe('Der Kurs war letzten Freitag');
    expect(withRealDates('Nothing with a day in it', NOW)).toBe('Nothing with a day in it');
  });
});

describe('time words the English reader reads only part of (M1)', () => {
  const misses = (when: string) => {
    const e = parseWhen(when, NOW);
    return !!e && englishMisses(when, e, NOW, (w) => parseWhen(w, NOW));
  };

  test('a clock or a day left in the person’s language beside English words', () => {
    for (const when of [
      'tomorrow 8 Uhr',
      'Sunday at 11h',
      'dopodomani alle 20:45',
      'amanhã às 19h15',
    ])
      expect([when, misses(when)]).toEqual([when, true]);
  });

  test('English words are left to the English reader', () => {
    for (const when of [
      'tomorrow at 8am',
      'Sunday at 11',
      'tonight at 9',
      'next week',
      'the 3rd at noon',
      'on the 1st',
      'Feb 2',
      'day after tomorrow at 7',
      'Saturday morning',
      'in 3 hours',
      'this weekend',
      '14 January at 16:00',
    ])
      expect([when, misses(when)]).toEqual([when, false]);
  });
});

describe('the sorter’s repairs in any language (M5, M13)', () => {
  test('the lines the check reads say what each tool cannot do', () => {
    expect(pickedLine({ kind: 'do', tool: 'reminder' })).toContain('it cannot ');
    expect(pickedLine({ kind: 'do', tool: 'reminder' })).toContain('until a time');
    expect(pickedLine({ kind: 'do', tool: 'routine' })).toContain('once until a time');
    expect(pickedLine({ kind: 'do', tool: 'make_picture' })).toContain('chart or graph');
  });

  test('a photo sent with a pick of the picture maker: one letter says which', () => {
    expect(parsePhotoPick('A')).toBe(true);
    expect(parsePhotoPick(' "B"')).toBe(false);
    expect(parsePhotoPick('Answer')).toBeNull();
    expect(parsePhotoPick('')).toBeNull();
    expect(photoPickPrompt('Mach daraus ein Ölgemälde')).toContain('Mach daraus ein Ölgemälde');
    expect(PHOTO_PICK_SYSTEM).toContain('one letter');
  });
});

describe('a chart asked of the picture maker (M13)', () => {
  test('the picture maker names the one tool that draws a chart', () => {
    expect(toolByName('make_picture')?.limits?.instead).toBe('save_as');
    expect(toolByName('save_as')).toBeDefined();
    expect(pickedLine({ kind: 'do', tool: 'make_picture' })).toContain('it cannot draw a chart');
  });
});

describe('the days a question about the past names (M9)', () => {
  const day = (t: number) => new Date(t).toString().slice(0, 15);
  test('a weekday is the last one gone by, in any language; today is today', () => {
    const sunday = new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate() - (NOW.getDay() || 7));
    for (const q of [
      'Was war letzten Sonntag los?',
      'Qu’est-ce qui s’est passé dimanche dernier ?',
      '先週の日曜日に何がありましたか？',
      'Co się działo w zeszłą niedzielę?',
    ])
      expect([q, pastDaysNamed(q, NOW).map((d) => day(d.day))]).toEqual([q, [day(sunday.getTime())]]); // prettier-ignore
    expect(pastDaysNamed('Wat heb ik vandaag gedaan?', NOW).map((d) => day(d.day))).toEqual([day(NOW.getTime())]); // prettier-ignore
    expect(pastDaysNamed('Was mache ich morgen?', NOW)).toEqual([]);
    expect(pastDaysNamed('How was it?', NOW)).toEqual([]);
  });
});

describe('a reminder filled with the day and not its time (M1)', () => {
  test('the request’s one clock on that day is taken; another day, or no clock, is not', async () => {
    const friday = new Date(2026, 11, 25).getTime();
    const ask = model('B').ask;
    const half = { system: 'x', prompt: () => '', parse: () => null, tokens: 2 };
    const q = 'Erinnere mich am Freitag um 17:30 Uhr an den Elternabend';
    const read = await saidWhen({ title: 'Elternabend' }, q, NOW, ask, half, friday);
    expect(parseWhen(read ?? '', NOW)).toEqual({ at: new Date(2026, 11, 25, 17, 30).getTime(), allDay: false }); // prettier-ignore
    expect(await saidWhen({}, q, NOW, ask, half, new Date(2026, 11, 26).getTime())).toBeNull();
    expect(await saidWhen({}, 'Erinnere mich am Freitag an den Elternabend', NOW, ask, half, friday)).toBeNull(); // prettier-ignore
  });
});
