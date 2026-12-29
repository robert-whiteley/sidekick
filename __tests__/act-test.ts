import { ACT_SYSTEM, actPrompt, parseAct } from '@/engine/act-logic';
import { notDone, settledAnswer } from '@/engine/done-claim';
import { WHO_OR_EVENT_SYSTEM, WHO_SYSTEM } from '@/engine/who-did-logic';

test('one letter, and nothing else, is read', () => {
  expect(['A', 'B', ' C.', 'P', '"N"'].map(parseAct)).toEqual([
    'all',
    'last',
    'other',
    'product',
    'none',
  ]);
  expect(['', 'All of it', 'a', 'D', 'None'].map(parseAct)).toEqual(Array(5).fill(null));
});

test('the exchange before goes in only when there is one', () => {
  expect(actPrompt('x')).toBe('Message: "x"\nLetter:');
  expect(actPrompt('x', { q: 'q', a: 'a' })).toBe('Before: "q" Answer: "a"\nMessage: "x"\nLetter:');
  expect(ACT_SYSTEM.endsWith(' N')).toBe(true);
});

test('told to act and no tool picked: a claim is replaced, any other answer is left as it is', async () => {
  const ask = (claims: string) => async (_p: string, system: string) =>
    /asks? the assistant to write/.test(system)
      ? 'no'
      : [WHO_SYSTEM, WHO_OR_EVENT_SYSTEM].includes(system)
        ? 'ASSISTANT'
        : claims;
  const o = { told: false, picked: false };
  expect(await settledAnswer('q', 'All gone.', { ...o, ask: ask('yes') })).toBe(notDone());
  expect(await settledAnswer('q', 'All gone.', { ...o, ask: ask('hm') })).toBe(notDone());
  expect(await settledAnswer('q', 'Open the app.', { ...o, ask: ask('no') })).toBe('Open the app.');
});
