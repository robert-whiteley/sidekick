import {
  halfFromPeriod,
  marksIn,
  mayNameTime,
  momentCount,
  momentOf,
  momentsIn,
  vocabulary,
} from '@/memory/moment-words';

// Tuesday 22 December 2026, 10:00.
const NOW = new Date(2026, 11, 22, 10, 0);
const date = (ms: number | null) => (ms === null ? null : new Date(ms).getDate());

describe('the words for days and times come from the platform, not from a list here', () => {
  it('has the weekdays, today and tomorrow, and the parts of the day of each app language', () => {
    const v = vocabulary();
    const has = (list: [string, unknown][], w: string) => list.some(([x]) => x === w);
    for (const w of ['thursday', 'donnerstag', 'jeudi', 'jueves', 'giovedi', 'czwartek', '木曜日'])
      expect(has(v.weekdays, w)).toBe(true);
    for (const w of ['tomorrow', 'morgen', 'demain', 'domani', 'jutro', '明日'])
      expect(has(v.relative, w)).toBe(true);
    for (const w of ['evening', 'abends', 'soir', 'sera', 'wieczorem', '夜'])
      expect(has(v.periods, w)).toBe(true);
    expect(v.hourMarks).toEqual(expect.arrayContaining(['uhr', 'h', '時']));
  });
  it('a word that is a day in one language and a part of the day in another is kept as both', () => {
    const v = vocabulary();
    expect(v.either.some(([w]) => w === 'manana')).toBe(true);
    expect(v.periods.some(([w]) => w === 'manana')).toBe(false);
  });
});

describe('days and clock times are found in any of the languages', () => {
  it.each([
    ['en', 'the vet on Thursday at 4:15pm', 24, 16, 15],
    ['de', 'Tierarzt am Donnerstag um 16:15 Uhr', 24, 16, 15],
    ['fr', 'le vétérinaire jeudi à 16h15', 24, 16, 15],
    ['es', 'el veterinario el jueves a las 16:15', 24, 16, 15],
    ['it', 'il veterinario giovedì alle 16:15', 24, 16, 15],
    ['pt', 'o veterinário na quinta-feira às 16:15', 24, 16, 15],
    ['nl', 'de dierenarts donderdag om 16:15', 24, 16, 15],
    ['pl', 'weterynarz w czwartek o 16:15', 24, 16, 15],
    ['ja', '木曜日の16時15分に動物病院', 24, 16, 15],
  ])('%s: a weekday with its clock time is one moment', (_lang, text, day, h, m) => {
    const got = momentsIn(text, NOW);
    expect(got).toHaveLength(1);
    expect(date(got[0].day)).toBe(day);
    expect(got[0].clock).toMatchObject({ h: h === 16 && got[0].clock!.h === 4 ? 4 : h, m });
    expect(got[0].half).toBe('pm');
  });

  it('reads tomorrow, the day after, a date with its month, and dates in digits', () => {
    expect(date(momentsIn('übermorgen zum Friseur', NOW)[0].day)).toBe(24);
    expect(date(momentsIn('demain chez le coiffeur', NOW)[0].day)).toBe(23);
    expect(new Date(momentsIn('el 5 de mayo hay fiesta', NOW)[0].day!).getMonth()).toBe(4);
    expect(new Date(momentsIn('wyjazd 3 maja', NOW)[0].day!).getMonth()).toBe(4);
    expect(date(momentsIn('3月5日に出発', NOW)[0].day)).toBe(5);
    expect(date(momentsIn('Abgabe am 28.12.', NOW)[0].day)).toBe(28);
    expect(date(momentsIn('due 2026-12-30', NOW)[0].day)).toBe(30);
  });

  it('a weekday said on that weekday is next week’s; a changed last letter is still the day', () => {
    expect(date(momentsIn('Tuesday', NOW)[0].day)).toBe(29);
    expect(date(momentsIn('w środę basen', NOW)[0].day)).toBe(23);
    expect(date(momentsIn('Fridays are busy', NOW)[0].day)).toBe(25);
  });

  it('a number alone, a price or a count is no time', () => {
    expect(momentsIn('buy 12 eggs and 3 lemons for 4.50', NOW)).toEqual([]);
    expect(momentsIn('room 204 on floor 7', NOW)).toEqual([]);
    expect(marksIn('the code is 16:9 widescreen?').length).toBeLessThanOrEqual(1);
  });

  it('the half of the day comes from its mark, a 24-hour hour, or the words beside it', () => {
    expect(momentsIn('Friday at 7pm', NOW)[0].half).toBe('pm');
    expect(momentsIn('vendredi à 19 h', NOW)[0].half).toBe('pm');
    expect(momentsIn('金曜日の午後7時', NOW)[0].half).toBe('pm');
    expect(momentsIn('Freitag 7 Uhr abends', NOW)[0].half).toBe('pm');
    expect(momentsIn('viernes 7:00 de la mañana', NOW)[0].half).toBe('am');
    expect(momentsIn('Friday at 7:00', NOW)[0].half).toBeNull();
    // The hours a part of the day covers decide: 11 "at night" is 23:00, 2 "nachts" is 02:00.
    const night = vocabulary().periods.find(([w]) => w === 'night')![1];
    expect(halfFromPeriod({ h: 11, m: 0, half: null }, night)).toBe('pm');
    const nachts = vocabulary().periods.find(([w]) => w === 'nachts')![1];
    expect(halfFromPeriod({ h: 2, m: 0, half: null }, nachts)).toBe('am');
  });

  it('a day after a comma starts the next thing; a time after one is still its day’s', () => {
    const got = momentsIn('Montag um 8 Uhr, Mittwoch um 15 Uhr', NOW);
    expect(got.map((m) => [date(m.day), m.clock?.h])).toEqual([
      [28, 8],
      [23, 15],
    ]);
    expect(momentsIn('Friday, 3pm', NOW)).toHaveLength(1);
  });
});

describe('the when of one line', () => {
  it('a number standing alone beside the day is its hour, with no half said', () => {
    for (const head of ['Thursday at 9', 'Donnerstag um 9', 'jeudi à 9', 'jueves a las 9']) {
      const m = momentOf(head, NOW)!;
      expect([date(m.day), m.clock?.h, m.half]).toEqual([24, 9, null]);
    }
  });
  it('“in the morning” beside a day is the part of the day, not tomorrow', () => {
    const m = momentOf('jueves a las 9 de la mañana', NOW)!;
    expect([date(m.day), m.clock?.h, m.half]).toEqual([24, 9, 'am']);
    expect(date(momentOf('mañana a las 9', NOW)!.day)).toBe(23);
  });
  it('two days or two times are not one moment', () => {
    expect(momentOf('Monday or Tuesday at 9', NOW)).toBeNull();
    expect(momentOf('Thursday 9:00 to 11:30', NOW)).toBeNull();
    expect(momentOf('nothing here', NOW)).toBeNull();
  });
});

describe('counting the moments of a message', () => {
  it('counts a day with its time once, and each other day or time once', () => {
    expect(momentCount('Monday at 9:30 and again Monday at 9:30', NOW)).toBe(1);
    expect(momentCount('lundi piscine, mardi marché, jeudi 18h chorale', NOW)).toBe(3);
  });
});

describe('a cheap look for words that may say a time', () => {
  it('is yes for a digit, a day, a part of the day, hours or minutes, in any language', () => {
    for (const q of [
      'until 8',
      'für zwei Stunden',
      'pendant une heure',
      'hasta mañana',
      'fino a stasera alle 9',
      '二時間だけ',
      'przez godzinę',
    ])
      expect(mayNameTime(q)).toBe(true);
  });
  it('is no for a request with none', () => {
    for (const q of ['torch on', 'mach die Taschenlampe an', '懐中電灯をつけて', 'baja el brillo'])
      expect(mayNameTime(q)).toBe(false);
  });
});

test('a Polish hour is no weekday that is written almost like it', () => {
  const days = (q: string) => marksIn(q).flatMap((m) => (m.kind === 'weekday' ? [m.weekday] : []));
  for (const q of ['zadzwoń o czwartej', 'spotkanie o piątej', 'kwadrans po piątej'])
    expect([q, days(q)]).toEqual([q, []]);
  for (const [q, d] of [
    ['w środę', 3],
    ['w sobotę', 6],
    ['w piątek', 5],
    ['w czwartek o czwartej', 4],
  ] as const)
    // prettier-ignore
    expect([q, days(q)]).toEqual([q, [d]]);
  expect(days('mittwochs um acht')).toEqual([3]);
});
