/** A repeat taken apart by the model and put together by code: right, or asked, never guessed. */
import {
  endWords,
  HABIT_SYSTEM,
  hoursInDigits,
  hourInPart,
  parseRepeatParts,
  parseSpacing,
  REPEAT_PARTS_SYSTEM,
  settledRepeat,
  SPACING_SYSTEM,
} from '@/engine/repeat-parts-logic';
import { askedField } from '@/engine/asked-back';
import { ALARM_CANT_REPEAT_SO, askBeforeCall, CANT_REPEAT_SO } from '@/engine/clarify-logic';
import { isThing, parseRepeatEnd, REPEAT_END_SYSTEM } from '@/engine/repeat-end-logic';
import { namesWeeks } from '@/memory/moment-words';

// Tuesday 22 December 2026, 19:25.
const NOW = new Date(2026, 11, 22, 19, 25);
const model = (parts: string, spacing = 'every day') =>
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
    // The line's own 0 for a rhythm nobody said.
    expect(parseRepeatParts('0; 0; clock')).toMatchObject({ often: 'once', none: true, clock: true }); // prettier-ignore
  });
  test('anything else is no reading', () => {
    expect(parseRepeatParts('fortnightly; 0; 0')).toBeNull();
    expect(parseRepeatParts('month 45; 0; 0')).toBeNull();
    expect(parseRepeatParts('every day')).toBeNull();
  });
});

test('the rhythm said in English: each one, some left out, or once', () => {
  const every = 'every day|every Thursday night|daily|on the 12th of every month|every month on the 5th|on the last day of every month|Monday to Friday|every week on Monday|every Tuesday and Friday|every year on 4 May'; // prettier-ignore
  for (const x of every.split('|')) expect([x, parseSpacing(x)]).toEqual([x, 'every']);
  const skips = 'every other Tuesday|every 2nd day|every 3 weeks|every two weeks on Fridays|every fifteen days|twice a month on Tuesdays|every first Saturday of the month|one week in three|every day except Sunday|every second week on Mondays|once a week'; // prettier-ignore
  for (const x of skips.split('|')) expect([x, parseSpacing(x)]).toEqual([x, 'skips']);
  // A plural day alone may be a habit or a slip: looked at once more.
  expect(parseSpacing('on Fridays')).toBe('habit');
  for (const x of ['tomorrow morning', 'on Friday', 'tonight'])
    expect([x, parseSpacing(x)]).toEqual([x, 'once']);
  expect(parseSpacing('')).toBeNull();
});

test('an hour in a part of the day: its half, or none', () => {
  expect(hourInPart(8, 'night')).toBe(20);
  expect(hourInPart(8, 'evening')).toBe(20);
  expect(hourInPart(8, 'morning')).toBe(8);
  expect(hourInPart(8, 'afternoon')).toBeNull();
});

describe('an alarm with no repeat said', () => {
  const looks = (parts: string, habit: string, spacing: string) => async (_p: string, s: string) =>
    s === REPEAT_PARTS_SYSTEM ? parts : s === HABIT_SYSTEM ? habit : spacing;
  const asked = [
    ['Der Wecker soll um halb drei klingeln', '02:30'],
    ['Budzik proszę na wpół do trzeciej', '02:30'],
    ['Sveglia, due e mezza', '02:30'],
    ['Put the alarm to 2:30', '02:30'],
  ];
  test('is set once when no rhythm is found, not asked for its days', async () => {
    for (const [q, time] of asked) {
      const r = await settledRepeat('alarm', q, { time }, NOW, looks('0; 0; clock', 'once', ''));
      expect([q, r]).toEqual([q, { time }]);
      expect(askBeforeCall('alarm', r, q, { chatEmpty: true, now: NOW })).toBeNull();
    }
  });
  test('is set once when the line is none of the forms and two looks read no repeat', async () => {
    for (const line of ['daily; morning; clock', 'every two weeks; 0; 0', 'clock; noon; 0'])
      for (const [q, time] of asked) {
        const r = await settledRepeat('alarm', q, { time }, NOW, looks(line, 'once', 'half an hour')); // prettier-ignore
        expect([line, q, r]).toEqual([line, q, { time }]);
        const daily = await settledRepeat('alarm', q, { time }, NOW, looks(line, 'every', 'every day')); // prettier-ignore
        expect(daily.unsure).toBe('repeat');
      }
  });
  test('is still asked about when both second looks read a repeat', async () => {
    const all = looks('0; 0; clock', 'every', 'every day');
    for (const [q, time] of asked)
      expect((await settledRepeat('alarm', q, { time }, NOW, all)).unsure).toBe('repeat');
  });
  test('keeps the days the argument step wrote from being dropped', async () => {
    const q = 'Der Wecker soll montags um halb drei klingeln';
    const args = { time: '02:30', days: 'Monday' };
    const r = await settledRepeat('alarm', q, args, NOW, looks('0; 0; clock', 'once', 'once'));
    expect(r.unsure).toBeTruthy();
  });
});

test('a reminder with no start that can be read is asked when, not kept with none', async () => {
  const q = 'Herinner me over 3 uur aan de was';
  for (const line of ['0; 0; 0', 'hourly; 0; 0'])
    for (const when of [undefined, 'over 3 uur'])
      for (const o of [{}, { reply: true }]) {
        const ask = async (_p: string, s: string) => (s === REPEAT_PARTS_SYSTEM ? line : s === HABIT_SYSTEM ? 'once' : 'none'); // prettier-ignore
        const args = { what: 'de was', ...(when ? { when } : {}) };
        expect((await settledRepeat('reminder', q, args, NOW, ask, o)).unsure).toBe('when');
      }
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
    expect(
      (await settle('reminder', q, args, 'Friday; 0; clock', 'every other Friday')).unsure,
    ).toBe('repeat');
    expect((await settle('reminder', q, args, 'no idea')).unsure).toBe('repeat');
  });

  test('a rhythm both readings say the app cannot keep is told, and what it can do', async () => {
    const q = 'Erinnere mich alle drei Wochen am Montag um 9 Uhr an den Filter';
    const args = { what: 'Filter', when: 'Monday at 09:00', repeat: 'weekly' };
    const r = await settle('reminder', q, args, 'other; 0; clock', 'every three weeks on Monday');
    expect(r.unsure).toBe('rhythm');
    expect(askBeforeCall('reminder', r, q, { chatEmpty: true, now: NOW })).toEqual({ ask: CANT_REPEAT_SO }); // prettier-ignore
    const alarm = { ...r, time: '09:00' };
    expect(askBeforeCall('alarm', alarm, q, { chatEmpty: true, now: NOW })).toEqual({ ask: ALARM_CANT_REPEAT_SO }); // prettier-ignore
    // The reply is put with what was said before, as for any question about the repeat.
    expect(askedField('reminder', CANT_REPEAT_SO)).toBe('repeat');
    expect(askedField('alarm', ALARM_CANT_REPEAT_SO)).toBe('days');
  });

  test('a plural day alone in the English is looked at once more', async () => {
    const q = 'Przypomnij mi w piątek o 15:00 o prezencie';
    const args = { what: 'prezent', when: 'Friday at 15:00', repeat: 'weekly' };
    const look = (habit: string) =>
      settledRepeat('reminder', q, args, NOW, async (_p, system) =>
        system === REPEAT_PARTS_SYSTEM ? 'Friday; 0; clock' : system === SPACING_SYSTEM ? 'on Fridays' : system === HABIT_SYSTEM ? habit : 'none'); // prettier-ignore
    expect((await look('once')).unsure).toBe('repeat');
    expect((await look('every')).unsure).toBeUndefined();
  });

  test('a week named beside the day and in no reading is asked about', async () => {
    // Dutch "om de week" is every other week; both passes read it as every Monday.
    const q = 'Zet elke maandag om de week om 9:00 het glas klaar';
    const args = { what: 'glas', when: 'Monday at 09:00', repeat: 'weekly' };
    const r = await settle('reminder', q, args, 'Monday; 0; clock', 'every Monday');
    expect(r.unsure).toBe('repeat');
    expect(namesWeeks('毎週月曜の9時')).toBe(false);
  });

  test('a repeat only the passes see is never set', async () => {
    const q = 'Tenho de estar de pé às cinco e meia';
    const looks = (spacing: string, habit: string) =>
      settledRepeat('alarm', q, { time: '05:30' }, NOW, async (_p, system) =>
        system === REPEAT_PARTS_SYSTEM ? 'every day; morning; 0' : system === SPACING_SYSTEM ? spacing : system === HABIT_SYSTEM ? habit : 'none'); // prettier-ignore
    expect((await looks('every day', 'every')).unsure).toBe('repeat');
    expect((await looks('every day', 'once')).unsure).toBe('repeat');
    expect(await looks('this morning', 'once')).toEqual({ time: '05:30' });
  });

  test('English hours in words', async () => {
    expect(hoursInDigits('daily at nine in the evening')).toBe('daily at 9 in the evening');
    expect(hoursInDigits('at quarter to nine in the evening')).toBe('at quarter to nine in the evening'); // prettier-ignore
    expect(hoursInDigits('at five past ten')).toBe('at five past ten');
    const r = await settle('reminder', 'Every day at nine in the evening remind me to read', { what: 'read', when: 'every day at nine in the evening', repeat: 'daily' }, '', ''); // prettier-ignore
    expect(r.when).toBe('at 9:00pm');
    const a = await settle('alarm', 'Get me up at quarter past five on weekdays', { time: '05:15', days: 'weekdays' }, '', ''); // prettier-ignore
    expect(a.time).toBe('05:15');
    expect(parseRepeatEnd('nine in the evening', 'Every day at nine in the evening remind me to read')).toBeNull(); // prettier-ignore
    expect(endWords('in the evening', +NOW, NOW)).toBeNull();
  });

  test('an alarm has no end: it is said, not dropped', async () => {
    const q = 'Wake me at 6am every day for 3 days';
    const ask = jest.fn(async () => 'for 3 days');
    const r = await settledRepeat('alarm', q, { do: 'set', time: '06:00', days: 'every day' }, NOW, ask); // prettier-ignore
    expect(r.unsure).toBe('alarm_end');
  });
});

describe('a plain repeat is not asked about', () => {
  // Each look answers by its system prompt; anything else gets "none".
  const looks = (o: { parts: string; spacing: string; habit?: string; end?: string }) => {
    const asked: string[] = [];
    const ask = async (p: string, system: string) => {
      asked.push(p);
      return system === REPEAT_PARTS_SYSTEM ? o.parts : system === SPACING_SYSTEM ? o.spacing : system === HABIT_SYSTEM ? (o.habit ?? 'once') : system === REPEAT_END_SYSTEM ? (o.end ?? 'none') : 'none'; // prettier-ignore
    };
    return { ask, asked };
  };

  test('a rule written in the start alone, with every look agreeing', async () => {
    const q = 'Ricordami ogni mattina alle 7:00 di annaffiare';
    const args = { what: 'annaffiare', when: 'every morning at 7' };
    const l = { parts: 'day; morning; clock', spacing: 'every morning' };
    const ok = await settledRepeat('reminder', q, args, NOW, looks({ ...l, habit: 'every' }).ask);
    expect(ok).toMatchObject({ repeat: 'daily', when: 'at 7:00am' });
    expect(ok.unsure).toBeUndefined();
    expect((await settledRepeat('reminder', q, args, NOW, looks(l).ask)).unsure).toBe('repeat');
  });

  test('a day of the month in digits, and one said in words, leave none out', async () => {
    const q = 'El 14 de cada mes a las 10:00 avísame de revisar la caldera';
    const args = { what: 'revisar la caldera', when: 'El 14 de cada mes a las 10:00' };
    const l = looks({ parts: 'month 14; 0; clock', spacing: 'on the 14th of every month', habit: 'every' }); // prettier-ignore
    const r = await settledRepeat('reminder', q, args, NOW, l.ask);
    expect(r).toMatchObject({ repeat: 'monthly', when: 'on the 14th of every month at 10:00am' });
    for (const x of ['on the first of every month', 'the twenty-second day of each month'])
      expect([x, parseSpacing(x)]).toEqual([x, 'every']);
    expect(parseSpacing('every first Saturday of the month')).toBe('skips');
  });

  test('one day named, with no repeat written, is that day alone when the look at habits says so', async () => {
    const q = 'Rappelle-moi jeudi de vider le lave-linge';
    const args = { what: 'vider le lave-linge', when: '24 December 2026' };
    const l = { parts: 'Thursday; 0; 0', spacing: 'every Thursday', habit: 'once' };
    const settled = (a: Record<string, unknown>, o: Partial<typeof l>) =>
      settledRepeat('reminder', q, a, NOW, looks({ ...l, ...o }).ask);
    expect(await settled(args, {})).toEqual(args);
    // A habit read, a rhythm with some left out, or a repeat written, is not set once.
    expect((await settled(args, { habit: 'every' })).repeat).toBe('weekly');
    const skips = { parts: 'other; 0; 0', spacing: 'every other Thursday' };
    expect((await settled(args, skips)).unsure).toBe('rhythm');
    const weeks = 'Herinner me om de week op donderdag aan het glas';
    const l2 = looks({ ...l, spacing: 'every other Thursday' });
    expect((await settledRepeat('reminder', weeks, { what: 'glas', when: '24 December 2026' }, NOW, l2.ask)).unsure).toBe('repeat'); // prettier-ignore
    expect((await settled({ ...args, repeat: 'weekly' }, { spacing: 'on Thursday' })).unsure).toBe('repeat'); // prettier-ignore
  });

  test('neither the thing nor the day it repeats on is its end', async () => {
    const q = 'Ricordami ogni giovedì alle 10:00 di spolverare';
    const args = { what: 'spolverare', when: 'giovedì alle 10', repeat: 'weekly' };
    const l = { parts: 'Thursday; 0; clock', spacing: 'every Thursday' };
    for (const end of ['giovedì', 'spolverare']) {
      const r = await settledRepeat('reminder', q, args, NOW, looks({ ...l, end }).ask);
      expect([end, r.until, r.unsure]).toEqual([end, undefined, undefined]);
    }
    expect(isThing({ what: 'read until whenever' }, 'until whenever')).toBe(false);
  });

  test('how often is read without the end', async () => {
    const q = 'Przypominaj mi codziennie o 9:00 przez 4 dni o syropie';
    const args = { what: 'syrop', when: '9:00', repeat: 'daily', until: 'przez 4 dni' };
    const l = looks({ parts: 'day; 0; clock', spacing: 'every day' });
    const r = await settledRepeat('reminder', q, args, NOW, l.ask);
    expect(r.until).toBe('26 December 2026');
    expect(l.asked.some((p) => p.includes('przez'))).toBe(false);
  });
});

test('an end counted from the first time: that day and the ones after it', () => {
  const first = new Date(2026, 11, 23, 8).getTime();
  expect(endWords('for 3 days', first, NOW)).toBe('25 December 2026');
  expect(endWords('for two weeks', first, NOW)).toBe('5 January 2027');
  expect(endWords('for 3 times', first, NOW)).toBeNull();
  expect(endWords('until whenever', first, NOW)).toBeNull();
});
