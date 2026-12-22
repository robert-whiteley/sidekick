import {
  hoursAt,
  hoursOnDay,
  parseOpeningHours,
  type EvalContext,
  type OpeningHours,
} from '@/web/opening-hours-logic';

// Week of 21 Dec 2026: Mon 21 … Sun 27. Times are local.
const at = (day: number, h: number, m = 0, month = 11, year = 2026) =>
  new Date(year, month, day, h, m);
const hm = (d: Date | null | undefined) =>
  d
    ? `${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
    : d;

function oh(text: string): OpeningHours {
  const h = parseOpeningHours(text);
  if (!h) throw new Error(`did not parse: ${text}`);
  return h;
}

describe('opening hours: reading the tag', () => {
  it.each([
    '24/7',
    'Mo-Fr 08:00-18:00',
    'Mo-Fr 08:00-12:00,13:00-17:30; Sa 09:00-12:00',
    'Mo-Fr 08:00-18:00, Sa 09:00-13:00',
    'Mo,We,Fr 09:00-17:00',
    'Fr-Mo 10:00-16:00',
    'Mo-Su 22:00-02:00',
    'Mo-Fr 08:00-18:00; PH off',
    'Mo-Sa 09:00-18:00; Su[1] 10:00-14:00',
    'Apr-Oct Mo-Su 10:00-18:00; Nov-Mar Sa,Su 10:00-16:00',
    'Mo-Fr 09:00-17:00; Dec 24-26 off',
    'Mo-Su 17:00+',
    'Mo-Fr 08:00-18:00 "phone first"',
    '"by appointment"',
    'Mo-Fr 09:00-17:00 || "by appointment"',
    'sunrise-sunset',
    'Mo-Fr: 08:00-17:00',
    '2026 Dec 31 10:00-14:00; Mo-Fr 09:00-17:00',
    'Mo-Fr 08:00-18:00; We 12:00-14:00 off',
    'Mo-Fr 09:00-17:00; Sa unknown',
    'Dec 24-Jan 02 off',
    'Mo[-1] 09:00-12:00',
  ])('reads %s', (text) => {
    expect(parseOpeningHours(text)).not.toBeNull();
  });

  it.each([
    '',
    'week 1-26 Mo-Fr 09:00-17:00',
    'easter off',
    'Mo-Fr 10:00-16:00/90',
    'sunset-01:00',
    '(sunrise+00:30)-18:00',
    'Mo-Fr 09:00-17:00 "unclosed',
    'whenever we like',
    'Mo-Fr 09:00',
    'Mo-Fr 25:99-26:00',
  ])('does not guess at %s', (text) => {
    expect(parseOpeningHours(text)).toBeNull();
  });
});

describe('opening hours: open or closed', () => {
  it('24/7 is always open with no closing time', () => {
    const s = hoursAt(oh('24/7'), at(21, 3));
    expect(s.open).toBe(true);
    expect(s.closes).toBeNull();
  });

  it('weekdays: open in hours, closes at the end, opens next morning or Monday', () => {
    const h = oh('Mo-Fr 08:00-18:00');
    const mon = hoursAt(h, at(21, 10));
    expect(mon.open).toBe(true);
    expect(hm(mon.closes)).toBe('21 18:00');
    const night = hoursAt(h, at(21, 19));
    expect(night.open).toBe(false);
    expect(hm(night.opens)).toBe('22 08:00');
    const sat = hoursAt(h, at(26, 12));
    expect(sat.open).toBe(false);
    expect(hm(sat.opens)).toBe('28 08:00');
  });

  it('a lunch break closes between the two times', () => {
    const h = oh('Mo-Fr 08:00-12:00,13:00-17:30; Sa 09:00-12:00');
    expect(hoursAt(h, at(22, 12, 30)).open).toBe(false);
    expect(hm(hoursAt(h, at(22, 12, 30)).opens)).toBe('22 13:00');
    expect(hm(hoursAt(h, at(22, 13, 30)).closes)).toBe('22 17:30');
    expect(hoursAt(h, at(26, 10)).open).toBe(true);
    expect(hoursAt(h, at(27, 10)).open).toBe(false);
  });

  it('a later rule replaces the day, an added rule adds to it', () => {
    const later = oh('Mo-Sa 09:00-18:00; Sa 10:00-14:00');
    expect(hoursAt(later, at(26, 9, 30)).open).toBe(false);
    expect(hoursAt(later, at(26, 11)).open).toBe(true);
    const added = oh('Mo-Fr 08:00-12:00, Fr 14:00-16:00');
    expect(hoursAt(added, at(25, 15)).open).toBe(true);
    expect(hoursAt(added, at(24, 15)).open).toBe(false);
  });

  it('a range of weekdays across the weekend', () => {
    const h = oh('Fr-Mo 10:00-16:00');
    expect(hoursAt(h, at(27, 11)).open).toBe(true);
    expect(hoursAt(h, at(21, 11)).open).toBe(true);
    expect(hoursAt(h, at(22, 11)).open).toBe(false);
  });

  it('past midnight: open into the next morning', () => {
    const h = oh('Mo-Sa 22:00-02:00');
    const late = hoursAt(h, at(26, 1));
    expect(late.open).toBe(true);
    expect(hm(late.closes)).toBe('26 02:00');
    // Saturday night runs into Sunday morning.
    expect(hoursAt(h, at(27, 1)).open).toBe(true);
    expect(hoursAt(h, at(27, 3)).open).toBe(false);
    expect(hm(hoursAt(h, at(27, 3)).opens)).toBe('28 22:00');
  });

  it('a closing time of 24:00 joins the next day', () => {
    const s = hoursAt(oh('Mo-Su 06:00-24:00'), at(21, 23));
    expect(s.open).toBe(true);
    expect(hm(s.closes)).toBe('22 00:00');
  });

  it('public holidays come from the callback', () => {
    const h = oh('Mo-Fr 08:00-18:00; PH off');
    const christmas: EvalContext = { holiday: (d) => d.getMonth() === 11 && d.getDate() === 25 };
    expect(hoursAt(h, at(25, 10), christmas).open).toBe(false);
    expect(hoursAt(h, at(24, 10), christmas).open).toBe(true);
    // Not known: the weekday rule stands.
    expect(hoursAt(h, at(25, 10)).open).toBe(true);
    const phOpen = oh('Mo-Fr 08:00-18:00; PH 10:00-12:00');
    expect(hoursAt(phOpen, at(25, 11), christmas).open).toBe(true);
    expect(hoursAt(phOpen, at(25, 14), christmas).open).toBe(false);
  });

  it('dates and months', () => {
    const h = oh('Mo-Fr 09:00-17:00; Dec 24-26 off');
    expect(hoursAt(h, at(24, 10)).open).toBe(false);
    expect(hoursAt(h, at(23, 10)).open).toBe(true);
    const season = oh('Apr-Oct Mo-Su 10:00-18:00; Nov-Mar Sa,Su 10:00-16:00');
    expect(hoursAt(season, at(21, 11)).open).toBe(false);
    expect(hoursAt(season, at(26, 11)).open).toBe(true);
    expect(hoursAt(season, at(26, 17)).open).toBe(false);
    expect(hoursAt(season, at(15, 17, 0, 6)).open).toBe(true);
    const newYear = oh('Mo-Su 09:00-17:00; Dec 24-Jan 02 off');
    expect(hoursAt(newYear, at(1, 10, 0, 0, 2027)).open).toBe(false);
    expect(hoursAt(newYear, at(3, 10, 0, 0, 2027)).open).toBe(true);
  });

  it('a year limits a rule to it', () => {
    const h = oh('2026 Dec 31 10:00-14:00; Mo-Fr 09:00-17:00');
    // The later rule replaces 31 Dec 2026 (a Thursday) too: the order of rules counts.
    expect(hoursAt(h, at(31, 16)).open).toBe(true);
    const first = oh('Mo-Fr 09:00-17:00; 2026 Dec 31 10:00-14:00');
    expect(hoursAt(first, at(31, 16)).open).toBe(false);
    expect(hoursAt(first, at(31, 11)).open).toBe(true);
  });

  it('the nth weekday of the month', () => {
    const h = oh('Mo-Sa 09:00-18:00; Su[1] 10:00-14:00');
    expect(hoursAt(h, at(6, 11)).open).toBe(true);
    expect(hoursAt(h, at(13, 11)).open).toBe(false);
    const last = oh('Mo[-1] 09:00-12:00');
    expect(hoursAt(last, at(28, 10)).open).toBe(true);
    expect(hoursAt(last, at(21, 10)).open).toBe(false);
  });

  it('closed times inside open ones', () => {
    const h = oh('Mo-Fr 08:00-18:00; We 12:00-14:00 off');
    expect(hoursAt(h, at(23, 13)).open).toBe(false);
    expect(hoursAt(h, at(23, 15)).open).toBe(true);
    expect(hoursAt(h, at(22, 13)).open).toBe(true);
  });

  it('an open end has no closing time', () => {
    const s = hoursAt(oh('Mo-Su 17:00+'), at(21, 20));
    expect(s.open).toBe(true);
    expect(s.openEnd).toBe(true);
    expect(s.closes).toBeNull();
  });

  it('a comment or an unknown state is not a yes or a no', () => {
    expect(hoursAt(oh('"by appointment"'), at(21, 10)).open).toBeNull();
    expect(hoursAt(oh('"by appointment"'), at(21, 10)).comment).toBe('by appointment');
    expect(hoursAt(oh('Mo-Fr 09:00-17:00; Sa unknown'), at(26, 10)).open).toBeNull();
    const withNote = hoursAt(oh('Mo-Fr 08:00-18:00 "phone first"'), at(21, 9));
    expect(withNote.open).toBe(true);
    expect(withNote.comment).toBe('phone first');
  });

  it('a fallback rule only for days the rules before it do not match', () => {
    const h = oh('Mo-Fr 09:00-17:00 || "by appointment"');
    expect(hoursAt(h, at(21, 10)).open).toBe(true);
    expect(hoursAt(h, at(26, 10)).open).toBeNull();
  });

  it('sun times come from the callback, unknown without it', () => {
    const h = oh('sunrise-sunset');
    const sun: EvalContext = {
      sun: () => ({ dawn: 7 * 60, sunrise: 8 * 60, sunset: 16 * 60, dusk: 17 * 60 }),
    };
    expect(hoursAt(h, at(21, 12), sun).open).toBe(true);
    expect(hm(hoursAt(h, at(21, 12), sun).closes)).toBe('21 16:00');
    expect(hoursAt(h, at(21, 12)).open).toBeNull();
  });
});

describe('opening hours: a day in words', () => {
  it('lists the day, closed, or open all day', () => {
    expect(hoursOnDay(oh('Mo-Fr 08:00-12:00,13:00-17:30'), at(21, 0))).toBe(
      '08:00-12:00, 13:00-17:30',
    );
    expect(hoursOnDay(oh('Mo-Fr 08:00-18:00'), at(27, 0))).toBe('closed');
    expect(hoursOnDay(oh('24/7'), at(27, 0))).toBe('open all day');
    expect(hoursOnDay(oh('Mo-Su 22:00-02:00'), at(27, 0))).toBe('22:00-02:00');
    expect(hoursOnDay(oh('Mo-Su 06:00-24:00'), at(27, 0))).toBe('06:00-24:00');
    expect(hoursOnDay(oh('Mo-Su 17:00+'), at(27, 0))).toBe('17:00-open end');
    expect(hoursOnDay(oh('"by appointment"'), at(27, 0))).toBe('not known "by appointment"');
  });
});
