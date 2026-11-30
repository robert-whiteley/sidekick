/**
 * The pure parts of the wave 2 connections: the model's pick from a real list and its answer
 * from raw data (data-answer.ts), running the user's automations by name (automations-logic.ts),
 * reminders in either list (reminders-logic.ts) and health numbers (health-logic.ts).
 */
import {
  answerFromData,
  dataPrompt,
  parsePick,
  pickFromList,
  pickPrompt,
} from '@/engine/data-answer';
import {
  exactTask,
  noTaskReply,
  shortcutReply,
  shortcutUrl,
  taskerReply,
} from '@/integrations/automations-logic';
import { pickList, toItem } from '@/integrations/apple-reminders';
import {
  asleepMinutes,
  counterDay,
  healthLines,
  healthSpan,
  hoursMinutes,
  nightsFromSegments,
  noDataText,
  readWindow,
} from '@/integrations/health-logic';
import {
  appleRecurrence,
  deleteAsk,
  deleteCard,
  deletedLine,
  dueText,
  reminderLine,
  type ReminderItem,
  usesApple,
} from '@/integrations/reminders-logic';

const at = (y: number, m: number, d: number, h = 0, min = 0) =>
  new Date(y, m - 1, d, h, min).getTime();

describe('the model picks from a real list and answers from raw data', () => {
  it('reads only numbers that are in the list', () => {
    expect(parsePick('{"items":[2, 2, "3", 9, 0, 1.5]}', 3)).toEqual([1, 2]);
    expect(parsePick('```json\n{"items": []}\n```', 3)).toEqual([]);
    expect(parsePick('the second one', 3)).toBeNull();
    expect(parsePick('{"items": 2}', 3)).toBeNull();
  });

  it('asks with the items numbered, and nothing when the list is empty', async () => {
    expect(pickPrompt('turn it off', 'Devices', ['Lamp', 'Fan'])).toContain('1. Lamp\n2. Fan');
    const ask = jest.fn(async () => '{"items":[2]}');
    expect(await pickFromList(ask, 'the fan', 'Devices', ['Lamp', 'Fan'])).toEqual([1]);
    expect(await pickFromList(ask, 'the fan', 'Devices', [])).toEqual([]);
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it('gives the model the data and the question, and null when it says nothing', async () => {
    const now = new Date(2026, 10, 29, 9, 5);
    const p = dataPrompt('How many?', 'Steps', 'Sun 2026-11-29: 4,312 steps', now);
    expect(p).toContain('09:05');
    expect(p).toContain('Sun 2026-11-29: 4,312 steps');
    expect(p).toContain('Question: "How many?"');
    expect(await answerFromData(async () => ' 4,312. ', 'q', 'w', 'd', now)).toBe('4,312.');
    expect(await answerFromData(async () => '', 'q', 'w', 'd', now)).toBeNull();
    expect(
      await answerFromData(
        async () => {
          throw new Error('stopped');
        },
        'q',
        'w',
        'd',
        now,
      ),
    ).toBeNull();
  });
});

describe('automations by name', () => {
  it("builds Apple's run-shortcut link", () => {
    expect(shortcutUrl('Bedtime')).toBe('shortcuts://run-shortcut?name=Bedtime');
    expect(shortcutUrl(' Good Morning & Coffee ', 'two cups')).toBe(
      'shortcuts://run-shortcut?name=Good%20Morning%20%26%20Coffee&input=text&text=two%20cups',
    );
  });

  it("matches the name as said to Tasker's own list by its exact words only", () => {
    const tasks = ['Bedtime', 'Leave Home', 'car mode'];
    expect(exactTask('leave  home', tasks)).toBe('Leave Home');
    expect(exactTask('Car Mode', tasks)).toBe('car mode');
    expect(exactTask('leave', tasks)).toBeNull();
  });

  it('says plainly what happened', () => {
    expect(shortcutReply('Bedtime', true)).toMatch(/Running your "Bedtime" shortcut/);
    expect(shortcutReply('Bedtime', false)).toMatch(/couldn’t open the Shortcuts app/);
    expect(taskerReply('Bedtime', 'ok')).toBe('Asked Tasker to run "Bedtime".');
    expect(taskerReply('Bedtime', 'not_installed')).toMatch(/isn’t installed/);
    expect(taskerReply('Bedtime', 'no_external')).toMatch(/Allow External Access/);
    expect(taskerReply('Bedtime', 'disabled')).toMatch(/switched off/);
    expect(taskerReply('Bedtime', 'no_permission')).toMatch(/isn’t allowed/);
    expect(noTaskReply('Sleep', ['Bedtime', 'Car'])).toBe(
      'Tasker has no task called "Sleep". It has "Bedtime", "Car".',
    );
    expect(noTaskReply('Sleep', [])).toBe('Tasker has no named tasks yet.');
  });
});

describe('reminders in either list', () => {
  const items: ReminderItem[] = [
    { id: 'a', title: 'Call the bank', dueAt: at(2026, 11, 30, 9), allDay: false, done: false },
    { id: 'b', title: 'Buy bread', dueAt: null, allDay: false, done: false },
    {
      id: 'c',
      title: 'Water plants',
      dueAt: at(2026, 12, 1),
      allDay: true,
      done: false,
      repeats: 'every day',
    },
  ];

  it('Apple Reminders is used only on an iPhone that chose it', () => {
    expect(usesApple('apple', 'ios')).toBe(true);
    expect(usesApple('apple', 'android')).toBe(false);
    expect(usesApple('sidekick', 'ios')).toBe(false);
    expect(usesApple(undefined, 'ios')).toBe(false);
  });

  it('writes the list out as raw lines', () => {
    expect(dueText(items[0].dueAt, false)).toBe('2026-11-30 09:00');
    expect(items.map(reminderLine)).toEqual([
      'Call the bank (due 2026-11-30 09:00, not done)',
      'Buy bread (no time, not done)',
      'Water plants (due 2026-12-01, every day, not done)',
    ]);
  });

  it('the delete card says exactly what, how many and from where', () => {
    expect(deleteCard(items.slice(0, 2), 'apple')).toEqual({
      card: 'Delete 2 reminders from Apple Reminders: “Call the bank”, “Buy bread”? This can’t be undone.',
      button: 'Delete 2',
    });
    expect(deleteCard(items.slice(0, 1), 'sidekick')).toEqual({
      card: 'Delete 1 reminder from your Sidekick to-dos: “Call the bank”? This can’t be undone.',
      button: 'Delete',
    });
    expect(deleteAsk(items.slice(0, 1), 'apple')).toMatch(
      /1 reminder in Apple Reminders.*remove it/,
    );
    expect(deletedLine(2, 1, 'apple')).toBe(
      'Deleted 2 reminders from Apple Reminders; 1 could not be deleted.',
    );
    expect(deletedLine(0, 2, 'apple')).toBe('Nothing was deleted from Apple Reminders.');
  });

  it('a repeat becomes an EventKit recurrence', () => {
    expect(appleRecurrence('daily')).toEqual({ frequency: 'daily', interval: 1 });
    expect(appleRecurrence('weekly:1')).toEqual({
      frequency: 'weekly',
      interval: 1,
      daysOfTheWeek: [{ dayOfTheWeek: 2 }],
    });
    expect(appleRecurrence('weekdays')?.daysOfTheWeek).toHaveLength(5);
    expect(appleRecurrence(null)).toBeNull();
  });

  it('reads EventKit rows and picks a list that can be changed', () => {
    expect(
      toItem({
        id: 'x',
        title: ' Dentist ',
        dueDate: '2026-12-01T09:00:00.000Z',
        completed: false,
      }),
    ).toMatchObject({ id: 'x', title: 'Dentist', dueAt: Date.parse('2026-12-01T09:00:00.000Z') });
    expect(toItem({ title: 'no id' })).toBeNull();
    expect(
      pickList([
        { id: '1', allowsModifications: false },
        { id: '2', allowsModifications: true },
      ])?.id,
    ).toBe('2');
    expect(pickList([])).toBeNull();
  });
});

describe('health numbers', () => {
  const now = new Date(2026, 10, 29, 14, 30); // a Sunday

  it('reads the time the words mean, never past now', () => {
    expect(healthSpan('', now)).toEqual({
      from: at(2026, 11, 29),
      to: now.getTime(),
      label: 'today',
    });
    expect(healthSpan('yesterday', now)).toMatchObject({
      from: at(2026, 11, 28),
      to: at(2026, 11, 29),
    });
    expect(healthSpan('this week', now)).toMatchObject({
      from: at(2026, 11, 23),
      to: now.getTime(),
    });
    expect(healthSpan('last night', now).label).toBe('last night');
    expect(healthSpan('tomorrow', now).label).toBe('today');
    expect(readWindow('sleep', healthSpan('', now)).from).toBe(at(2026, 11, 28, 12));
    expect(readWindow('steps', healthSpan('', now)).from).toBe(at(2026, 11, 29));
  });

  it('writes steps and distance out by day, with the total worked out', () => {
    const span = healthSpan('this week', now);
    const days = [
      { at: at(2026, 11, 27), steps: 6000, metres: 4200 },
      { at: at(2026, 11, 28), steps: 4000, metres: 2800 },
    ];
    expect(healthLines('steps', { days }, span)).toEqual([
      'Fri 2026-11-27: 6,000 steps',
      'Sat 2026-11-28: 4,000 steps',
      'Total: 10,000 steps over 2 days (average 5,000 a day)',
    ]);
    expect(healthLines('distance', { days }, span).at(-1)).toBe(
      'Total: 7.00 km over 2 days (average 3.50 km a day)',
    );
    expect(healthLines('steps', { days: [] }, span)).toEqual([]);
    expect(
      healthLines(
        'heart_rate',
        { days: [{ at: at(2026, 11, 28), avg: 62.4, min: 48, max: 131 }] },
        span,
      ),
    ).toEqual(['Sat 2026-11-28: average 62 bpm, lowest 48, highest 131']);
  });

  it('a night belongs to the day it ends on, from either store', () => {
    const span = healthSpan('', now);
    const session = {
      start: at(2026, 11, 28, 23),
      end: at(2026, 11, 29, 6, 30),
      stages: { deep: 90, light: 270, rem: 60, awake: 30 },
    };
    expect(healthLines('sleep', { sessions: [session] }, span)).toEqual([
      'Night ending Sun 2026-11-29: asleep 7 h 0 min, from 23:00 to 06:30 (deep 1 h 30 min, light 4 h 30 min, rem 1 h 0 min, awake 30 min)',
    ]);
    // HealthKit: one piece per stage; pieces close together are one night.
    const segments = [
      { start: at(2026, 11, 28, 23), end: at(2026, 11, 29, 6, 30), stage: 'in bed' },
      { start: at(2026, 11, 28, 23, 15), end: at(2026, 11, 29, 2), stage: 'light' },
      { start: at(2026, 11, 29, 2), end: at(2026, 11, 29, 3), stage: 'deep' },
      { start: at(2026, 11, 29, 3), end: at(2026, 11, 29, 6), stage: 'rem' },
    ];
    const nights = nightsFromSegments(segments);
    expect(nights).toHaveLength(1);
    expect(asleepMinutes(nights[0])).toBe(165 + 60 + 180);
    expect(healthLines('sleep', { segments }, span)[0]).toMatch(
      /^Night ending Sun 2026-11-29: asleep 6 h 45 min, from 23:00 to 06:30/,
    );
    // No stages recorded: the time in bed.
    expect(asleepMinutes({ start: 0, end: 8 * 3_600_000, stages: {} })).toBe(480);
    expect(hoursMinutes(59.6)).toBe('1 h 0 min');
  });

  it('workouts by start time', () => {
    const span = healthSpan('this week', now);
    expect(
      healthLines(
        'workouts',
        {
          sessions: [
            { start: at(2026, 11, 28, 18, 2), end: at(2026, 11, 28, 18, 36), type: 'running' },
          ],
        },
        span,
      ),
    ).toEqual(['Sat 2026-11-28 18:02: running, 34 min']);
  });

  it("the phone's own step counter covers today and yesterday only", () => {
    expect(counterDay(healthSpan('', now), now)).toBe('today');
    expect(counterDay(healthSpan('yesterday', now), now)).toBe('yesterday');
    expect(counterDay(healthSpan('this week', now), now)).toBeNull();
  });

  it('no data is said with where such data comes from', () => {
    const span = healthSpan('', now);
    expect(noDataText('sleep', span, 'Health Connect')).toBe(
      'Health Connect has no sleep data for today. Sleep is recorded by a watch, band or another app that saves to Health Connect; the phone alone does not record it.',
    );
    expect(noDataText('steps', span, 'Apple Health')).toBe(
      'Apple Health has no steps data for today.',
    );
  });
});
