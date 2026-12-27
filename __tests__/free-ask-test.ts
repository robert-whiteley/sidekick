/** Free time or what is on, read once more after the calendar's arguments (free-ask-logic.ts). */
import { fillCall } from '@/engine/fill-call';
import { FREE_SYSTEM, parseFree, parsePart, PART_SYSTEM } from '@/engine/free-ask-logic';

jest.mock('../modules/sidekick-native', () => ({ __esModule: true, default: {} }));

const run = (filled: string, letter: string, part = 'D') => {
  const asked: string[] = [];
  return fillCall('(a question)', 'calendar', {
    now: new Date(2026, 10, 28, 10, 0),
    ask: async (_p, system) => {
      if (system === FREE_SYSTEM) return (asked.push('free'), letter);
      if (system === PART_SYSTEM) return (asked.push('part'), part);
      return filled;
    },
  }).then((g) => ({ args: g?.args, asked: asked.join(' ') }));
};

it('reads one letter', () => {
  expect(['A', ' b.', 'About', ''].map(parseFree)).toEqual([true, false, null, null]);
  expect(['A', 'B', 'C', 'D', ''].map(parsePart)).toEqual([
    'morning',
    'afternoon',
    'evening',
    undefined,
    undefined,
  ]);
});

it('a day filled as events becomes free time, with the hours of the part said', async () => {
  const events = '{"want": "events", "when": "tomorrow"}';
  expect(await run(events, 'A')).toEqual({
    args: { when: 'tomorrow', free: true },
    asked: 'free part',
  });
  expect((await run(events, 'A', 'B')).args).toMatchObject({ free: true, after: '12:00' });
  for (const letter of ['B', '', 'no'])
    expect(await run(events, letter, 'B')).toEqual({ args: { when: 'tomorrow' }, asked: 'free' });
});

it('free time already is asked its part alone; a briefing takes no pass', async () => {
  const free = await run('{"want": "free", "when": "tomorrow"}', 'B', 'A');
  expect(free).toMatchObject({ args: { free: true, before: '12:00' }, asked: 'part' });
  expect((await run('{"want": "events", "brief": true, "about": "bank"}', 'A')).asked).toBe('');
});
