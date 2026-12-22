/**
 * Blind round 14 Dec, fourth pass (fix/blind4-replies): f-003, f-004, f-005, f-006, f-013, f-018,
 * f-020, f-021, still open in confirm run 49591936443 after #557 and #558. Classes, each on
 * made-up inputs: the advice note answers the question first and names a cause only when
 * something went wrong; a French message the reader was not sure of; the pick check's worked
 * cases show the lines the check really reads; a list typed on one line with commas; the warning
 * for a read of the phone's own state.
 */
import { ADVICE_NOTE, PERSONAL_NOTE, WARN_NOTE } from '@/engine/care-logic';
import { ASKED_SYSTEM, pickedLine } from '@/engine/decide-logic';
import { detectLanguage } from '@/engine/language-logic';
import { isLongInput, listItems, longInputLine } from '@/engine/long-input';
import { answerNotes } from '@/engine/answer-tail';
import { languageLine, questionLanguage } from '@/engine/written-language';

jest.mock('@/engine/settings', () => ({
  getSettings: () => ({ askBeforeApps: true, offTheRecord: false, alwaysAllowReads: [] }),
  updateSettings: () => {},
  setSettingsChangeHook: () => {},
}));
jest.mock('@/integrations/prefs', () => ({ setSwitchHook: () => {} }));

const mockAsk = jest.fn(async (..._a: unknown[]) => ({ text: 'answer' }));
const mockChecked = jest.fn(async (..._a: unknown[]) => ({ text: 'A' }));
const mockLooked = jest.fn(async (..._a: unknown[]) => ({ text: 'B' }));
jest.mock('@/engine/llm', () => ({
  askLlm: (...a: unknown[]) =>
    (a[3] as { system?: string } | undefined)?.system?.startsWith('You check the choice')
      ? mockChecked(...a)
      : (a[3] as { system?: string } | undefined)?.system?.startsWith('You read one message')
        ? mockLooked(...a)
        : mockAsk(...a),
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));

/* eslint-disable @typescript-eslint/no-require-imports */
const { decideRequest } = require('@/engine/decide') as typeof import('@/engine/decide');
/* eslint-enable @typescript-eslint/no-require-imports */

describe('the advice note (f-020, f-003)', () => {
  it("answers in the question's own terms; why something broke only for a breakdown", () => {
    expect(ADVICE_NOTE).toMatch(/^This asks for practical help\. Answer what was asked directly/);
    expect(ADVICE_NOTE).toMatch(/only for something broken, why it broke comes first/);
    // The words the replies turned into a troubleshooting template are gone.
    expect(ADVICE_NOTE).not.toMatch(/most likely cause/);
    // No "if" sentence for the model to write out.
    expect(ADVICE_NOTE).not.toMatch(/\bIf\b/);
  });
  it('still asks for steps, and numbers only when given or sure (the worked example: blind6-test)', () => {
    expect(ADVICE_NOTE).toMatch(/numbered steps or options/);
    expect(ADVICE_NOTE).toMatch(/only when they gave it or you are sure of it/);
  });
});

describe('a danger (f-006)', () => {
  it('no line of its own: written out of context it was answered ("no false premise here")', () => {
    expect(answerNotes('Why do bats see so badly?')).toBe('');
  });
  it('the warning lists the signs and says when to stop, and is not cut short', () => {
    expect(WARN_NOTE).toMatch(/whether it is a real risk and why, then a short list of the signs/);
    expect(WARN_NOTE).not.toMatch(/answer briefly/);
  });
});

describe('the reader for Latin-script messages (f-004)', () => {
  // Made up. Before: the first three were not sure (English), the fourth was Italian.
  it.each([
    "Comment je peux vider l'historique de mon navigateur ?",
    "J'ai perdu mes clés, tu peux m'aider à réfléchir où chercher",
    "Peux-tu m'expliquer comment marche l'épargne ?",
    "Dis-moi d'acheter du pain ce soir s'il te plaît",
  ])('reads %s as French, sure', (q) => {
    expect(detectLanguage(q)).toEqual({ code: 'fr', confident: true });
    expect(questionLanguage(q)).toBe('French');
    expect(languageLine(q)).toMatch(/write the whole answer in French/);
  });
  it('reads Spanish with its opening marks', () => {
    expect(detectLanguage('¿Cómo puedo cambiar el fondo de pantalla?').code).toBe('es');
  });
  it.each([
    "I don't know why it's so slow, can't you help?",
    "What's the quickest way to defrost bread?",
    "I'd like to know if it's fine to leave it plugged in",
    'Remind me to ring my son at 6',
  ])('leaves English as English: %s', (q) => {
    expect(questionLanguage(q)).toBeNull();
  });
});

describe('the pick check reads the lines it was shown (f-005, f-021)', () => {
  it("each worked case's Chosen line is the one the check writes for that tool", () => {
    const chosen = [...ASKED_SYSTEM.matchAll(/^Chosen: (\w+): (.*)$/gm)];
    expect(chosen.length).toBeGreaterThan(5);
    for (const [, tool, line] of chosen) {
      const d = tool === 'lookup' ? ({ kind: 'lookup' } as const) : ({ kind: 'do', tool } as const);
      expect(`${tool}: ${line}`).toBe(pickedLine(d));
    }
  });
});

describe('a list typed on one line (f-013)', () => {
  const list =
    'This week: the boiler service on Monday, renew the passport, collect the dry cleaning, ' +
    'parents evening Tuesday 7pm, buy stamps, the dog to the vet Thursday, pay the window ' +
    'cleaner, pick up the prescription, book the MOT, send the gas reading, Sam’s party on Saturday afternoon. ' +
    'Which of these will I forget?';
  it('counts the parts between commas when they are short, and the answer is told no count', () => {
    expect(listItems(list)).toBe(11);
    expect(isLongInput(list)).toBe(true);
    // No count is told any more: the answer ended in a wrong one (blind-round8-test.ts).
    expect(longInputLine(list)).not.toMatch(/It holds|how many more/);
    expect(longInputLine(list)).toMatch(/Do not count the items/);
  });
  it('leaves a sentence with a few long clauses alone', () => {
    const prose =
      'When I came home from work yesterday evening the kitchen light would not switch on, ' +
      'although the rest of the house was fine and the fuse box showed nothing tripped, and I ' +
      'would like to know what to check before calling somebody out to look at it properly.';
    expect(isLongInput(prose)).toBe(false);
  });
});

describe('a read of the phone or the body gets the warning look (f-006)', () => {
  it('a safety question sent to the phone read carries the warning', async () => {
    mockAsk.mockClear();
    mockLooked.mockClear();
    mockAsk.mockResolvedValueOnce({ text: 'phone_info' });
    mockChecked.mockResolvedValueOnce({ text: 'A' });
    mockLooked.mockResolvedValueOnce({ text: 'D' });
    const r = await decideRequest('My tablet swells a little at the back, is that ok?');
    expect(r.decision).toEqual({ kind: 'do', tool: 'phone_info', care: 'warn' });
    expect(r.reply).toMatch(/> warn$/);
  });
  it('an ordinary read keeps its pick with the plain reading note (f-026), and a tool that acts keeps its pick when the look finds nothing', async () => {
    mockAsk.mockResolvedValueOnce({ text: 'phone_info' });
    mockChecked.mockResolvedValueOnce({ text: 'A' });
    mockLooked.mockResolvedValueOnce({ text: 'B' });
    expect((await decideRequest('How full is my storage?')).decision).toEqual({
      kind: 'do',
      tool: 'phone_info',
      care: 'reading_only',
    });
    mockLooked.mockClear();
    mockAsk.mockResolvedValueOnce({ text: 'timer' });
    mockChecked.mockResolvedValueOnce({ text: 'A' });
    mockLooked.mockResolvedValueOnce({ text: 'B' });
    expect((await decideRequest('Set a timer for five minutes')).decision).toEqual({
      kind: 'do',
      tool: 'timer',
    });
  });
});

describe('the personal note (f-021)', () => {
  it('gives ideas asked for in full, and offers the calendar only for a fact to find', () => {
    expect(PERSONAL_NOTE).toMatch(/asks for ideas, advice or help .* give it in full/);
    expect(PERSONAL_NOTE).toMatch(/asks for a fact of theirs .* calendar and contacts/);
  });
});
