/** A minute the person says is never rounded or lost, however the clock is written. */
import { remindersToSet } from '@/engine/reminder-set';
import {
  HABIT_SYSTEM,
  REPEAT_PARTS_SYSTEM,
  settledRepeat,
  SPACING_SYSTEM,
} from '@/engine/repeat-parts-logic';
import { readRoutine } from '@/engine/routine-read';
import { parseWhen, splitWhen } from '@/memory/followup-logic';

const NOW = new Date(2026, 11, 23, 8, 50);
const two = (n: number) => String(n).padStart(2, '0');
const clock = (at: number) => `${two(new Date(at).getHours())}:${two(new Date(at).getMinutes())}`;
const TIMES = [[8, 54], [9, 1], [21, 17], [0, 5], [17, 46]] as const; // prettier-ignore
const twelve = (h: number, m: number, sep: string, half: [string, string]) =>
  `${h % 12 || 12}${sep}${two(m)} ${half[h < 12 ? 0 : 1]}`;
const FORMS: ((h: number, m: number) => string)[] = [
  (h, m) => `${two(h)}:${two(m)}`,
  (h, m) => `${two(h)}.${two(m)}`,
  (h, m) => twelve(h, m, ':', ['am', 'pm']),
  (h, m) => twelve(h, m, '.', ['am', 'pm']),
  (h, m) => twelve(h, m, ':', ['a.m.', 'p.m.']),
];
const SAID = ['every day at T', 'at T every day', 'every Monday at T', 'weekdays at T', 'every day at T until 5 January']; // prettier-ignore

it('a reminder rings at the minute said', () => {
  for (const [h, m] of TIMES)
    for (const f of FORMS)
      for (const s of SAID) {
        const when = s.replace('T', f(h, m));
        const q = `Remind me ${when} to water the plants`;
        const [set] = remindersToSet('reminder', { what: 'water the plants' }, q, NOW);
        expect([when, clock(set.dueAt!)]).toEqual([when, `${two(h)}:${two(m)}`]);
      }
});

/** What the argument step may write in place of the time said. */
const WRITTEN = ['every day', 'every day at 9', 'every day at 09:00', 'every morning', ''];
const EVERY_DAY = [
  'every day at # tell me the news',
  'jeden Tag um # sag mir die Nachrichten',
  'cada día a las # dime las noticias',
  '毎日#にニュースを教えて',
];

it('a routine runs at the minute said, whatever time the argument step wrote', async () => {
  for (const q0 of EVERY_DAY)
    for (const [h, m] of [
      [8, 54],
      [21, 17],
    ])
      // prettier-ignore
      for (const when of WRITTEN) {
        const q = q0.replace('#', `${two(h)}:${two(m)}`);
        // The passes agree that it repeats every day; what they say of the clock is not needed.
        const ask = async (_p: string, system: string) =>
          system === REPEAT_PARTS_SYSTEM ? 'day; 0; clock' : system === SPACING_SYSTEM ? 'every day' : system === HABIT_SYSTEM ? 'every' : 'none'; // prettier-ignore
        const args = await settledRepeat(
          'routine',
          q,
          { do: 'add', when, instruction: 'tell me the news' },
          NOW,
          ask,
        );
        expect([q, when, args.unsure]).toEqual([q, when, undefined]);
        const p = readRoutine(String(args.when), 'tell me the news', q, NOW);
        const w = p?.ok ? (p.when as { hour: number; minute: number }) : null;
        expect([q, when, w && `${two(w.hour)}:${two(w.minute)}`]).toEqual([
          q,
          when,
          `${two(h)}:${two(m)}`,
        ]);
      }
});

it('the emulator’s own case: kept as a reminder with the minute left out', async () => {
  // Run 51275455926: "when: daily", "repeat: daily", so the card said 09:00.
  const q = 'Every day at 08:54 add Eve Testperson, 01632 960009, to my contacts';
  const what = 'add Eve Testperson, 01632 960009, to my contacts';
  for (const when of ['daily', 'every day', '09:00', ''])
    for (const repeat of ['daily', '']) {
      const args = await settledRepeat('reminder', q, { what, when, repeat }, NOW, async () => '');
      expect([when, args.unsure]).toEqual([when, undefined]);
      const [set] = remindersToSet('reminder', args, q, NOW);
      expect([when, clock(set.dueAt!), set.repeat]).toEqual([when, '08:54', 'daily']);
    }
});

it('a dot that is no clock stays', () => {
  expect(splitWhen('pay 8.54 euros to Sam at 9.05').rest).toBe('pay 8.54 euros to Sam');
  expect(clock(parseWhen('tomorrow at 9.05', NOW)!.at)).toBe('09:05');
});
