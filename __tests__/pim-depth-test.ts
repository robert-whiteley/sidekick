import { daysText, parseDays } from '@/integrations/alarm-logic';
import {
  eventRemind,
  eventRepeat,
  extraLines,
  inviteText,
  pickNamed,
  remindText,
  repeatText,
  resolveInvitees,
} from '@/integrations/calendar-logic';
import {
  birthdayText,
  changeLine,
  contactChanges,
  parseBirthday,
} from '@/integrations/contact-edit-logic';
import { appleRecurrence, repeatWords } from '@/integrations/reminders-logic';
import { parseReminderRequest } from '@/memory/followup-logic';
import {
  isRepeat,
  nextOccurrence,
  parseRepeat,
  repeatLabel,
  repeatTriggers,
} from '@/memory/repeat-logic';

const at = (y: number, m: number, d: number, h = 9) => new Date(y, m, d, h, 0).getTime();

describe('monthly and yearly repeats', () => {
  test('words', () => {
    expect(parseRepeat('on the 15th of every month')?.repeat).toBe('monthly:15');
    expect(parseRepeat('every month on the 3rd')?.repeat).toBe('monthly:3');
    expect(parseRepeat('monthly')?.repeat).toBe('monthly');
    expect(parseRepeat('every year')?.repeat).toBe('yearly');
    expect(parseRepeat('annually')?.repeat).toBe('yearly');
    expect(parseRepeat('every month on the 40th')?.repeat).toBe('monthly');
    expect(isRepeat('monthly:31')).toBe(true);
    expect(isRepeat('monthly:32')).toBe(false);
    expect(isRepeat('yearly')).toBe(true);
  });
  test('next occurrence clamps short months', () => {
    expect(nextOccurrence('monthly:31', at(2026, 0, 31), at(2026, 0, 31, 10))).toBe(
      at(2026, 1, 28),
    );
    expect(nextOccurrence('monthly:15', at(2026, 0, 15), at(2026, 11, 20))).toBe(at(2027, 0, 15));
    expect(nextOccurrence('monthly', at(2026, 4, 3), at(2026, 4, 3, 12))).toBe(at(2026, 5, 3));
    expect(nextOccurrence('yearly', at(2026, 2, 4), at(2026, 11, 5))).toBe(at(2027, 2, 4));
    expect(nextOccurrence('yearly', at(2024, 1, 29), at(2026, 0, 1))).toBe(at(2026, 1, 28));
  });
  test('labels, notification triggers and Apple recurrence', () => {
    expect(repeatLabel('monthly:15')).toBe('on day 15 of every month');
    expect(repeatWords('yearly')).toBe('every year');
    expect(repeatTriggers('monthly:15', at(2026, 0, 1))).toEqual([
      { type: 'monthly', day: 15, hour: 9, minute: 0 },
    ]);
    expect(repeatTriggers('monthly:31', at(2026, 0, 31))).toEqual([
      { type: 'date', at: at(2026, 0, 31) },
    ]);
    expect(repeatTriggers('yearly', at(2026, 2, 4))).toEqual([
      { type: 'yearly', day: 4, month: 2, hour: 9, minute: 0 },
    ]);
    expect(appleRecurrence('monthly:15')).toMatchObject({
      frequency: 'monthly',
      daysOfTheMonth: [15],
    });
    expect(appleRecurrence('yearly')).toMatchObject({ frequency: 'yearly' });
  });
  test('"remind me on the 1st of every month to pay rent"', () => {
    const now = new Date(2026, 11, 5, 14, 0);
    const r = parseReminderRequest('Remind me on the 1st of every month to pay rent', now)!;
    expect(r).toMatchObject({ kind: 'reminder', title: 'Pay rent', repeat: 'monthly:1' });
    expect(r.dueAt).toBe(at(2027, 0, 1));
  });
});

describe('alarm days', () => {
  test('parse and say', () => {
    expect(parseDays('weekdays')).toEqual([1, 2, 3, 4, 5]);
    expect(parseDays('every day')).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(parseDays('Mon and Wed')).toEqual([1, 3]);
    expect(parseDays('weekends')).toEqual([0, 6]);
    expect(parseDays('Saturdays')).toEqual([6]);
    expect(parseDays('')).toEqual([]);
    expect(daysText([1, 2, 3, 4, 5])).toBe('on weekdays');
    expect(daysText([1, 3])).toBe('every Monday and Wednesday');
    expect(daysText([0, 1, 2, 3, 4, 5, 6])).toBe('every day');
  });
});

describe('event depth', () => {
  const start = new Date(2026, 11, 4, 15, 0).getTime();
  test('only known repeats and sane reminders', () => {
    expect(eventRepeat('weekly')).toBe('weekly');
    expect(eventRepeat('weekdays')).toBeNull();
    expect(eventRemind(30)).toBe(30);
    expect(eventRemind(-5)).toBeNull();
    expect(eventRemind(undefined)).toBeNull();
    expect(remindText(0)).toBe('at the start');
    expect(remindText(90)).toBe('90 minutes before');
    expect(remindText(120)).toBe('2 hours before');
    expect(repeatText('monthly', start)).toBe('every month on day 4');
  });
  test('the card says who is invited and where', () => {
    const f = {
      title: 'Dinner',
      start,
      end: start + 3_600_000,
      allDay: false,
      location: '',
      repeat: 'weekly' as const,
      remind: 30,
      calendar: 'Work',
      invite: [{ name: 'Sam Taylor', email: 'sam@x.com' }],
    };
    const android = extraLines(f, true).join('\n');
    expect(android).toContain('Repeats every week on');
    expect(android).toContain('Reminder 30 minutes before');
    expect(android).toContain('In your Work calendar');
    expect(android).toContain('Sam Taylor <sam@x.com>');
    expect(extraLines(f, false).join('\n')).toContain('iPhone doesn’t let apps invite people');
    expect(inviteText([{ name: 'a@b.co', email: 'a@b.co' }])).toBe('a@b.co');
  });
  test('calendar by name', () => {
    const cals = [{ title: 'Personal' }, { title: 'Work' }, { title: 'Work stuff' }];
    expect(pickNamed(cals, 'work')).toBe(cals[1]);
    expect(pickNamed(cals, 'stuff')).toBe(cals[2]);
    expect(pickNamed(cals, 'wor')).toBeNull();
    expect(pickNamed(cals, '')).toBeNull();
  });
  test('invitees are never guessed', async () => {
    const book: Record<string, { name: string; emails: string[] }> = {
      sam: { name: 'Sam Taylor', emails: ['sam@x.com'] },
      jo: { name: 'Jo Ng', emails: [] },
      ali: { name: 'Ali K', emails: ['a@x.com', 'b@x.com'] },
    };
    const find = async (n: string) => book[n.toLowerCase()] ?? null;
    expect(await resolveInvitees('Sam and pat@y.org', find)).toEqual({
      ok: true,
      invite: [
        { name: 'Sam Taylor', email: 'sam@x.com' },
        { name: 'pat@y.org', email: 'pat@y.org' },
      ],
    });
    expect(await resolveInvitees('Jo', find)).toMatchObject({ ok: false });
    expect(await resolveInvitees('Ali', find)).toMatchObject({ ok: false });
    const none = await resolveInvitees('Nobody', find);
    expect(none.ok).toBe(false);
  });
});

describe('contact birthday and address', () => {
  test('birthday words', () => {
    expect(parseBirthday('12 March')).toEqual({ day: 12, month: 3 });
    expect(parseBirthday('March 3rd 1990')).toEqual({ day: 3, month: 3, year: 1990 });
    expect(parseBirthday('1st of Sept')).toEqual({ day: 1, month: 9 });
    expect(parseBirthday('31 June')).toBeNull();
    expect(parseBirthday('soon')).toBeNull();
    expect(birthdayText({ day: 3, month: 5, year: 1990 })).toBe('3 May 1990');
  });
  test('the card states them', () => {
    const c = { id: '1', name: 'Sam', phones: [], emails: [], company: null };
    const ch = contactChanges(c, { address: '1 High St, Leeds', birthday: '12 March' });
    expect(ch.map((x) => changeLine(x))).toEqual([
      'Address: add 1 High St, Leeds (any address already there stays)',
      'Birthday: 12 March (replaces a birthday already there)',
    ]);
  });
});

describe('approval of an invitation', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { requestForDraft, confirmedMode } = require('@/engine/approval-logic');
  const draft = (invite: { name: string; email: string }[]) =>
    ({
      kind: 'event',
      fields: { title: 'Dinner', start: 0, end: 1, allDay: false, location: '', invite },
    }) as never;
  test('inviting people is a send naming each address, always asked', () => {
    const r = requestForDraft(draft([{ name: 'Sam', email: 'sam@x.com' }]));
    expect(r.risk).toBe('send');
    expect(r.recipients).toEqual(['Sam (sam@x.com)']);
    expect(confirmedMode('event', 'instant', false, true)).toBe('ask');
    // Never at once: a countdown at the soonest (a blind round found events added unasked).
    expect(confirmedMode('event', 'instant', false, false)).toBe('countdown');
  });
  test('an event with nobody invited stays an app action', () => {
    expect(requestForDraft(draft([])).risk).toBe('app');
  });
});
