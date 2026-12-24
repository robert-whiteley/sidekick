/**
 * Repeats as said on the phone (Pixel 5, 22 Dec, build 59f74444, section "C: monthly-recurrence").
 */
import { requestFor } from '@/engine/approval-logic';
import { parseReminderKind, REMINDER_KIND_SYSTEM } from '@/engine/decide-logic';
import { fillCall } from '@/engine/fill-call';
import { parseRepeatEnd, REPEAT_END_SYSTEM, wordsLeftOut } from '@/engine/repeat-end-logic';
import { repairArgs } from '@/engine/tools-logic';
import { reminderRequest } from '@/integrations/reminders-logic';
import { parseReminderRequest, readUntil } from '@/memory/followup-logic';
import { parseRepeat } from '@/memory/repeat-logic';

const NOW = new Date(2026, 11, 22, 19, 25);

describe('the day of a monthly rule', () => {
  test.each([
    ['on the first of every month at 9am', 'monthly:1'],
    ['first of every month at 9am', 'monthly:1'],
    ['on the fifteenth of each month at noon', 'monthly:15'],
    ['every month on the twenty-third', 'monthly:23'],
    ['on the thirty-first of every month', 'monthly:31'],
    ['on the last day of every month', 'monthly:31'],
    ['on the 3rd of every month', 'monthly:3'],
    ['every month at 9', 'monthly'],
    ['every month 9:00', 'monthly'],
    ['every month', 'monthly'],
    ['the first Monday', undefined],
  ])('%s', (q, want) => expect(parseRepeat(q)?.repeat).toBe(want));

  test('the first time is that day, not tomorrow', () => {
    const r = parseReminderRequest(
      'Remind me to pay rent on the first of every month at 9am',
      NOW,
    )!;
    expect(new Date(r.dueAt!)).toEqual(new Date(2027, 0, 1, 9));
    expect(r.title).toBe('Pay rent');
  });
});

describe('the card of a repeating reminder', () => {
  const card = (q: string, args: Record<string, unknown>) =>
    requestFor('reminder', repairArgs('reminder', q, args, NOW), {}, undefined, NOW).content;

  test('keeps the clock time and the day of the month the request says', () => {
    expect(card('Remind me every day at 8am to take my pills', { what: 'take my pills', when: 'daily', repeat: 'daily' })).toMatch(/8:00/); // prettier-ignore
    const c = card('Remind me to pay rent on the first of every month at 9am', { what: 'pay rent', when: '9am', repeat: 'monthly' }); // prettier-ignore
    expect(c).toMatch(/January 1, 2027, 9:00/);
  });

  test('says the repeat once', () => {
    const q = 'Remind me to stretch every day at 3pm';
    expect(repairArgs('reminder', q, { what: 'stretch every day', when: '3pm', repeat: 'daily' }, NOW)).toMatchObject({ what: 'stretch' }); // prettier-ignore
    const r = parseReminderRequest(
      reminderRequest('take my pills every day', 'at 8am', 'daily'),
      NOW,
    )!;
    expect(r.title).toBe('Take my pills');
    expect(r.repeat).toBe('daily');
  });

  test('a routine’s rule shows its own first time', () => {
    const args = { do: 'add', when: 'on the fifteenth of each month at noon', instruction: 'x' };
    expect(requestFor('routine', args, {}, undefined, NOW).content).toMatch(
      /January 15, 2027, 12:00/,
    );
  });

  test('a month alone ends with its last day', () => {
    expect(new Date(readUntil('June', NOW)! + 1)).toEqual(new Date(2027, 6, 1));
  });
});

describe('an end the argument step left out', () => {
  const Q = 'remind me to stretch every day at 3pm until whenever';
  const reply = '{"what":"stretch every day","when":"3pm","repeat":"daily","until":""}';
  const run = async (q: string, fill: string, end = 'none', tool = 'reminder') => {
    const asked: string[] = [];
    const g = await fillCall(q, tool, {
      now: NOW,
      ask: async (_p: string, system: string) => {
        asked.push(system);
        return system === REPEAT_END_SYSTEM ? end : fill;
      },
    });
    return { args: g!.args, ends: asked.filter((s) => s === REPEAT_END_SYSTEM).length };
  };

  test('is asked for, and kept so that the tool asks when to stop', async () => {
    const r = await run(Q, reply, 'until whenever');
    expect(r.args).toMatchObject({
      what: 'stretch',
      when: 'at 3:00pm',
      until: 'until whenever',
    });
    expect(readUntil('until whenever', NOW)).toBeNull();
  });

  test('no pass when every word is in an argument, or nothing repeats', async () => {
    const pills = await run('Remind me to take my pills every day at 8am', '{"what":"take my pills","when":"8am","repeat":"daily"}'); // prettier-ignore
    expect(pills.ends).toBe(0);
    const once = await run('Remind me to call Jo at 5 when she is back home', '{"what":"call Jo","when":"at 5pm"}'); // prettier-ignore
    expect(once.ends).toBe(0);
  });

  test('none, or words that are not the request’s, change nothing', () => {
    expect(parseRepeatEnd('none', Q)).toBeNull();
    expect(parseRepeatEnd('until Friday', Q)).toBeNull();
    expect(parseRepeatEnd('until whenever.', Q)).toBe('until whenever');
    expect(wordsLeftOut(Q, { what: 'stretch', when: '3pm', repeat: 'daily' })).toBe(true);
  });
});

test('whose doing a timed request is: one letter', () => {
  expect(parseReminderKind('A')).toBe('reminder');
  expect(parseReminderKind('B')).toBe('routine');
  expect(parseReminderKind('C')).toBe('phone_setting');
  expect(parseReminderKind('D')).toBeNull();
  expect(parseReminderKind('because')).toBeNull();
  expect(REMINDER_KIND_SYSTEM).not.toMatch(/budget|rent/i);
});
