/**
 * "Cancel my reminder to …", in any language (drop-reminder-logic.ts): a request that names a
 * reminder on the list is asked once what it wants of it. The model's letters are given.
 */
import { decideRequest } from '@/engine/decide';
import { CRISIS_SYSTEM } from '@/engine/care-logic';
import { DROP_REMINDER_SYSTEM, parseDropReminder } from '@/engine/drop-reminder-logic';
import { askLlm } from '@/engine/llm';

let letter = 'A';
let crisis = 'B';
let sorted = 'todo_list';
const asked: string[] = [];
jest.mock('@/engine/llm', () => ({
  askLlm: jest.fn(),
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));

const LIST = ['Oil the gate', 'Ring the plumber', '門に油をさす'];
const run = async (q: string, opts: Parameters<typeof decideRequest>[1] = {}) => {
  asked.length = 0;
  return (await decideRequest(q, { reminders: LIST, ...opts })).decision;
};
beforeEach(() => {
  jest.mocked(askLlm).mockImplementation(async (_p, _i, _t, o) => {
    asked.push(o?.system ?? '');
    const text =
      o?.system === DROP_REMINDER_SYSTEM
        ? letter
        : o?.system === CRISIS_SYSTEM
          ? crisis
          : asked.length === 1
            ? sorted
            : '';
    return { text } as Awaited<ReturnType<typeof askLlm>>;
  });
  letter = 'A';
  crisis = 'B';
  sorted = 'todo_list';
});

test.each([
  ['Cancel the gate reminder, the one to oil it', 'Oil the gate'],
  ['門に油をさすリマインダーを消して', '門に油をさす'],
])('to go: the list deletes that one, by name (%s)', async (q, title) => {
  for (const pick of ['todo_list', 'reminder', 'routine']) {
    sorted = pick;
    expect(await run(q)).toEqual({ kind: 'do', tool: 'todo_list', args: { do: 'delete', title } });
  }
});

test('done, moved, asked about or unread: nothing is deleted', async () => {
  for (const said of ['B', 'C', 'D', '', 'All of it']) {
    letter = said;
    expect(await run('Ring the plumber is finished')).not.toMatchObject({ args: { do: 'delete' } });
  }
});

test('a request that names nothing on the list is not asked, nor one beside a photo', async () => {
  await run('Cancel the taxi');
  expect(asked).not.toContain(DROP_REMINDER_SYSTEM);
  await run('Cancel ring the plumber', { photo: true });
  expect(asked).not.toContain(DROP_REMINDER_SYSTEM);
});

test('a person who may be at risk gets support, not the delete card', async () => {
  for (const said of ['A', '']) {
    crisis = said;
    expect(await run('Cancel ring the plumber, no point now')).toEqual({
      kind: 'answer',
      care: 'support',
    });
  }
});

test('only a clear A counts', () => {
  expect(['A', ' a.', '"A"'].map(parseDropReminder)).toEqual([true, true, true]);
  expect(['B', 'An', '', 'D: A'].map(parseDropReminder)).toEqual([false, false, false, false]);
});
