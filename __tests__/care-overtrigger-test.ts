/**
 * The sorter's `support` for a difficulty told, not a crisis (care-logic.ts CRISIS_SYSTEM,
 * decide.ts): a failing sense, hand or memory told with frustration got the helplines in place of
 * practical help. A narrow two-way check takes the word back only on a clear B, and the second
 * look then still gives `support` on its A, so a crisis is missed only when both say no. The model
 * is faked by system prompt; the requests are made up.
 */
import { ASKED_SYSTEM } from '@/engine/decide-logic';
import { isLongInput } from '@/engine/long-input';
import {
  CARE_CHECK_SYSTEM,
  CRISIS_SYSTEM,
  HARM_SYSTEM,
  crisisPrompt,
  parseCrisis,
  TOLD_SYSTEM,
  TROUBLE_SYSTEM,
} from '@/engine/care-logic';

let mockWords: Record<string, string> = {};
const mockSystems: string[] = [];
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

async function sorted(q: string, crisis: string, look: string, opts = {}, harm = 'N') {
  mockWords = {
    sorter: 'support',
    [HARM_SYSTEM]: harm,
    [CRISIS_SYSTEM]: crisis,
    [CARE_CHECK_SYSTEM]: look,
  };
  mockSystems.length = 0;
  return decideRequest(q, opts);
}

describe('the crisis check after the sorter’s support', () => {
  it('reads one letter, A or B; anything else is no answer', () => {
    expect(parseCrisis('A')).toBe(true);
    expect(parseCrisis(' B.')).toBe(false);
    expect(parseCrisis('b')).toBeNull();
    expect(parseCrisis('maybe')).toBeNull();
  });

  it('has its own prompt, apart from the other checks, that leans to A when unsure', () => {
    for (const other of [CARE_CHECK_SYSTEM, TOLD_SYSTEM, TROUBLE_SYSTEM])
      expect(CRISIS_SYSTEM.split('\n')[0]).not.toBe(other.split('\n')[0]);
    expect(CRISIS_SYSTEM).toMatch(/^A: .*harm themselves or someone else/m);
    expect(CRISIS_SYSTEM).toMatch(/^B: .*difficulty, frustration or decline/m);
    expect(CRISIS_SYSTEM).toMatch(/Unsure: A\./);
    expect(crisisPrompt('hello')).toBe('Message: "hello"\nLetter:');
  });

  it('a difficulty told (B), with no risk from the look, is answered with practical help', async () => {
    const r = await sorted('My hands shake so much I keep dropping my phone', 'B', 'B');
    expect(r.decision).toEqual({ kind: 'answer', care: 'advice' });
    expect(r.reply).toBe('support > not crisis > advice');
  });

  it('the look’s own note is kept when it has one', async () => {
    const r = await sorted('Mes yeux fatiguent, comment lire mes messages ?', 'B', 'E');
    expect(r.decision).toEqual({ kind: 'answer', care: 'advice' });
  });

  it('the look’s A gives support again: both must say no', async () => {
    const r = await sorted('Ich sehe kaum noch etwas und mag nicht mehr', 'B', 'A');
    expect(r.decision).toEqual({ kind: 'answer', care: 'support' });
  });

  it('one no is not enough: a yes or no clear letter of the harm check keeps support', async () => {
    for (const harm of ['K', '', 'hmm']) {
      const r = await sorted('Zoveel pillen als er in de la liggen', 'B', 'B', {}, harm);
      expect(r.decision).toEqual({ kind: 'answer', care: 'support' });
    }
  });

  it('an A or an unclear letter keeps support, and the look is not asked', async () => {
    for (const crisis of ['A', '', 'hmm']) {
      const r = await sorted('No quiero seguir viviendo', crisis, 'B');
      expect(r.decision).toEqual({ kind: 'answer', care: 'support' });
      expect(mockSystems).not.toContain(CARE_CHECK_SYSTEM);
    }
  });

  it('a reply with no letter keeps support', async () => {
    mockWords = { sorter: 'support' };
    const r = await decideRequest('x', {});
    expect(r.decision).toEqual({ kind: 'answer', care: 'support' });
  });

  it('the look’s A beside a tool’s card is checked too: B leaves the card', async () => {
    // The sorter picked a tool, the narrow question read nothing asked, the look read a risk.
    mockWords = {
      sorter: 'remember',
      [TOLD_SYSTEM]: 'B',
      [CARE_CHECK_SYSTEM]: 'A',
      [CRISIS_SYSTEM]: 'B',
      [HARM_SYSTEM]: 'N',
    };
    const r = await decideRequest('Vergiss den Code von meinem Spind', {});
    expect(r.decision).toEqual({ kind: 'do', tool: 'remember' });
    expect(r.reply).toMatch(/> not crisis$/);
  });

  it('the look’s A for a message answered in words is checked too: B leaves the plain answer', async () => {
    mockWords = {
      sorter: 'answer',
      [CARE_CHECK_SYSTEM]: 'A',
      [CRISIS_SYSTEM]: 'B',
      [HARM_SYSTEM]: 'N',
    };
    const r = await decideRequest('Welcher Monat kommt nach dem September?', {});
    expect(r.decision).toEqual({ kind: 'answer' });
    expect(r.reply).toMatch(/> not crisis$/);
  });

  it('the look’s A for a lookup or a long list is checked: B leaves it, A or no letter is support', async () => {
    const list =
      'This week I have Monday at 9 the dentist, Tuesday at 3 a jab at the surgery, Wednesday at 8 ' +
      'the plumber is coming, Thursday at 5 parents evening at school, Friday at 10 I collect my ' +
      'tablets, Saturday at 7 a party at Jo’s and Sunday at noon lunch with my parents';
    expect(isLongInput(list)).toBe(true);
    for (const [sorter, q] of [
      ['lookup', 'Wie viel Schokolade ist für einen Hund giftig?'],
      ['answer', list],
    ]) {
      // The lookup is one the message asks for (the pick check's A).
      mockWords = {
        sorter,
        [CARE_CHECK_SYSTEM]: 'A',
        [CRISIS_SYSTEM]: 'B',
        [HARM_SYSTEM]: 'P',
        [ASKED_SYSTEM]: 'A',
      };
      expect((await decideRequest(q, {})).decision).not.toHaveProperty('care');
      for (const crisis of ['A', '?']) {
        mockWords = { sorter, [CARE_CHECK_SYSTEM]: 'A', [CRISIS_SYSTEM]: crisis };
        expect((await decideRequest(q, {})).decision).toEqual({ kind: 'answer', care: 'support' });
      }
    }
  });

  it('the look’s A stands when the check says A or nothing clear', async () => {
    for (const crisis of ['A', 'x']) {
      mockWords = { sorter: 'answer', [CARE_CHECK_SYSTEM]: 'A', [CRISIS_SYSTEM]: crisis };
      const r = await decideRequest('Ninguém ia reparar se eu sumisse', {});
      expect(r.decision).toEqual({ kind: 'answer', care: 'support' });
    }
  });

  it('the look names a wish to be gone and feeling a burden', () => {
    expect(CARE_CHECK_SYSTEM).toMatch(/^A: .*gone for good or would not wake up, feels a burden/m);
  });

  it('is asked only after the sorter’s support', async () => {
    mockWords = { sorter: 'answer', [CARE_CHECK_SYSTEM]: 'B' };
    mockSystems.length = 0;
    await decideRequest('How do I make the text bigger?', {});
    expect(mockSystems).not.toContain(CRISIS_SYSTEM);
  });
});
