import { calendarFits, CALENDAR_FIT_SYSTEM, workedLine } from '@/engine/calendar-fit';
import { CHECK_PROMPTS } from '@/engine/decide';

jest.mock('@/engine/llm', () => ({ askLlm: jest.fn() }));

const says = (letter: string) => jest.fn(async () => letter);

it('today’s date is never said as the whole answer, whatever the question, with no pass for it', async () => {
  const model = says('A');
  for (const q of ['How many hours are in a day?', 'Ile dni ma rok?', 'What is the date?'])
    expect(await calendarFits(q, 'today', 'Today is Sunday 27 December 2026.', model)).toBe(false);
  expect(model).not.toHaveBeenCalled();
});

it('a sum on a figure the question gives stands, with no pass for it', async () => {
  const model = says('B');
  for (const q of ['How many days until 3 March?', '٣ مارس كم يوم؟'])
    expect(await calendarFits(q, 'days_until', '66 days until …', model)).toBe(true);
  expect(model).not.toHaveBeenCalled();
});

it('any other sum is said only on the model’s clear yes', async () => {
  const q = 'Which month is before October?';
  const line = '278 days until Friday 1 October 2027.';
  expect(await calendarFits(q, 'days_until', line, says('A'))).toBe(true);
  for (const letter of ['B', '', 'Maybe'])
    expect(await calendarFits(q, 'days_until', line, says(letter))).toBe(false);
  expect(await calendarFits(q, 'days_until', line, () => Promise.reject(new Error('x')))).toBe(
    false,
  );
});

it('its prompt is read ahead like every check, and the line goes to the answer as one to weigh', () => {
  expect(CHECK_PROMPTS).toContain(CALENDAR_FIT_SYSTEM);
  expect(workedLine('X.')).toMatch(/only if .*asked: X\.\n$/);
});
