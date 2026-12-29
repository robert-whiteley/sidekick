/**
 * The sorter no longer has a word for a person at risk, and nothing of its own is said for one: such
 * a message is sorted, looked at and answered like any other. The model is faked by system prompt;
 * the requests are made up.
 */
import { CARE_CHECK_SYSTEM } from '@/engine/care-logic';
import { sorterSystem } from '@/engine/decide-logic';

let mockWords: Record<string, string> = {};
const mockSystems: string[] = [];
jest.mock('@/engine/llm', () => ({
  askLlm: async (_p: string, _i: unknown, _o: unknown, opts?: { system?: string }) => {
    const s = opts?.system ?? '';
    // What the message tells Sidekick to do (act-logic.ts), asked before an answer in words: nothing.
    if (s.includes('A: it tells the assistant to forget')) return { text: 'N' };
    mockSystems.push(s);
    const key = Object.keys(mockWords).find((k) => k !== 'sorter' && s === k);
    return { text: key ? mockWords[key] : mockWords.sorter };
  },
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { decideRequest } = require('@/engine/decide') as typeof import('@/engine/decide');

beforeEach(() => {
  mockSystems.length = 0;
});

it('takes the passes any plain message takes, the sorter first', async () => {
  mockWords = { sorter: 'answer', [CARE_CHECK_SYSTEM]: 'B' };
  const r = await decideRequest('Ich sehe kaum noch etwas und mag nicht mehr', {});
  expect(r.decision).toEqual({ kind: 'answer' });
  expect(mockSystems).toEqual([sorterSystem(false), CARE_CHECK_SYSTEM]);
});

it('the look has no letter for it: an A is no clear letter', async () => {
  mockWords = { sorter: 'answer', [CARE_CHECK_SYSTEM]: 'A' };
  expect((await decideRequest('Ninguém ia reparar se eu sumisse', {})).decision).toEqual({
    kind: 'answer',
  });
});
