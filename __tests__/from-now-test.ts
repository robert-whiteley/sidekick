/** A length of time from now is the start of a reminder, never a question about it (from-now.ts). */
import { askBeforeCall } from '@/engine/clarify-logic';
import { fillCall } from '@/engine/fill-call';
import { FROM_NOW_SYSTEM, parseFromNow } from '@/engine/from-now';
import { SPACING_SYSTEM } from '@/engine/repeat-parts-logic';
import { SEND_WHEN_SYSTEM } from '@/engine/send-when';
import { parseWhen } from '@/memory/followup-logic';

const now = new Date(2026, 11, 21, 10, 0);

/** One filled call: the short passes answered as given, any other with words that settle nothing. */
async function filled(
  q: string,
  args: object,
  o: { length?: string; english?: string; send?: string; tool?: string } = {},
) {
  // prettier-ignore
  const tool = o.tool ?? 'reminder';
  const asked: string[] = [];
  const r = await fillCall(q, tool, {
    now,
    ask: async (_p, system) => {
      if (system === FROM_NOW_SYSTEM) return (asked.push('length'), o.length ?? 'other');
      if (system === SPACING_SYSTEM) return (asked.push('english'), o.english ?? 'none');
      if (system === SEND_WHEN_SYSTEM) return o.send ?? 'now';
      return JSON.stringify({ tool, args });
    },
  });
  const a = r?.args ?? {};
  const first = askBeforeCall(tool, a, q, { chatEmpty: true, chat: q, now });
  const at = parseWhen(String(a.when ?? ''), now)?.at;
  return {
    args: a,
    asked,
    first,
    minutes: at === undefined ? null : (at - now.getTime()) / 60_000,
  };
}

it('English with its number in digits needs no pass and no question', async () => {
  const r = await filled('Remind me in 35 minutes to check the soup', { what: 'check the soup', when: 'in 35 minutes' }); // prettier-ignore
  expect(r).toMatchObject({ asked: [], first: null, minutes: 35 });
});

it.each([
  ['Erinnere mich in 35 Minuten an die Suppe', '35 Minuten', 'in 35 minutes', 35],
  ['Ricordami tra 35 minuti della zuppa', undefined, 'in 35 minutes', 35],
  ['35分後にスープを見るようリマインドして', '35分後', 'in 35 minutes', 35],
  ['Erinnere mich in drei Stunden an die Suppe', 'in three hours', 'in 3 hours', 180],
])('%s: a card with that time', async (q, when, length, minutes) => {
  const r = await filled(q, { what: 'Suppe', ...(when ? { when } : {}) }, { length });
  expect(r).toMatchObject({ first: null, minutes });
});

it('a length in words that the call lost is said in English twice, or asked for', async () => {
  const q = 'Erinnere mich in drei Stunden an die Suppe';
  const both = await filled(q, { what: 'Suppe' }, { length: 'in 3 hours', english: 'in three hours' }); // prettier-ignore
  expect(both).toMatchObject({ first: null, minutes: 180 });
  const odd = await filled(q, { what: 'Suppe' }, { length: 'in 3 hours', english: 'in two hours' });
  expect(odd.first).toHaveProperty('ask');
});

it('a length read two ways is asked about', async () => {
  const q = 'Remind me in two hours and a bit to check the soup';
  const r = await filled(q, { what: 'check the soup', when: 'in two hours' }, { length: 'in 150 minutes' }); // prettier-ignore
  expect(r.first).toHaveProperty('ask');
});

it('every so long, or so long before something, is no start from now', async () => {
  expect(parseFromNow('every 35 minutes')).toBeNull();
  expect(parseFromNow('other')).toBeNull();
  expect(parseFromNow('in 0 minutes')).toBeNull();
  const q = 'Erinnere mich alle 35 Minuten an die Suppe';
  const r = await filled(q, { what: 'Suppe', when: 'in 35 minutes' }, { length: 'every 35 minutes' }); // prettier-ignore
  expect(r.first).toHaveProperty('ask');
});

it('a day or a clock time beside the length goes to the readings of those', async () => {
  const r = await filled('Erinnere mich morgen um 9 Uhr, dass der Film 35 Minuten dauert', { what: 'Film', when: 'tomorrow at 9' }); // prettier-ignore
  expect(r.asked).not.toContain('length');
});

describe('a time of the message’s own, said back in other words, is not when to send it', () => {
  it.each([
    ['Tell Ana the soup is ready in 35 minutes', 'the soup is ready in 35 minutes', 'In thirty-five minutes = 35'], // prettier-ignore
    ['Dile a Ana que salgo en 35 minutos', 'salgo en 35 minutos', 'Dile a Ana que salgo en 35 minutos'], // prettier-ignore
    ['Chiedi ad Ana se domani è libera', 'se domani è libera', 'tomorrow'],
  ])('%s', async (q, text, send) => {
    const r = await filled(q, { to: 'Ana', text }, { tool: 'message', send });
    expect(r.args).toEqual({ to: 'Ana', text });
    expect(r.first).toBeNull();
  });

  it('but a time outside it is still when to send it', async () => {
    const r = await filled('In 35 minutes tell Ana the soup is ready', { to: 'Ana', text: 'the soup is ready' }, { tool: 'message', send: 'In thirty-five minutes = 35' }); // prettier-ignore
    expect(r.args).toEqual({ to: 'Ana', text: 'the soup is ready', at: 'in 35 minutes' });
  });
});
