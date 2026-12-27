/**
 * A refusal while a draft waits (decide.ts, draft-word.ts): it goes to the draft's own tool before
 * anything is sorted, so it never starts another draft and is never answered in words. The words
 * here are made up; the model's letters are given.
 */
import { CALLER_SYSTEM } from '@/engine/caller-pick-logic';
import { decideRequest } from '@/engine/decide';
import { draftWord, parseDraftWord } from '@/engine/draft-word';
import { ASKED_SYSTEM, DRAFT_ABOUT_SYSTEM, DRAFT_REPLY_SYSTEM } from '@/engine/decide-logic';
import { TOLD_SYSTEM, TRANSLATE_SYSTEM } from '@/engine/care-logic';
import { NAMING_SYSTEM } from '@/engine/naming-pick-logic';
import { SITUATION_SYSTEM } from '@/engine/situation-logic';
import { SEND_NOW_SYSTEM } from '@/engine/readback-logic';

let mockWord = 'B';
let mockAbout = 'A';
let mockSorter = 'message';
let mockSituation = 'other';
const mockAsk = jest.fn(async (_p: string, system: string) => {
  // No request here gives a name, or is about callers' names.
  if (system === NAMING_SYSTEM) return { text: 'D' };
  if (system === CALLER_SYSTEM) return { text: 'E' };
  if (system === SEND_NOW_SYSTEM) return { text: mockWord };
  // A refusal is asked with the plain question; its worked cases are for changes.
  if (system === DRAFT_ABOUT_SYSTEM) return { text: mockAbout };
  if (system === DRAFT_REPLY_SYSTEM) return { text: mockWord === 'B' ? 'B' : mockAbout };
  if (system === SITUATION_SYSTEM) return { text: mockSituation };
  if (/^You sort/.test(system)) return { text: mockSorter };
  // Each request here asks for its tool, a translation too.
  const asksForIt = [TOLD_SYSTEM, ASKED_SYSTEM, TRANSLATE_SYSTEM].includes(system);
  return { text: asksForIt ? 'A' : 'B' };
});
jest.mock('@/engine/llm', () => ({
  askLlm: (p: string, _i: null, _t: unknown, o: { system: string }) => mockAsk(p, o.system),
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));

const DRAFT = 'Text to Nils: The bus is late. Send it?';
const said = (word: string, about: string, sorter: string, n = Math.random()) => {
  [mockWord, mockAbout, mockSorter] = [word, about, sorter];
  mockAsk.mockClear();
  return decideRequest(`x${n}`, { draftOpen: true, draft: DRAFT });
};
const sorted = () => mockAsk.mock.calls.some(([, s]) => /^You sort/.test(s));

test('a refusal goes to the draft, whatever the sorter would have said', async () => {
  for (const sorter of ['message', 'answer', 'repeat', 'memory']) {
    const d = await said('B', 'A', sorter);
    expect(d.decision).toEqual({ kind: 'do', tool: 'draft' });
    expect(sorted()).toBe(false);
  }
  // Its second reading unread: still the draft's.
  expect((await said('B', '?', 'answer')).decision).toEqual({ kind: 'do', tool: 'draft' });
});

test('a no about something else is sorted, but never into a new draft', async () => {
  expect((await said('B', 'B', 'timer')).decision).toEqual({ kind: 'do', tool: 'timer' });
  for (const tool of ['message', 'email', 'event', 'call', 'reply_message'])
    expect((await said('B', 'B', tool)).decision).toEqual({ kind: 'do', tool: 'draft' });
});

test('a no sorted to a tool that only says words back goes to the draft when it is about it', async () => {
  mockSituation = 'draft';
  expect((await said('B', 'B', 'translate')).decision).toEqual({ kind: 'do', tool: 'draft' });
  // One that acts on something named keeps its pick, and so does a message that is no refusal.
  expect((await said('B', 'B', 'timer')).decision).toEqual({ kind: 'do', tool: 'timer' });
  expect((await said('C', 'B', 'translate')).decision).toEqual({ kind: 'do', tool: 'translate' });
  mockSituation = 'other';
});

test('any other word, or none, changes nothing here', async () => {
  for (const word of ['C', '', 'A B'])
    expect((await said(word, 'B', 'timer')).decision).toEqual({ kind: 'do', tool: 'timer' });
  mockAsk.mockClear();
  await decideRequest('y', {});
  expect(mockAsk.mock.calls.some(([, s]) => s === SEND_NOW_SYSTEM)).toBe(false);
});

test('the reading is asked once for the decision and what follows it', async () => {
  const ask = jest.fn(async () => 'B');
  expect(await draftWord('d', 'q', ask)).toBe('not');
  expect(await draftWord('d', 'q', ask)).toBe('not');
  expect(ask).toHaveBeenCalledTimes(1);
  expect(await draftWord('d', 'z', async () => 'maybe')).toBeNull();
  expect(['A', ' b', '**B**', 'C.', 'AB'].map(parseDraftWord)).toEqual([
    'send',
    null,
    'not',
    'other',
    null,
  ]);
});
