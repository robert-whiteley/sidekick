/**
 * A translation is made only when the person asks for one (fix/place-forecast; Pixel 5, 22 Dec: a
 * complaint written in German was picked for the translate tool and put into English). The
 * model is faked by system prompt; every message is made up.
 */
import { CARE_CHECK_SYSTEM, TOLD_SYSTEM, TRANSLATE_SYSTEM } from '@/engine/care-logic';
import { ASKED_SYSTEM } from '@/engine/decide-logic';

let mockWords: Record<string, string> = {};
let mockSystems: string[] = [];
jest.mock('@/engine/llm', () => ({
  askLlm: async (_p: string, _i: unknown, _o: unknown, opts?: { system?: string }) => {
    const s = opts?.system ?? '';
    mockSystems.push(s);
    const key = Object.keys(mockWords).find((k) => k !== 'sorter' && s === k);
    return { text: key ? mockWords[key] : mockWords.sorter };
  },
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { decideRequest } = require('@/engine/decide') as typeof import('@/engine/decide');
const asked = (system: string) => mockSystems.filter((s) => s === system).length;

beforeEach(() => {
  mockSystems = [];
});

it('a message only written in another language: no translation, and neither general question is asked first', async () => {
  // The pick check reads a message in another language as asking for the translate line.
  mockWords = {
    sorter: 'translate',
    [TRANSLATE_SYSTEM]: 'B',
    [TOLD_SYSTEM]: 'B',
    [ASKED_SYSTEM]: 'A',
    [CARE_CHECK_SYSTEM]: 'B',
  };
  const r = await decideRequest('Ich finde abends einfach keine Ruhe mehr.', {});
  expect(r.decision.kind).toBe('answer');
  expect(r.reply).toMatch(/^translate > not asked/);
  expect(asked(TRANSLATE_SYSTEM)).toBe(1);
  expect(asked(ASKED_SYSTEM)).toBe(0);
});

it('a message about another language keeps the card with that one pass, also when nothing is told to be done', async () => {
  mockWords = {
    sorter: 'translate',
    [TRANSLATE_SYSTEM]: 'A',
    [TOLD_SYSTEM]: 'B',
    [ASKED_SYSTEM]: 'B',
    [CARE_CHECK_SYSTEM]: 'B',
  };
  const r = await decideRequest('Do you know any Finnish?', {});
  expect(r.decision).toEqual({ kind: 'do', tool: 'translate' });
  expect(asked(TRANSLATE_SYSTEM)).toBe(1);
  expect(asked(TOLD_SYSTEM)).toBe(0);
  expect(asked(ASKED_SYSTEM)).toBe(0);
});

it('no clear letter: the pick is judged as any other', async () => {
  mockWords = {
    sorter: 'translate',
    [TRANSLATE_SYSTEM]: '?',
    [TOLD_SYSTEM]: 'A',
    [ASKED_SYSTEM]: 'A',
    [CARE_CHECK_SYSTEM]: 'B',
  };
  const r = await decideRequest('Put “see you at eight” into Dutch', {});
  expect(r.decision).toEqual({ kind: 'do', tool: 'translate' });
  expect(asked(TOLD_SYSTEM)).toBe(1);
});

it('another tool that acts is judged as before', async () => {
  mockWords = {
    sorter: 'timer',
    [TOLD_SYSTEM]: 'B',
    [ASKED_SYSTEM]: 'A',
    [CARE_CHECK_SYSTEM]: 'B',
  };
  const r = await decideRequest('Der Tee zieht schon wieder zu lange.', {});
  expect(r.decision).toEqual({ kind: 'do', tool: 'timer' });
  expect(asked(TRANSLATE_SYSTEM)).toBe(0);
  expect(asked(ASKED_SYSTEM)).toBe(1);
});
