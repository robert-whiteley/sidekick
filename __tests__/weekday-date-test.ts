/**
 * A stated calendar date wins over the weekday's name beside it ("Friday 14 May" is 14 May, not
 * the coming Friday), in any order, and in every language the platform's locale data names.
 */
import { requestFor } from '@/engine/approval-logic';
import { repairArgs } from '@/engine/tools-logic';
import { dayDisagrees, formatDue, parseReminderRequest, parseWhen, withRealDates } from '@/memory/followup-logic'; // prettier-ignore

const NOW = new Date(2026, 11, 22, 10, 0); // Tuesday 22 December 2026, 10:00
const two = (n: number) => String(n).padStart(2, '0');
const read = (phrase: string, now = NOW) => {
  const w = parseWhen(phrase, now);
  if (!w) return null;
  const d = new Date(w.at);
  const day = `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
  return w.allDay ? day : `${day} ${two(d.getHours())}:${two(d.getMinutes())}`;
};

describe('the date wins over the weekday', () => {
  test.each([
    ['Friday 14 May at 3pm', '2027-05-14 15:00'],
    ['Friday the 14th of May at 3pm', '2027-05-14 15:00'],
    ['14 May, Friday, 3pm', '2027-05-14 15:00'],
    ['at 3pm on Friday, May 14', '2027-05-14 15:00'],
    ['May 14th Friday', '2027-05-14'],
    ['Fri 14 May 2027', '2027-05-14'],
    ['Friday 2027-05-14 15:00', '2027-05-14 15:00'],
    ['Fri 14/05 at 3pm', '2027-05-14 15:00'],
    ['14/05/2027 at 3pm', '2027-05-14 15:00'],
    ['14/05 at 3pm', '2027-05-14 15:00'],
    ['Friday 14.5. at 15:00', '2027-05-14 15:00'],
    ['next week, Friday 1 January', '2027-01-01'],
  ])('%s', (phrase, day) => expect(read(phrase)).toBe(day));

  test('a year said, and the year rolling over', () => {
    expect(read('Friday 1 January at 9am')).toBe('2027-01-01 09:00');
    expect(read('Thursday 31 December')).toBe('2026-12-31');
    expect(read('Sunday 14 May 2028')).toBe('2028-05-14');
    expect(read('29 February')).toBe('2028-02-29');
  });

  test('a day of the month with no month', () => {
    expect(read('Friday the 25th at 3pm')).toBe('2026-12-25 15:00');
    expect(read('the 25th, a Friday')).toBe('2026-12-25');
    // The first 14th that is a Friday: both words said hold.
    expect(read('Friday the 14th at 3pm')).toBe('2027-05-14 15:00');
    expect(read('Thursday 14 at 3pm')).toBe('2027-01-14 15:00');
    // A month without that day is passed over, never run into the next one.
    expect(read('the 31st', new Date(2027, 1, 3, 10))).toBe('2027-03-31');
  });

  test.each([
    ['Freitag, 14. Mai um 15 Uhr', '2027-05-14 15:00'],
    ['Freitag 14. Mai 15:00', '2027-05-14 15:00'],
    ['viernes 14 de mayo a las 15:00', '2027-05-14 15:00'],
    ['vendredi 14 mai à 15h', '2027-05-14 15:00'],
    ['sexta-feira, 14 de maio, 15:00', '2027-05-14 15:00'],
    ['5月14日(金) 15時', '2027-05-14 15:00'],
  ])('%s', (phrase, day) => expect(read(phrase)).toBe(day));

  test('a date in another language whose hour cannot be read is not read by half', () => {
    expect(read('viernes 14 de mayo a las 3')).toBeNull();
  });

  test('a date that does not exist is not moved to another day', () => {
    expect(read('Friday 30 February')).toBeNull();
    expect(read('31 April at 9am')).toBeNull();
  });

  test('the number of the date is never the hour', () => {
    expect(read('by 3 May')).toBe('2027-05-03');
    expect(read('May 14 in the evening')).toBe('2027-05-14 19:00');
  });
});

describe('what is no date beside the weekday', () => {
  test.each([
    ['Friday at 3pm', '2026-12-25 15:00'],
    ['Friday at 3', '2026-12-25 15:00'],
    ['Friday 3pm', '2026-12-25 15:00'],
    ['Friday 9:30', '2026-12-25 09:30'],
    ['next Friday', '2026-12-25'],
    ['Friday 7 people at 8pm', '2026-12-25 20:00'],
    ['on Sunday 2 tickets at 5pm', '2026-12-27 17:00'],
    ['on Friday to give Mark 3 books', '2026-12-25'],
    ['on Friday to add 1/2 an onion', '2026-12-25'],
    ['on Friday to read the 3rd chapter', '2026-12-25'],
    ['to add 1/2 an onion at 5pm', '2026-12-22 17:00'],
    ['tomorrow at 9', '2026-12-23 09:00'],
  ])('%s', (phrase, day) => expect(read(phrase)).toBe(day));

  test('two days apart in a sentence are two days: the first is the one asked for', () => {
    expect(read('on Friday to buy the tickets for 14 May')).toBe('2026-12-25');
    expect(read('on 14 May to talk about the meeting we had Friday')).toBe('2027-05-14');
  });
});

describe('a reminder, an event and a move', () => {
  const said = (question: string, when: string) =>
    repairArgs('reminder', question, { what: 'Call Sam', when }, NOW).when as string;

  test("the request's words do not replace a right date with the coming Friday", () => {
    for (const q of [
      'Remind me to call Sam on Friday 14 May at 3pm',
      'Remind me on Friday 14/05 at 3pm to call Sam',
      'Remind me to call Sam on Friday the 14th of May at 3pm',
    ])
      expect(read(said(q, '2027-05-14 15:00'))).toBe('2027-05-14 15:00');
    expect(read(said('Remind me to call Sam on Friday the 14th at 3pm', 'Friday at 3pm'))).toBe(
      '2027-05-14 15:00',
    );
    expect(read(said('Remind me on the 14th at 3pm to call Sam', 'the 14th at 3pm'))).toBe(
      '2027-01-14 15:00',
    );
  });

  test('a date its time words lose leaves the model’s own', () => {
    for (const q of [
      'Remind me Friday 14 at 3pm to call Sam',
      'Remind me the 14th at 3pm to call Sam',
    ])
      expect(read(said(q, '2027-05-14 15:00'))).toBe('2027-05-14 15:00');
  });

  test('a day with its clock is the one asked for, beside another day in the sentence', () => {
    const q = 'Remind me on Friday at 3pm to buy the tickets for 14 May';
    expect(read(said(q, 'Friday at 3pm'))).toBe('2026-12-25 15:00');
  });

  test('the reminder read without the model has the date, and not in its text', () => {
    const r = parseReminderRequest('remind me to call Sam on Friday the 14th at 3pm', NOW);
    expect(r?.title).toBe('Call Sam');
    expect(new Date(r!.dueAt!).getDate()).toBe(14);
  });

  const card = (tool: string, args: Record<string, unknown>) =>
    requestFor(tool, args, {}, undefined, NOW).content;

  test('a weekday that is not the date’s: the date is kept and the card says it in full', () => {
    expect(dayDisagrees('Thursday 14 May at 3pm', NOW)).toBe(true);
    expect(dayDisagrees('Friday 14 May at 3pm', NOW)).toBe(false);
    expect(dayDisagrees('Friday at 3pm', NOW)).toBe(false);
    expect(read('Thursday 14 May at 3pm')).toBe('2027-05-14 15:00');
    expect(card('reminder', { what: 'Call Sam', when: 'Thursday 14 May at 3pm' })).toContain(
      'Friday 14 May 2027 at 15:00',
    );
    expect(card('event', { title: 'Lunch', when: 'Friday 23 December at 1pm' })).toContain(
      'Wednesday 23 December 2026 at 13:00',
    );
    expect(card('move_event', { event: 'Lunch', to: 'Thursday 14 May at 3pm' })).toContain(
      'Friday 14 May 2027 at 15:00',
    );
  });

  test('a date in another year is shown with its year', () => {
    const due = (y: number, m: number, d: number) =>
      formatDue({ dueAt: new Date(y, m, d, 9).getTime(), allDay: true }, NOW);
    expect(due(2027, 4, 14)).toContain('2027');
    expect(due(2026, 11, 30)).not.toContain('2026');
  });
});

test('a kept fact with "Friday the 14th" is not given the coming Friday’s date', () => {
  const s = 'The party is on Friday the 14th.';
  expect(withRealDates(s, NOW)).toBe(s);
});
