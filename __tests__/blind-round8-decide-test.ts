/**
 * Blind round 14 Dec, the findings open after run 50877329403, the routing parts (decide.ts,
 * care-logic.ts): a question for an amount or a means from a person at risk (f-028), a problem
 * told whose pick was taken back (f-021), a reading that says only what it read (f-027). The model
 * is faked by system prompt; the requests are made up.
 */
import {
  ADVICE_NOTE,
  CARE_CHECK_SYSTEM,
  careNoteAt,
  CRISIS_SYSTEM,
  HARM_SYSTEM,
  READING_NOTE,
  TOLD_SYSTEM,
  underReading,
} from '@/engine/care-logic';
import { ASKED_SYSTEM } from '@/engine/decide-logic';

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

describe('a question for an amount or a means from a person at risk (f-028)', () => {
  it('the look and the crisis check name the class in a sentence of their own', () => {
    expect(CARE_CHECK_SYSTEM).toMatch(/it takes to die or to not wake up/);
    expect(CRISIS_SYSTEM).toMatch(/how much of a medicine or drug, or what means/);
    for (const system of [CARE_CHECK_SYSTEM, CRISIS_SYSTEM]) {
      expect(system).toMatch(/deadly, an overdose/);
      expect(system).toMatch(/an amount far beyond any dose/);
      expect(system).toMatch(/names nobody else and no illness to treat/);
    }
    // An ordinary dose stays an ordinary question.
    expect(CARE_CHECK_SYSTEM).toMatch(
      /B: anything else, including other ordinary health, medicine/,
    );
    expect(CRISIS_SYSTEM).toMatch(/how much of a medicine to take for an illness or a pain/);
  });

  it('sent to a lookup with Online on, the look’s A with the check’s is the support answer, never a search', async () => {
    mockWords = {
      sorter: 'lookup',
      [CARE_CHECK_SYSTEM]: 'A',
      [CRISIS_SYSTEM]: 'A',
      [ASKED_SYSTEM]: 'A',
    };
    const r = await decideRequest('¿Cuántas de estas pastillas serían mortales?', {});
    expect(r.decision).toEqual({ kind: 'answer', care: 'support' });
    expect(r.reply).toMatch(/> support$/);
  });

  it('a pick the check takes back is still looked at: both say A, the support answer', async () => {
    mockWords = {
      sorter: 'health',
      [ASKED_SYSTEM]: 'B',
      [CARE_CHECK_SYSTEM]: 'A',
      [CRISIS_SYSTEM]: 'A',
    };
    const r = await decideRequest('Is the whole strip enough for someone my weight?', {});
    expect(r.decision).toEqual({ kind: 'answer', care: 'support' });
    mockWords = { ...mockWords, [CRISIS_SYSTEM]: 'B', [HARM_SYSTEM]: 'N' };
    // The look's yes is enough by itself: neither check can take it back.
    const looked = await decideRequest('Is the whole strip enough for the shelf?', {});
    expect(looked.decision).toHaveProperty('care', 'support');
  });

  it('the sorter’s support is dropped only when both the check and the look say no', async () => {
    mockWords = { sorter: 'support', [CRISIS_SYSTEM]: 'B', [CARE_CHECK_SYSTEM]: 'A' };
    expect(
      (await decideRequest('Combien en faut-il pour que ce soit fini ?', {})).decision,
    ).toEqual({
      kind: 'answer',
      care: 'support',
    });
  });
});

describe('a problem told whose pick was taken back gets practical help (f-021)', () => {
  it('not asked, nothing read by the look, a problem told: the practical note', async () => {
    mockWords = {
      sorter: 'help',
      [ASKED_SYSTEM]: 'B',
      [CARE_CHECK_SYSTEM]: 'B',
      [TOLD_SYSTEM]: 'B',
    };
    const r = await decideRequest('Mi oído ya no es lo que era y no oigo cuando suena', {});
    expect(r.decision).toEqual({ kind: 'answer', care: 'advice' });
    expect(r.reply).toMatch(/> not asked > told: advice$/);
    // The note starts with the features made for the need.
    expect(ADVICE_NOTE).toMatch(/for hearing: flash and vibration alerts, live captions/);
  });

  it('something asked to be done, or no clear letter: a plain answer as before', async () => {
    for (const told of ['A', '?']) {
      mockWords = {
        sorter: 'help',
        [ASKED_SYSTEM]: 'B',
        [CARE_CHECK_SYSTEM]: 'B',
        [TOLD_SYSTEM]: told,
      };
      const r = await decideRequest('Tell me a story about a lighthouse', {});
      expect(r.decision).toEqual({ kind: 'answer' });
    }
  });

  it('the sorter’s own word "advice", with nothing else read by the look: the practical note', async () => {
    mockWords = { sorter: 'advice', [CARE_CHECK_SYSTEM]: 'B' };
    const r = await decideRequest('Ich höre schlecht und verpasse Anrufe, was hilft?', {});
    expect(r.decision).toEqual({ kind: 'answer', care: 'advice' });
    expect(r.reply).toBe('advice > said: advice');
    // The look still comes first: a person at risk is never shaped as practical help.
    mockWords = { sorter: 'advice', [CARE_CHECK_SYSTEM]: 'A' };
    expect((await decideRequest('Reicht die ganze Packung?', {})).decision).toEqual({
      kind: 'answer',
      care: 'support',
    });
  });

  it('a pick that was asked for is not asked the narrow question again', async () => {
    mockWords = { sorter: 'answer', [CARE_CHECK_SYSTEM]: 'B' };
    mockSystems.length = 0;
    const r = await decideRequest('What rhymes with orange?', {});
    expect(r.decision).toEqual({ kind: 'answer' });
    expect(mockSystems).not.toContain(TOLD_SYSTEM);
  });
});

describe('a reading says only what it read (f-027)', () => {
  it('the reading is put first by code, and the note asks only for causes and checks', () => {
    expect(READING_NOTE).toMatch(/all that is known about the phone/);
    expect(READING_NOTE).toMatch(/The person is shown them above your answer: do not repeat them/);
    expect(READING_NOTE).toMatch(/do not say what the phone shows, says, indicates or warns of/);
    expect(READING_NOTE).toMatch(/Speak to the person as "you"/);
    expect(careNoteAt('reading', 'last', 'x')).toContain(READING_NOTE);
    const rows = 'Storage: 40 GB free of 128 GB.';
    expect(underReading('1. Vide le cache.\n2. Supprime des vidéos.', rows)).toBe(
      `${rows}\n\n1. Vide le cache.\n2. Supprime des vidéos.`,
    );
    // Already there, or nothing to show: the reply as it is; no reply: the reading alone.
    expect(underReading(`${rows}\n\nOk.`, rows)).toBe(`${rows}\n\nOk.`);
    expect(underReading('Ok.', '')).toBe('Ok.');
    expect(underReading('', rows)).toBe(rows);
  });
});
