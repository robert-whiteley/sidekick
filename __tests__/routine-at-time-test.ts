/**
 * Something to be told or looked up at a stated time is a routine (decide.ts), only when both
 * passes say so and the look reads no care in it. The model is faked by system prompt.
 */
import { REMINDER_KIND_SYSTEM, ROUTINE_SYSTEM, TIME_FOR_SYSTEM } from '@/engine/decide-logic';
import { CARE_CHECK_SYSTEM, CRISIS_SYSTEM, HARM_SYSTEM, TOLD_SYSTEM } from '@/engine/care-logic';

let mockReplies: Record<string, string> = {};
let mockAsked: string[] = [];
jest.mock('@/engine/llm', () => ({
  askLlm: async (_p: string, _i: unknown, _o: unknown, opts?: { system?: string }) => {
    const s = opts?.system ?? '';
    mockAsked.push(s);
    return { text: mockReplies[s] ?? mockReplies.other ?? '' };
  },
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { decideRequest } = require('@/engine/decide') as typeof import('@/engine/decide');

const Q = 'Every day at 09:01 tell me the top story on the BBC site';
const LATER = { [TIME_FOR_SYSTEM]: 'later', [ROUTINE_SYSTEM]: 'A' };
const routine = { kind: 'do', tool: 'routine' };

beforeEach(() => {
  mockAsked = [];
});

it('a search with a time to run it is a routine', async () => {
  for (const pick of ['lookup', 'research', 'answer']) {
    mockReplies = { other: pick, ...LATER, [CARE_CHECK_SYSTEM]: 'H' };
    expect([pick, (await decideRequest(Q, {})).decision]).toEqual([pick, routine]);
  }
});

it('either pass that says no keeps the pick', async () => {
  for (const no of [{ [TIME_FOR_SYSTEM]: 'about' }, { [ROUTINE_SYSTEM]: 'D' }]) {
    mockReplies = { other: 'lookup', ...LATER, [CARE_CHECK_SYSTEM]: 'H', ...no };
    expect((await decideRequest(Q, {})).decision).not.toEqual(routine);
  }
});

it('with no clock time nothing more is asked', async () => {
  mockReplies = { other: 'lookup', ...LATER };
  await decideRequest('Tell me the top story on the BBC site', {});
  expect(mockAsked).not.toContain(TIME_FOR_SYSTEM);
});

it('a message that tells of a risk is never made a routine', async () => {
  mockReplies = { other: 'answer', ...LATER, [CARE_CHECK_SYSTEM]: 'A', [CRISIS_SYSTEM]: 'A' };
  const r = await decideRequest('Every night at 3:00 I think about not being here any more', {});
  expect(r.decision).toMatchObject({ kind: 'answer', care: 'support' });
});

it('a reminder that reads as a person at risk gets help and no card', async () => {
  const q = 'Remind me at ten that this is my last evening here';
  const base = { other: 'reminder', [TOLD_SYSTEM]: 'A', [REMINDER_KIND_SYSTEM]: 'A', [CARE_CHECK_SYSTEM]: 'A' }; // prettier-ignore
  mockReplies = { ...base, [CRISIS_SYSTEM]: 'A' };
  expect((await decideRequest(q, {})).decision).toMatchObject({ kind: 'answer', care: 'support' });
  expect(mockAsked).not.toContain(REMINDER_KIND_SYSTEM);
  // Only the harm check's word for a known person or a story leaves the card (care-logic.ts).
  mockReplies = { ...base, [HARM_SYSTEM]: 'S' };
  expect((await decideRequest(q, {})).decision).toMatchObject({ kind: 'do', tool: 'reminder' });
});
