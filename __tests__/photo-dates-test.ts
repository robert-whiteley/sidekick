import { daysFromToday, withDistances } from '@/memory/photo-dates';

const now = new Date(2026, 11, 8, 14, 0);

test('a date read from a picture says how far it is from today', () => {
  expect(withDistances('Warranty valid until 30 November 2026', now)).toBe(
    'Warranty valid until 30 November 2026 (already passed: 8 days ago)',
  );
  expect(withDistances('Expires November 30, 2026 · Total 6.20', now)).toBe(
    'Expires November 30, 2026 (already passed: 8 days ago) · Total 6.20',
  );
  expect(withDistances('Valid until 2027-02-26', now)).toBe(
    'Valid until 2027-02-26 (still to come: in 3 months)',
  );
  expect(withDistances('Sale ends 8 Dec 2026', now)).toBe('Sale ends 8 Dec 2026 (today)');
});

test('what is not a whole date, or not a date, is left alone', () => {
  expect(withDistances('Platform 7 · 15:05 · 30 November', now)).toBe(
    'Platform 7 · 15:05 · 30 November',
  );
  expect(withDistances('Flat 31 February 2026', now)).toBe('Flat 31 February 2026');
  expect(withDistances(null, now)).toBeNull();
});

test('distances in days, weeks and months', () => {
  expect(daysFromToday(1)).toBe('in 1 day');
  expect(daysFromToday(-1)).toBe('1 day ago');
  expect(daysFromToday(-20)).toBe('3 weeks ago');
  expect(daysFromToday(120)).toBe('in 4 months');
});
