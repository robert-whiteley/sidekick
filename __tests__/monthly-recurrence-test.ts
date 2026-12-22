/**
 * Monthly recurrence and end dates for routines and reminders (ROADMAP "Monthly recurrence and end
 * dates"; plan audit 21 Dec, rm-monthly-recurrence): a routine can run on a day of every month,
 * and a routine or a repeating reminder can stop on a day ("until June"). The end is read by the
 * same time reader as a start; its words are never taken for the start.
 */
import { requestFor } from '@/engine/approval-logic';
import { UNTIL_ERROR, untilUnread } from '@/engine/clarify-logic';
import {
  describeWhen,
  dueTime,
  ended,
  nextTime,
  type Routine,
  scheduleOf,
  triggerAllowed,
  upcoming,
} from '@/engine/routines-logic';
import { repairArgs, toolByName, unreadWhen, validateCall } from '@/engine/tools-logic';
import { appleRecurrence } from '@/integrations/reminders-logic';
import { readUntil, untilText } from '@/memory/followup-logic';
import { beforeEnd, repeatDates } from '@/memory/repeat-logic';

const NOW = new Date(2026, 11, 21, 12, 0); // Mon 21 Dec 2026
const day = (y: number, m: number, d: number, h = 0, min = 0) =>
  new Date(y, m, d, h, min).getTime();

const routine = (when: Routine['when'], extra: Partial<Routine> = {}): Routine => ({
  id: 'r1',
  said: '',
  action: 'tell me my budget',
  when,
  paused: false,
  createdAt: NOW.getTime(),
  lastRunAt: null,
  anchor: NOW.getTime(),
  ...extra,
});

describe('the end of a repeat as words', () => {
  it('a day alone ends at the end of that day; a time ends then; unread words give null', () => {
    expect(readUntil('31 March', NOW)).toBe(day(2027, 2, 31) + 86_400_000 - 1);
    expect(readUntil('next Friday', NOW)).toBe(day(2026, 11, 25) + 86_400_000 - 1);
    expect(readUntil('', NOW)).toBeNull();
    expect(readUntil('whenever', NOW)).toBeNull();
    // A month alone ends with its last day; a day of it still ends that day.
    expect(readUntil('the end of March', NOW)).toBe(day(2027, 3, 1) - 1);
    expect(readUntil('June', NOW)).toBe(day(2027, 6, 1) - 1);
    expect(readUntil('1 March', NOW)).toBe(day(2027, 2, 1) + 86_400_000 - 1);
    expect(untilUnread('whenever', NOW)).toBe(true);
    expect(untilUnread('31 March', NOW)).toBe(false);
    expect(untilUnread('', NOW)).toBe(false);
  });

  it('is shown as the day, with the year only when it is another year', () => {
    expect(untilText(day(2026, 11, 30), NOW)).toMatch(/^until \D*(30\D*Dec|Dec\D*30)/);
    expect(untilText(day(2026, 11, 30), NOW)).not.toMatch(/2026/);
    expect(untilText(day(2027, 2, 31), NOW)).toMatch(/2027/);
    expect(untilText(null, NOW)).toBe('');
  });
});

describe('reminder repeats with an end', () => {
  it('lists the times up to the end and none after it', () => {
    const first = day(2027, 0, 1, 9);
    const until = day(2027, 3, 1, 23, 59);
    const times = repeatDates('monthly:1', first, first - 1, until, 12);
    expect(times.map((t) => new Date(t).getMonth())).toEqual([0, 1, 2, 3]);
    expect(times.every((t) => new Date(t).getHours() === 9)).toBe(true);
    expect(repeatDates('daily', first, first - 1, null, 3)).toHaveLength(3);
    expect(beforeEnd(until + 1, until)).toBe(false);
    expect(beforeEnd(until, until)).toBe(true);
    expect(beforeEnd(until + 1, null)).toBe(true);
  });

  it('the 31st falls on the last day of a shorter month', () => {
    const first = day(2027, 0, 31, 8);
    const times = repeatDates('monthly:31', first, first - 1, day(2027, 3, 30, 23), 12);
    expect(times.map((t) => new Date(t).getDate())).toEqual([31, 28, 31, 30]);
  });

  it('goes to Apple Reminders as the recurrence end date', () => {
    const until = day(2027, 5, 1, 23, 59);
    expect(appleRecurrence('monthly:1', until)).toEqual({
      frequency: 'monthly',
      interval: 1,
      daysOfTheMonth: [1],
      endDate: new Date(until),
    });
    expect(appleRecurrence('weekdays', until)?.endDate).toEqual(new Date(until));
    expect(appleRecurrence('daily')).toEqual({ frequency: 'daily', interval: 1 });
  });
});

describe('monthly routines', () => {
  it('reads a monthly rule into a schedule on that day at the first time of day', () => {
    expect(scheduleOf('monthly:1', day(2027, 0, 1, 9))).toEqual({
      type: 'monthly',
      day: 1,
      hour: 9,
      minute: 0,
    });
    expect(scheduleOf('monthly', day(2027, 0, 15, 18, 30))).toEqual({
      type: 'monthly',
      day: 15,
      hour: 18,
      minute: 30,
    });
    expect(scheduleOf('weekdays', day(2027, 0, 4, 8))).toMatchObject({
      type: 'weekly',
      days: [1, 2, 3, 4, 5],
    });
    expect(scheduleOf('weekly:3', day(2027, 0, 6, 8))).toMatchObject({ type: 'weekly', days: [3] });
    expect(scheduleOf('daily', day(2027, 0, 6, 7))).toMatchObject({ type: 'daily', hour: 7 });
    expect(scheduleOf('yearly', day(2027, 0, 6, 7))).toBeNull();
  });

  it('runs on that day each month, the last day of a shorter month', () => {
    const r = routine({ type: 'monthly', day: 31, hour: 9, minute: 0 });
    const a = nextTime(r, NOW.getTime())!;
    expect(new Date(a)).toEqual(new Date(2026, 11, 31, 9, 0));
    const b = nextTime(r, a)!;
    expect(new Date(b)).toEqual(new Date(2027, 0, 31, 9, 0));
    expect(new Date(nextTime(r, b)!)).toEqual(new Date(2027, 1, 28, 9, 0));
    expect(describeWhen(r.when, NOW)).toBe('Every month on the 31st (or its last day) at 09:00');
    expect(describeWhen({ type: 'monthly', day: 2, hour: 7, minute: 5 }, NOW)).toBe(
      'Every month on the 2nd at 07:05',
    );
    expect(describeWhen({ type: 'monthly', day: 11, hour: 7, minute: 5 }, NOW)).toBe(
      'Every month on the 11th at 07:05',
    );
  });

  it('a missed monthly time is due, and the next one is planned for the scheduler', () => {
    const r = routine(
      { type: 'monthly', day: 1, hour: 9, minute: 0 },
      { createdAt: day(2026, 10, 20) },
    );
    expect(dueTime(r, day(2026, 11, 1, 9, 30))).toBe(day(2026, 11, 1, 9));
    expect(upcoming([r], day(2026, 11, 1, 9, 30))).toEqual([{ id: 'r1', at: day(2027, 0, 1, 9) }]);
  });
});

describe('routines with an end', () => {
  const until = day(2027, 1, 1) + 86_400_000 - 1; // end of 1 Feb 2027

  it('no time after the end: nothing due, nothing planned', () => {
    const r = routine({ type: 'monthly', day: 1, hour: 9, minute: 0, until });
    expect(new Date(nextTime(r, NOW.getTime())!)).toEqual(new Date(2027, 0, 1, 9));
    expect(new Date(nextTime(r, day(2027, 0, 2))!)).toEqual(new Date(2027, 1, 1, 9));
    expect(nextTime(r, day(2027, 1, 2))).toBeNull();
    expect(upcoming([r], day(2027, 1, 2))).toEqual([]);
    const daily = routine({ type: 'daily', hour: 8, minute: 0, until: day(2026, 11, 23, 23) });
    expect(dueTime(daily, day(2026, 11, 24, 9))).toBe(day(2026, 11, 23, 8));
    expect(upcoming([daily], day(2026, 11, 24, 9))).toEqual([]);
  });

  it('a trigger routine stops after its end', () => {
    const r = routine({ type: 'message', who: 'Sam', app: null, until });
    expect(triggerAllowed(r, day(2027, 0, 10))).toBe(true);
    expect(ended(r.when, day(2027, 1, 2))).toBe(true);
    expect(triggerAllowed(r, day(2027, 1, 2))).toBe(false);
  });

  it('the end is said with the schedule', () => {
    expect(describeWhen({ type: 'monthly', day: 1, hour: 9, minute: 0, until }, NOW)).toMatch(
      /^Every month on the 1st at 09:00 until .*Feb.*2027/,
    );
    expect(describeWhen({ type: 'charging', until }, NOW)).toMatch(
      /^When the phone starts charging until /,
    );
  });
});

describe('the argument step', () => {
  it('the reminder and routine tools take an end', () => {
    expect(toolByName('reminder')!.args.until).toBeDefined();
    expect(toolByName('routine')!.args.until).toBeDefined();
    expect(
      validateCall({
        tool: 'reminder',
        args: { what: 'pay rent', when: 'on the 1st at 9am', repeat: 'monthly', until: 'June' },
      }).ok,
    ).toBe(true);
  });

  it('an end the time reader cannot read is asked again, as an unread start is', () => {
    const q = 'Remind me to pay rent every month until whenever';
    expect(unreadWhen('reminder', { what: 'pay rent', until: 'whenever' }, q)).toBe(UNTIL_ERROR);
    expect(unreadWhen('routine', { do: 'add', until: 'whenever' }, q)).toBe(UNTIL_ERROR);
    expect(unreadWhen('reminder', { what: 'pay rent', until: '31 March' }, q)).toBeNull();
  });

  it("the end's words are never read as the start", () => {
    const q = 'Remind me to water the plants every week until the 31st of March';
    const out = repairArgs(
      'reminder',
      q,
      { what: 'water the plants', repeat: 'weekly', until: 'the 31st of March' },
      NOW,
    );
    // No start in the words once the end is taken out: the first time stays the rule's own.
    expect(String(out.when ?? '')).not.toMatch(/march/i);
    const q2 = 'Remind me to take my pills every day at 8am until 10 January';
    const out2 = repairArgs(
      'reminder',
      q2,
      { what: 'take my pills', when: '8am', repeat: 'daily', until: '10 January' },
      NOW,
    );
    expect(String(out2.when)).not.toMatch(/january/i);
  });

  it('the card shows the day the end reads as', () => {
    const req = requestFor(
      'reminder',
      { what: 'pay rent', when: 'on the 1st at 9am', repeat: 'monthly', until: '31 March' },
      {},
      undefined,
      NOW,
    );
    expect(req.content).toMatch(/until: 31 March \(\D*(31\D*Mar|Mar\D*31)\D*2027\)/);
  });
});
