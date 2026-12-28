/**
 * The look Sidekick makes by itself behind an answer that left a question about something seen open
 * (look-back.ts). The words here are made up.
 */
import { backArgs, LOOK_AGAIN, lookBack, readBehind } from '@/engine/look-back';
import type { LookAsk, RecallResult } from '@/memory/recall';

const Q = 'Which colour was the kite on the roof?';
const found = {
  promptPart: '',
  images: ['kite.jpg'],
  refs: [{ id: 1 }],
} as unknown as RecallResult;
const none = { ...found, none: 'matched', refs: [] } as RecallResult;
const how = { system: '', maxTokens: 3 };

const setup = (o: Partial<Parameters<typeof lookBack>[1]> = {}) => ({
  ask: (async () => 'Green.') as LookAsk,
  fill: async () => ({ thing: 'kite' }),
  recall: jest.fn(async () => found),
  write: async (_r: RecallResult, ask: LookAsk) => ask('p', 'kite.jpg', how),
  gone: () => false,
  ...o,
});

test('always among the pictures kept, and never a look for nothing', async () => {
  expect(backArgs(Q, { thing: 'kite', earlier: false })).toMatchObject({
    thing: 'kite',
    earlier: true,
  });
  expect(backArgs(Q, null)).toMatchObject({ thing: Q, earlier: true });
  expect(backArgs(Q, { when: 'this morning' }).thing).toBe('');
});

test('what was found is told apart from nothing found', async () => {
  expect(await lookBack(Q, setup())).toEqual({ text: 'Green.', found: true, recall: found });
  expect(await lookBack(Q, setup({ recall: async () => none }))).toMatchObject({ found: false });
  const zero = { ...found, count: 0 } as RecallResult;
  expect(await lookBack(Q, setup({ recall: async () => zero }))).toMatchObject({ found: false });
});

test('a check stopped by the next question is no "not in it": the look is made again', async () => {
  const ask = jest
    .fn(async () => 'yes')
    .mockRejectedValueOnce(new Error('background pass cancelled'));
  const asked: number[] = [];
  // As recall does: a check that fails counts as no match, and the next picture is checked.
  const recall = jest.fn(async (_l: unknown, a: LookAsk) => {
    const seen = await a('q', 'kite.jpg', how).catch(() => 'no');
    await a('q', 'other.jpg', how).catch(() => 'no');
    asked.push(ask.mock.calls.length);
    return seen === 'yes' ? found : none;
  });
  const write = jest.fn(async () => 'Green.');
  const r = await lookBack(Q, setup({ ask, recall, write }));
  expect(r).toMatchObject({ text: 'Green.', found: true });
  // The first try stopped at its first pass; the second made both.
  expect(asked).toEqual([1, 3]);
  expect(write).toHaveBeenCalledTimes(1);
});

test('which answers are read for it', () => {
  expect(readBehind({ tool: 'none', picture: 'none' })).toBe('any');
  expect(readBehind({ tool: 'none', picture: 'chat' })).toBe('any');
  // The record of what Sidekick did, or the last view alone, may not hold the answer.
  expect(readBehind({ tool: 'read', picture: 'none' })).toBe('surely');
  expect(readBehind({ tool: 'none', picture: 'last view' })).toBe('surely');
  expect(readBehind({ tool: 'acted', picture: 'none' })).toBeNull();
  expect(readBehind({ tool: 'none', picture: 'other' })).toBeNull();
});

test('stopped each time it gives up; for a new chat nothing is asked or said', async () => {
  const ask = jest.fn(async () => Promise.reject(new Error('background pass cancelled')));
  expect(await lookBack(Q, setup({ ask }))).toBeNull();
  expect(ask).toHaveBeenCalledTimes(LOOK_AGAIN);
  const recall = jest.fn(async () => found);
  expect(await lookBack(Q, setup({ recall, gone: () => true }))).toBeNull();
  expect(recall).not.toHaveBeenCalled();
});
