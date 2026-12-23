/** The new time of an event's move, as it is written (src/engine/move-time-logic.ts). */
import { askedField } from '@/engine/asked-back';
import { ASK_WHICH, noSuchEvent } from '@/engine/clarify-logic';
import { moveTime, onlyTimeOfDay } from '@/engine/move-time-logic';
import { parseWhen } from '@/memory/followup-logic';

jest.mock('../modules/sidekick-native', () => ({ __esModule: true, default: {} }));

const NOW = new Date(2026, 10, 28, 10, 0);
const clock = (s: string | null) => {
  const w = s ? parseWhen(s, NOW) : null;
  return w && !w.allDay ? new Date(w.at).toTimeString().slice(0, 5) : null;
};
const read = (to: string, letter = 'A') => moveTime(to, `x ${to}`, NOW, async () => letter);

it.each([
  ['4', '16:00'],
  ['to 3', '15:00'],
  ['9', '09:00'],
  ['14', '14:00'],
  ['12', '12:00'],
  ['um 17 Uhr', '17:00'],
  ['a las 5', '17:00'],
  ['alle 11', '11:00'],
  ['à 14h30', '14:30'],
  ['11時', '11:00'],
  ['at 2pm', '14:00'],
])('%s is %s', async (to, at) => {
  expect(clock(await read(to))).toBe(at);
});

it('keeps words the time reader reads, and gives nothing for what is no time', async () => {
  expect(await read('Friday at 3pm')).toBe('Friday at 3pm');
  for (const to of ['', 'later', 'a bit', '40']) expect(await read(to)).toBeNull();
});

it('an hour the request never says is not taken', async () => {
  expect(await moveTime('10', 'move it to 4', NOW, async () => 'A')).toBeNull();
});

it('knows a time of day from a day', () => {
  for (const to of ['at 4', 'at 4:00pm', '16:00']) expect(onlyTimeOfDay(to, NOW)).toBe(true);
  for (const to of ['Friday', 'Friday at 4', 'tomorrow at 4pm', 'tonight at 8', 'in 2 hours'])
    expect(onlyTimeOfDay(to, NOW)).toBe(false);
});

it('an event that is not there asks which, and the answer is that event', () => {
  expect(noSuchEvent('lunch')).toMatch(/no event called “lunch”/);
  for (const ask of [noSuchEvent('lunch'), ASK_WHICH])
    expect(askedField('move_event', ask)).toBe('event');
});
