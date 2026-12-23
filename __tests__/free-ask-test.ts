/** Free time or what is on, read once more after the calendar's arguments (free-ask-logic.ts). */
import { fillCall } from '@/engine/fill-call';
import { FREE_SYSTEM, parseFree } from '@/engine/free-ask-logic';

jest.mock('../modules/sidekick-native', () => ({ __esModule: true, default: {} }));

const run = (filled: string, letter: string) => {
  let asked = 0;
  return fillCall('(a question)', 'calendar', {
    now: new Date(2026, 10, 28, 10, 0),
    ask: async (_p, system) => {
      if (system !== FREE_SYSTEM) return filled;
      asked += 1;
      return letter;
    },
  }).then((g) => ({ args: g?.args, asked }));
};

it('reads one letter', () => {
  expect(parseFree('A')).toEqual({ free: true });
  expect(parseFree(' C.')).toEqual({ free: true, part: 'afternoon' });
  expect(parseFree('E')).toEqual({ free: false });
  expect(parseFree('Events')).toBeNull();
  expect(parseFree('')).toBeNull();
});

it('a day filled as events becomes free time, with the hours of the part said', async () => {
  const events = '{"want": "events", "when": "tomorrow"}';
  expect(await run(events, 'A')).toEqual({ args: { when: 'tomorrow', free: true }, asked: 1 });
  expect((await run(events, 'C')).args).toMatchObject({ free: true, after: '12:00' });
  for (const letter of ['E', '', 'no'])
    expect((await run(events, letter)).args).toEqual({ when: 'tomorrow' });
});

it('free time already, or a briefing, takes no pass', async () => {
  expect((await run('{"want": "free", "when": "tomorrow"}', 'E')).asked).toBe(0);
  expect((await run('{"want": "events", "brief": true, "about": "bank"}', 'A')).asked).toBe(0);
});
