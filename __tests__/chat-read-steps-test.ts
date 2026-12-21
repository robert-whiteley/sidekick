/** The chat's history read in steps of a few whole exchanges (conversation.ts chatReadEnds). */
import { chatReadEnds } from '@/engine/conversation';

const turn = (i: number, chars: number) => ({
  role: (i % 2 ? 'model' : 'user') as 'user' | 'model',
  text: 'x'.repeat(chars),
});
const turns = (n: number, chars = 200) => Array.from({ length: n }, (_, i) => turn(i, chars));

test('the system prompt alone first, then whole exchanges, ending with every turn', () => {
  const ends = chatReadEnds(turns(24), 0, 120);
  expect(ends[0]).toBe(0);
  expect(ends.at(-1)).toBe(24);
  expect(ends.every((n) => n % 2 === 0)).toBe(true);
  // 100 tokens an exchange: one exchange a step.
  expect(ends).toEqual([0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24]);
});

test('short exchanges go several to a step; a long one goes on its own', () => {
  expect(chatReadEnds(turns(8, 40), 0, 120)).toEqual([0, 8]);
  const mixed = [...turns(2, 2000), ...turns(4, 40)];
  expect(chatReadEnds(mixed, 0, 120)).toEqual([0, 2, 6]);
});

test('from a point already read: only what comes after it', () => {
  expect(chatReadEnds(turns(8), 4, 120)).toEqual([6, 8]);
  expect(chatReadEnds(turns(8), 8, 120)).toEqual([]);
  expect(chatReadEnds([], 0, 120)).toEqual([0]);
});

test('an odd last turn (a question not yet answered) is left to the answer', () => {
  expect(chatReadEnds(turns(5, 40), 0, 120)).toEqual([0, 4]);
});
