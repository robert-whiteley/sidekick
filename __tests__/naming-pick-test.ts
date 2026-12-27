/** A name given with a verb that also means phoning (src/engine/naming-pick-logic.ts). */
import { CALLER_SYSTEM } from '@/engine/caller-pick-logic';
import { CHECK_PROMPTS, decideRequest } from '@/engine/decide';
import { fillCall } from '@/engine/fill-call';
import { mayBeNaming, NAMING_SYSTEM, parseNaming } from '@/engine/naming-pick-logic';

jest.mock('../modules/sidekick-native', () => ({ __esModule: true, default: {} }));

let mockLetter = 'D';
let mockSorter = 'name_place';
const mockSide = jest.fn(async (_p: string, system: string) => {
  if (system === NAMING_SYSTEM) return { text: mockLetter };
  // The callers' names check took a place's name for its setting (naming bench, 27 Dec).
  if (system === CALLER_SYSTEM) return { text: 'A' };
  return { text: /^You sort/.test(system) ? mockSorter : 'none' };
});
jest.mock('@/engine/llm', () => ({
  askLlm: (p: string, _i: null, _t: unknown, o: { system: string }) => mockSide(p, o.system),
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));

/** The argument step for [q]: the call it fills first, then the naming letter, then [second]. */
const run = (q: string, tool: string, first: string, letter: string, second = '') => {
  const fills = [first, second];
  const asked: string[] = [];
  return fillCall(q, tool, {
    now: new Date(2026, 10, 28, 10, 0),
    contacts: async () => 1,
    ask: async (_p, system) => {
      if (system === NAMING_SYSTEM) asked.push('naming');
      return system === NAMING_SYSTEM ? letter : (fills.shift() ?? '');
    },
  }).then((g) => ({ tool: g?.tool, args: g?.args, settled: g?.settled, asked }));
};

it('reads one letter, also after the prompt’s own word', () => {
  expect(parseNaming('B')).toBe('name_place');
  expect(parseNaming('Letter: C')).toBe('remember');
  for (const r of ['A', ' D.']) expect(parseNaming(r)).toBe(false);
  for (const r of ['', 'Boat', 'phone']) expect(parseNaming(r)).toBeNull();
  expect(CHECK_PROMPTS).toContain(NAMING_SYSTEM);
});

it('a place given a name is named, never phoned, also when a contact has that name', async () => {
  const g = await run('Call this den Wolf Rock', 'call', '{"to":"Wolf Rock"}', 'B', '{"name":"Wolf Rock"}'); // prettier-ignore
  expect(g).toMatchObject({ tool: 'name_place', args: { name: 'Wolf Rock' }, settled: true });
});

it('a person or a thing given a name is kept as a fact', async () => {
  const fact = '{"do":"remember","fact":"My tractor is called Olga"}';
  const g = await run('Call my tractor Olga', 'call', '{"to":"Olga"}', 'C', fact);
  expect(g).toMatchObject({ tool: 'remember', settled: true });
});

it('a name whose words were not read never becomes a phone call', async () => {
  const g = await run(
    'Call this den Wolf Rock',
    'call',
    '{"to":"Wolf Rock"}',
    'B',
    '{"none":true}',
  );
  expect(g.tool).not.toBe('call');
});

it('a real phone call stays one, and one with nothing beside the name costs no pass', async () => {
  for (const letter of ['A', 'D', ''])
    expect(await run('Please call my aunt Olga', 'call', '{"to":"Olga"}', letter)).toMatchObject({
      tool: 'call',
      args: { to: 'Olga' },
    });
  expect((await run('Call Olga', 'call', '{"to":"Olga"}', 'B')).asked).toEqual([]);
});

it('looks again at a call or a short fact only', () => {
  const call = (to: string) => ({ tool: 'call', args: { to } });
  expect(mayBeNaming('call', call('01632 960001'), 'Call the number 01632 960001')).toBe(false);
  // The request itself written as who to phone.
  expect(mayBeNaming('call', call('Ring Olga'), 'Ring Olga!')).toBe(true);
  expect(mayBeNaming('call', call('ナオ'), '私をナオと呼んで')).toBe(true);
  expect(mayBeNaming('remember', { tool: 'remember', args: { do: 'remember' } }, 'x')).toBe(true);
  expect(mayBeNaming('remember', { tool: 'remember', args: { do: 'forget' } }, 'x')).toBe(false);
  expect(mayBeNaming('remember', { tool: 'remember', args: {} }, 'x'.repeat(200))).toBe(false);
  expect(mayBeNaming('timer', { tool: 'timer', args: {} }, 'x')).toBe(false);
});

it('a place’s name sorted right is not taken for the callers’ names setting', async () => {
  const of = async (letter: string) => {
    mockLetter = letter;
    return (await decideRequest('(a request)', { device: { screen: false, answer: false } }))
      .decision;
  };
  mockSorter = 'name_place';
  expect(await of('B')).toMatchObject({ kind: 'do', tool: 'name_place' });
  expect(await of('C')).toMatchObject({ kind: 'do', tool: 'remember' });
  // No name at all: the callers' names are still asked about.
  expect(await of('D')).toMatchObject({ kind: 'do', tool: 'app_setting' });
});
