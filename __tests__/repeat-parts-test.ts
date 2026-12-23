/** A repeat taken apart by the model and put together by code: right, or asked, never guessed. */
import {
  endWords,
  hourInPart,
  parseRepeatParts,
  parseSpacing,
  REPEAT_PARTS_SYSTEM,
  settledRepeat,
  SPACING_SYSTEM,
} from '@/engine/repeat-parts-logic';

// Tuesday 22 December 2026, 19:25.
const NOW = new Date(2026, 11, 22, 19, 25);
const model = (parts: string, spacing = 'every') =>
  jest.fn(async (_p: string, system: string, _n: number) =>
    system === REPEAT_PARTS_SYSTEM ? parts : system === SPACING_SYSTEM ? spacing : 'none',
  );
const settle = (
  tool: string,
  q: string,
  args: Record<string, unknown>,
  parts = '',
  spacing?: string,
) => settledRepeat(tool, q, args, NOW, model(parts, spacing));

describe('the line of the parts pass', () => {
  test('days, a day of the month, a part of the day', () => {
    expect(parseRepeatParts('Tuesday, Friday; 0; clock')).toMatchObject({ often: 'week', days: [2, 5], clock: true }); // prettier-ignore
    expect(parseRepeatParts('month 5; 0; 0')).toMatchObject({ often: 'month', date: 5 });
    expect(parseRepeatParts('Saturday, Sunday; morning; 0')).toMatchObject({ often: 'weekend', part: 'morning' }); // prettier-ignore
    expect(parseRepeatParts('night; 0; clock')).toMatchObject({ often: 'day', part: 'night' });
    expect(parseRepeatParts('tomorrow; morning; 0')).toMatchObject({ often: 'once' });
  });
  test('anything else is no reading', () => {
    expect(parseRepeatParts('fortnightly; 0; 0')).toBeNull();
    expect(parseRepeatParts('month 45; 0; 0')).toBeNull();
    expect(parseRepeatParts('every day')).toBeNull();
    expect(parseSpacing('skips')).toBe('skips');
    expect(parseSpacing('maybe')).toBeNull();
  });
});

test('an hour in a part of the day: its half, or none', () => {
  expect(hourInPart(8, 'night')).toBe(20);
  expect(hourInPart(8, 'evening')).toBe(20);
  expect(hourInPart(8, 'morning')).toBe(8);
  expect(hourInPart(8, 'afternoon')).toBeNull();
});

describe('a wrong day or time is never set', () => {
  test('the day the request names stands against the one the argument step wrote', async () => {
    // French "chaque dimanche" came as Tuesday (local model, 22 Dec).
    const q = 'Rappelle-moi chaque dimanche à 9:00 de payer';
    const wrong = { what: 'payer', when: 'Tuesday at 09:00', repeat: 'weekly' };
    const r = await settle('reminder', q, wrong, 'Sunday; 0; clock');
    expect(r).toMatchObject({ when: 'Sunday at 9:00am', repeat: 'weekly' });
    // The pass agrees with the wrong day and not with the request: asked.
    const bad = await settle('reminder', q, wrong, 'Tuesday; 0; clock');
    expect(bad.unsure).toBeTruthy();
  });

  test('"every night at 8" is the evening', async () => {
    const q = 'Every night at 8 remind me to lock up';
    const r = await settle('reminder', q, { what: 'lock up', when: '08:00', repeat: 'daily' });
    expect(r).toMatchObject({ when: 'at 8:00pm', repeat: 'daily' });
  });

  test('a rhythm that leaves some out is asked about, whatever the argument step wrote', async () => {
    const q = 'Erinnere mich jeden zweiten Freitag um 9 Uhr an die Tonne';
    const args = { what: 'Tonne', when: 'Friday at 09:00', repeat: 'weekly' };
    expect((await settle('reminder', q, args, 'other; 0; clock')).unsure).toBe('repeat');
    expect((await settle('reminder', q, args, 'Friday; 0; clock', 'skips')).unsure).toBe('repeat');
    expect((await settle('reminder', q, args, 'no idea')).unsure).toBe('repeat');
  });

  test('an alarm has no end: it is said, not dropped', async () => {
    const q = 'Wake me at 6am every day for 3 days';
    const ask = jest.fn(async () => 'for 3 days');
    const r = await settledRepeat('alarm', q, { do: 'set', time: '06:00', days: 'every day' }, NOW, ask); // prettier-ignore
    expect(r.unsure).toBe('alarm_end');
  });
});

test('an end counted from the first time: that day and the ones after it', () => {
  const first = new Date(2026, 11, 23, 8).getTime();
  expect(endWords('for 3 days', first, NOW)).toBe('25 December 2026');
  expect(endWords('for two weeks', first, NOW)).toBe('5 January 2027');
  expect(endWords('for 3 times', first, NOW)).toBeNull();
  expect(endWords('until whenever', first, NOW)).toBeNull();
});
