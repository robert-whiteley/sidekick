import {
  countryFor,
  findHoliday,
  holidayOn,
  holidaysIn,
  ruleDate,
  upcoming,
} from '@/integrations/holidays-logic';

const ymd = (d: Date) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
const us = countryFor('USA')!;
const gb = countryFor('the UK')!;
const ca = countryFor('Canada')!;

describe('public holidays by rule', () => {
  it('counts from Easter and from weekdays', () => {
    const on = (c: typeof us, name: string, y: number) =>
      ymd(holidaysIn(c, y).find((h) => h.name === name)!.date);
    expect(on(gb, 'Good Friday', 2026)).toBe('2026-4-3');
    expect(on(gb, 'Easter Monday', 2026)).toBe('2026-4-6');
    expect(on(gb, 'Spring bank holiday', 2026)).toBe('2026-5-25');
    expect(on(gb, 'Summer bank holiday', 2026)).toBe('2026-8-31');
    expect(on(us, 'Thanksgiving', 2026)).toBe('2026-11-26');
    expect(on(us, 'Memorial Day', 2026)).toBe('2026-5-25');
    expect(on(us, 'Martin Luther King Jr. Day', 2027)).toBe('2027-1-18');
    expect(on(ca, 'Victoria Day', 2026)).toBe('2026-5-18');
    expect(on(ca, 'Victoria Day', 2027)).toBe('2027-5-24');
  });

  it('reads a country said any usual way, and none it does not cover', () => {
    expect(countryFor('United Kingdom')?.code).toBe('GB');
    expect(countryFor('the Netherlands')?.code).toBe('NL');
    expect(countryFor('de')?.code).toBe('DE');
    expect(countryFor('Japan')).toBeNull();
  });

  it('lists the next ones into next year and finds one by its name', () => {
    const now = new Date(2026, 11, 13);
    expect(upcoming(gb, now, 3).map((h) => h.name)).toEqual([
      'Christmas Day',
      'Boxing Day',
      "New Year's Day",
    ]);
    expect(ymd(findHoliday(us, 'thanksgiving', now)!.date)).toBe('2027-11-25');
    expect(ymd(findHoliday(gb, 'easter', now, 2027)!.date)).toBe('2027-3-28');
    expect(findHoliday(gb, 'thanksgiving', now)).toBeNull();
    expect(holidayOn(us, new Date(2026, 6, 4))?.name).toBe('Independence Day');
    expect(holidayOn(us, new Date(2026, 6, 5))).toBeNull();
  });

  it('has a valid date for every rule of every year', () => {
    for (const c of ['US', 'GB', 'IE', 'CA', 'AU', 'NZ', 'DE', 'FR', 'ES', 'IT', 'NL'])
      for (const y of [2024, 2026, 2030])
        for (const h of holidaysIn(countryFor(c)!, y)) expect(h.date.getFullYear()).toBe(y);
    expect(ruleDate({ easter: 0 }, 2024).getMonth()).toBe(2);
  });
});
