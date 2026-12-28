/** The new day of a move or a change to a draft, held against the request (src/engine/move-day.ts). */
import { askBeforeCall } from '@/engine/clarify-logic';
import { MOVE_DAY_SYSTEM, movedCard, needsMove, onlySaid, settledMoveDay } from '@/engine/move-day';
import { draftDay } from '@/engine/readback-logic';
import { WHICH_DAY } from '@/engine/said-day';

// Monday 28 December 2026, 10:00.
const NOW = new Date(2026, 11, 28, 10, 0);
let passes = 0;
const settle = (tool: string, q: string, args: Record<string, unknown>, says = '') => {
  passes = 0;
  return settledMoveDay(tool, q, args, NOW, async (_p, system) => {
    expect(system).toBe(MOVE_DAY_SYSTEM);
    passes += 1;
    return says;
  });
};
const change = (day: string, more = {}) => ({ do: 'change', day, ...more });

it.each([
  ['Shift the picnic to Saturday 20 February', 'saturday'],
  ['Schieb das Picknick auf Samstag, den 20. Februar', 'saturday'],
  ['Pasa el picnic al sábado 20 de febrero', 'saturday'],
  ['ピクニックを2月20日土曜日にして', 'saturday'],
  ['Shift the picnic to Saturday 20 February', 'Saturday 20 February'],
])('a weekday with its date is the date, with no pass: %s', async (q, day) => {
  const args = await settle('draft', q, change(day));
  expect(draftDay(String(args.day), NOW)).toBe(new Date(2027, 1, 20).getTime());
  expect(passes).toBe(0);
});

it('the move tool keeps the date and the new time', async () => {
  const q = 'Shift the picnic to Saturday 20 February at 4pm';
  const args = await settle('move_event', q, { event: 'picnic', to: 'Saturday at 4pm' });
  expect(args.to).toBe('Saturday 20 February 2027 at 4:00pm');
});

it('what both read is left as it is, with no pass', async () => {
  const args = { event: 'picnic', to: 'Saturday' };
  expect(await settle('move_event', 'Shift the picnic to Saturday', args)).toBe(args);
  const time = { event: 'picnic', to: '4pm' };
  expect(await settle('move_event', 'Shift the picnic to 4pm', time)).toBe(time);
  const draft = { do: 'change', time: '4:00' };
  expect(await settle('draft', 'make it four', draft)).toBe(draft);
  expect(passes).toBe(0);
});

it('the day it is on now is not the new one', async () => {
  const q = 'Shift the picnic from Friday to Saturday 20 February';
  expect(await settle('draft', q, change('friday'), '20 February')).toMatchObject({ day: '2027-02-20' }); // prettier-ignore
  const time = { do: 'change', time: '16:00' };
  expect(await settle('draft', 'Shift Friday’s picnic to 16:00', time, 'none')).toBe(time);
});

it('the date it is on now, and a weekday it moves to that the date falls on', async () => {
  const q = 'Shift the picnic on 20 February to Saturday';
  expect(await settle('draft', q, change('saturday'), 'Saturday')).toMatchObject({ day: 'saturday' }); // prettier-ignore
  const to = 'Shift the picnic from Friday to 20 February';
  expect(await settle('draft', to, change('2027-02-20'), '20 February')).toMatchObject({ day: '2027-02-20' }); // prettier-ignore
  expect((await settle('draft', 'Shift it to Monday 20 February', change('monday'))).unsure).toMatch(/is a Saturday/); // prettier-ignore
});

it('a day lost beside a new time is put back', async () => {
  const args = { do: 'change', time: '16:00' };
  expect(await settle('draft', 'Shift the picnic to Saturday at 16:00', args, 'Saturday')).toMatchObject({ day: '2027-01-02', time: '16:00' }); // prettier-ignore
});

it('two readings that do not agree, an unclear one and a date that cannot be are asked about', async () => {
  for (const [q, day, says] of [
    ['Shift the picnic to Saturday', 'friday', 'Monday'],
    ['Shift the picnic a little', 'friday', 'unclear'],
    ['Shift the picnic a little', 'friday', 'none'],
  ]) {
    const args = await settle('draft', q, change(day), says);
    expect(args).toMatchObject({ day: '', unsure: WHICH_DAY });
    expect(askBeforeCall('draft', args, q, { chatEmpty: false, now: NOW })).toEqual({ ask: WHICH_DAY }); // prettier-ignore
  }
  const q = 'Shift the picnic to 30 February';
  expect((await settle('draft', q, change('2027-03-02'))).unsure).toMatch(/30 February/);
});

it('leaves other tools, a cancel and a new name alone', async () => {
  for (const [tool, args] of [
    ['event', { when: 'Friday' }],
    ['draft', { do: 'cancel' }],
    ['draft', { do: 'change', title: 'Fair on 20 February' }],
  ] as const)
    expect(await settle(tool, 'Call it Fair on 20 February', args)).toBe(args);
});

it('a day written with its date is read as a draft’s day', () => {
  expect(draftDay('Saturday 20 February', NOW)).toBe(new Date(2027, 1, 20).getTime());
  expect(draftDay('30 February', NOW)).toBeNull();
});

it('an event card’s change is the move step’s day and time; a time nobody said is dropped', async () => {
  const q = 'Shift the picnic to Saturday 20 February';
  const to = 'Saturday 20 February 2027';
  const got = (args: object, moved: object, says = 'none') =>
    movedCard(q, { do: 'change', ...args }, { event: 'picnic', ...moved }, NOW, async () => says);
  expect(await got({ day: '2026-02-20', time: '19:00', title: 'Picknick' }, { to })).toEqual({ do: 'change', day: '2027-02-20' }); // prettier-ignore
  expect(await got({ time: '4:30' }, { to }, 'half past four')).toEqual({ do: 'change', day: '2027-02-20', time: '4:30' }); // prettier-ignore
  expect(await got({ time: '4:30' }, { to: 'at 4:30pm' })).toEqual({ do: 'change', time: '4:30' });
  expect(await got({}, { to: `${to} at 9am` })).toEqual({ do: 'change', day: '2027-02-20', time: '9:00', ampm: 'am' }); // prettier-ignore
  expect(await got({ day: 'friday' }, { to: '', unsure: WHICH_DAY })).toEqual({ do: 'change', unsure: WHICH_DAY }); // prettier-ignore
  expect(await got({}, { title: 'Fair' })).toEqual({ do: 'change', title: 'Fair' });
  expect(await got({ day: 'friday' }, {})).toBeNull();
});

it('a new time alone, a send and a cancel are not read again', () => {
  expect(needsMove('make it four', { do: 'change', time: '4:00' }, false)).toBe(false);
  expect(needsMove('Friday at four', { do: 'change', time: '4:00' }, false)).toBe(true);
  expect(needsMove('add it', { do: 'send' }, false)).toBe(false);
  expect(needsMove('drop it', { do: 'cancel' }, false)).toBe(false);
});

it('a day written in words nothing reads is the one the pass and the locale data say', async () => {
  const args = { event: 'Picknick', to: 'overmorrow' };
  const q = 'Schieb das Picknick auf übermorgen';
  expect(await settle('move_event', q, args, 'the day after tomorrow')).toMatchObject({ to: 'Wednesday 30 December 2026' }); // prettier-ignore
  expect(await settle('move_event', q, args, 'Friday')).toBe(args);
  // Written nowhere: read from the request, but never with a time that would be lost.
  const none = { event: 'Picknick' };
  const to = 'Leg das Picknick auf Samstag, den 20. Februar';
  expect(await settle('move_event', to, none, '20 February')).toMatchObject({ to: 'Saturday 20 February 2027' }); // prettier-ignore
  expect(await settle('move_event', `${to}, 16 Uhr`, none, '20 February')).toBe(none);
});

it('beside a new day only a time the request says is kept', async () => {
  const wrote = { do: 'change', day: '2027-02-20', title: 'Leg das Picknick', time: '12:00' };
  expect(await onlySaid('Leg das Picknick auf den 20. Februar', wrote, async () => 'none')).toEqual({ do: 'change', day: '2027-02-20' }); // prettier-ignore
  expect(await onlySaid('Am 20. Februar um 12 Uhr', wrote, async () => 'none')).toEqual({ do: 'change', day: '2027-02-20', time: '12:00' }); // prettier-ignore
  const name = { do: 'change', title: 'Fair' };
  expect(await onlySaid('call it Fair', name, async () => '')).toBe(name);
});
