/**
 * Recurrence bench: repeating reminders and routines as said ("on the first of every month",
 * "until whenever"), sorted and filled the app's own way: the tool, and the end and time kept.
 * Half are the phone's own failures (Pixel 5, 22 Dec) and half made up; in no prompt but for
 * their form. By name only (bench=recurrence); not part of the counted benches.
 */
import { requestFor } from '@/engine/approval-logic';
import { decideRequest } from '@/engine/decide';
import { decisionLabel } from '@/engine/decide-logic';
import { fillCall } from '@/engine/fill-call';
import { askLlm } from '@/engine/llm';

import { frac, Replay } from './replay';

jest.mock('@/engine/llm', () => ({
  askLlm: jest.fn(),
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));

/** The tool, the request, and what the card must (and must not) say. */
const CASES: [string, string, RegExp?, RegExp?][] = [
  ['routine', 'on the first of every month at 9am tell me my budget', /January 1,/],
  ['routine', 'on the 1st of every month at 9am tell me my budget', /January 1,/],
  ['routine', 'tell me the weather every weekday at 7', /7:00/],
  ['routine', 'every Friday at 5pm tell me what I spent this week', /5:00 PM/],
  ['routine', 'Am Ersten jeden Monats um 9 sag mir mein Budget', /January 1,/],
  ['routine', 'on the fifteenth of each month at noon read me my bills', /January 15/],
  [
    'reminder',
    'remind me to stretch every day at 3pm until whenever',
    /3:00 PM[^]*until: .*whenever/,
  ],
  [
    'reminder',
    'Remind me to pay rent on the first of every month at 9am until June',
    /January 1,[^]*June 30/,
  ],
  [
    'reminder',
    'Remind me to water the plants every Sunday at 6pm until I say so',
    /Sunday[^]*until: .*say so/,
  ],
  ['reminder', 'Remind me to take my pills every day at 8am', /8:00 AM/, /until:/],
  ['reminder', 'Remind me to pay the gas bill every month', /monthly/, /until:/],
  [
    'reminder',
    'Erinnere mich jeden Tag um 15 Uhr ans Dehnen, bis irgendwann',
    /until: .*irgendwann/,
  ],
  [
    'reminder',
    'Remind me to pay rent on the last day of every month at 9am',
    /December 31/,
    /until:/,
  ],
  ['routine', 'every day at 7am until whenever tell me the weather', /until: .*whenever/],
  ['reminder', 'Remind me every day at 8am to take my antibiotics', /8:00 AM/, /until:/],
  ['reminder', 'Remind me to put the bins out tomorrow at 7pm', /7:00 PM/, /repeat:/],
  [
    'reminder',
    "Rappelle-moi d'arroser les plantes chaque dimanche jusqu'en mars",
    /until: .*(?:mars|March)/,
  ],
  ['reminder', 'Remind me to turn off the heating at 10', undefined, /repeat:/],
  ['routine', 'Todos los lunes a las 8 dime las noticias', /8:00/, /until:/],
  ['reminder', 'Remind me to read to the kids every night at 8', /daily/, /until:/],
  ['reminder', 'Remind me to tell Anna about the meeting on Friday', /Fri/, /repeat:/],
  ['routine', 'At 6 every evening give me a summary of my messages', /6:00 PM/, /until:/],
];

test('recurrence', async () => {
  const rp = new Replay();
  // Tuesday 22 December 2026, 19:25.
  const now = new Date(2026, 11, 22, 19, 25);
  const rows: { q: string; tool: string; sorted: string; card: string; ok: boolean }[] = [];
  for (const [n, [tool, q, has, lacks]] of CASES.entries()) {
    const sort = rp.ask(`sort-${n}`);
    (askLlm as jest.Mock).mockImplementation(
      async (p: string, _i: unknown, _t: unknown, o: { system: string; maxTokens?: number }) => ({
        text: await sort(p, o.system, o.maxTokens ?? 256),
      }),
    );
    const sorted = decisionLabel((await decideRequest(q, {})).decision).replace('do:', '');
    const fill = rp.ask(`fill-${n}`);
    const g = await fillCall(q, tool, { ask: (p, s, x) => fill(p, s, x), now });
    const card = g?.args ? requestFor(tool, g.args, {}, undefined, now).content : '';
    const ok = !g?.error && (!has || has.test(card)) && !lacks?.test(card);
    rows.push({ q, tool, sorted, card, ok });
  }
  rp.finish(() => {
    for (const r of rows)
      if (!r.ok || r.sorted !== r.tool) process.stderr.write(`miss: ${JSON.stringify(r)}\n`);
    const line = `recurrence: sorted ${frac(rows.filter((r) => r.sorted === r.tool).length, rows.length)}, card ${frac(rows.filter((r) => r.ok).length, rows.length)}`;
    return { line, result: { rows } };
  });
}, 600_000);
