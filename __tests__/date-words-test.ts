import { easter, readDate } from '@/integrations/date-words';
import { longDate } from '@/integrations/date-answers';

const now = new Date(2026, 10, 30, 10, 0); // Monday 30 November 2026
const said = (t: string, lean?: 'future' | 'past') => {
  const r = readDate(t, now, lean);
  return r?.kind === 'date' ? longDate(r.date) : (r?.text ?? null);
};

describe('readDate', () => {
  it('reads exact dates in the shapes the model writes', () => {
    expect(said('2026-12-25')).toBe('Friday 25 December 2026');
    expect(said('2026-12-25T00:00')).toBe('Friday 25 December 2026');
    expect(said('15 Dec 2026')).toBe('Tuesday 15 December 2026');
    expect(said('December 15th, 2026')).toBe('Tuesday 15 December 2026');
    expect(said('the 1st of March')).toBe('Monday 1 March 2027');
    expect(said('12-25')).toBe('Friday 25 December 2026');
  });
  it('says plainly when a date does not exist', () => {
    expect(said('2025-02-29')).toBe(
      "29 February 2025 doesn't exist: 2025 isn't a leap year, so February has 28 days.",
    );
    expect(said('29 February 2025')).toMatch(/^29 February 2025 doesn't exist/);
    expect(said('31 April 2026')).toBe("31 April 2026 doesn't exist: April 2026 has 30 days.");
    expect(said('31 April')).toMatch(/April has 30 days/);
    // No year: the next 29 February that exists.
    expect(said('29 February')).toBe('Tuesday 29 February 2028');
  });
  it('reads holidays, the next time they fall (or the last, looking back)', () => {
    expect(said('Christmas')).toBe('Friday 25 December 2026');
    expect(said('until Christmas Day')).toBe('Friday 25 December 2026');
    expect(said('Christmas Eve')).toBe('Thursday 24 December 2026');
    expect(said('christmas 2027')).toBe('Saturday 25 December 2027');
    expect(said("New Year's Day")).toBe('Friday 1 January 2027');
    expect(said('Halloween')).toBe('Sunday 31 October 2027');
    expect(said('Halloween', 'past')).toBe('Saturday 31 October 2026');
    expect(said('last Christmas')).toBe('Thursday 25 December 2025');
    expect(said('Easter')).toBe('Sunday 28 March 2027');
    expect(said('Good Friday')).toBe('Friday 26 March 2027');
    expect(said('Thanksgiving')).toBe('Thursday 25 November 2027');
    expect(said("St. Patrick's Day")).toBe('Wednesday 17 March 2027');
  });
  it('works out Easter for any year', () => {
    expect(longDate(easter(2024))).toBe('Sunday 31 March 2024');
    expect(longDate(easter(2025))).toBe('Sunday 20 April 2025');
    expect(longDate(easter(2026))).toBe('Sunday 5 April 2026');
  });
  it('reads days near now', () => {
    expect(said('today')).toBe('Monday 30 November 2026');
    expect(said('tomorrow')).toBe('Tuesday 1 December 2026');
    expect(said('next Friday')).toBe('Friday 4 December 2026');
    expect(said('Friday after next')).toBe('Friday 11 December 2026');
    expect(said('next Monday')).toBe('Monday 7 December 2026');
    expect(said('this Monday')).toBe('Monday 30 November 2026');
    expect(said('last Friday')).toBe('Friday 27 November 2026');
    expect(said('end of the month')).toBe('Monday 30 November 2026');
    expect(said('end of next month')).toBe('Thursday 31 December 2026');
    expect(said('start of next month')).toBe('Tuesday 1 December 2026');
    expect(said('end of the year')).toBe('Thursday 31 December 2026');
    expect(said('in 3 weeks')).toBe('Monday 21 December 2026');
    expect(said('two months from now')).toBe('Saturday 30 January 2027');
    expect(said('10 days ago')).toBe('Friday 20 November 2026');
  });
  it('leaves what it cannot read', () => {
    expect(said('my birthday')).toBeNull();
    expect(said('')).toBeNull();
    expect(readDate(undefined, now)).toBeNull();
  });
});
