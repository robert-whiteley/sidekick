/**
 * A card that has closed never takes a new request (closed-card.ts, decide.ts); a "cancel that" with
 * nothing to cancel offers nothing (tools.ts); a short answer goes with the reply to it
 * (answer-tail.ts). Pixel 5, 27 Dec. The words are made up.
 */
import { repliedLine } from '@/engine/answer-tail';
import { decideRequest } from '@/engine/decide';
import { CARD_SYSTEM, goneCardMayTake } from '@/engine/decide-logic';
import {
  changedCall,
  closedReading,
  keepsNothing,
  ownAfterAll,
  undoesClosed,
} from '@/engine/closed-card';

let mockCard = 'A';
let mockSorter = 'alarm';
const mockAsk = jest.fn(async (prompt: string, system: string) => {
  if (system.startsWith('A card on a phone waits')) return { text: mockCard };
  if (system.startsWith('You check the choice')) return { text: 'A' };
  if (/^You (sort|are)/.test(system)) return { text: mockSorter };
  return { text: 'B' };
});
jest.mock('@/engine/llm', () => ({
  askLlm: (p: string, _i: null, _t: unknown, o: { system: string }) => mockAsk(p, o.system),
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));

const card = { text: 'Set an alarm\ntime: 07:00', question: 'q', yes: 'OK', no: 'Cancel', tapOnly: true }; // prettier-ignore
const pick = async (q: string, gone: boolean, letter: string, sorter: string) => {
  mockCard = letter;
  mockSorter = sorter;
  mockAsk.mockClear();
  return (await decideRequest(q, { card: { ...card, gone } })).decision;
};
const cardAsked = () => mockAsk.mock.calls.some(([, s]) => s === CARD_SYSTEM);

describe('a card that has closed', () => {
  test.each(['Ring um 7', 'réveil à 7 h', '７時に鳴らして'])(
    'takes no message with a time in it, whatever the card’s pass says (%s)',
    async (q) => {
      for (const letter of ['A', 'B'])
        expect(await pick(q, true, letter, 'alarm')).toMatchObject({ tool: 'alarm' });
      expect(cardAsked()).toBe(false);
    },
  );
  test('a yes that asks for something is that request; one that does not is told so', async () => {
    expect(await pick('ring a taxi', true, 'A', 'ride')).toMatchObject({ tool: 'ride' });
    const yes = { tool: 'card', args: { do: 'yes' } };
    expect(await pick('jawohl', true, 'A', 'answer')).toMatchObject(yes);
    expect(await pick('jawohl', true, 'A', 'translate')).toMatchObject(yes);
  });
  test('can still be given up', async () => {
    expect(await pick('lass es', true, 'B', 'alarm')).toMatchObject({ args: { do: 'no' } });
  });
  test('one still up is read as before', async () => {
    expect(await pick('jawohl', false, 'A', 'ride')).toMatchObject({ args: { do: 'yes' } });
  });
  test('a number or a time is never a bare yes or no', () => {
    const now = new Date(2026, 10, 28, 10, 0);
    expect(['8', 'um 9', '８時', 'morgen'].map((q) => goneCardMayTake(q, now))).toEqual([false, false, false, false]); // prettier-ignore
    expect(['jawohl', 'lass es', 'やめて'].every((q) => goneCardMayTake(q, now))).toBe(true);
  });
});

describe('whose the message is, once it is said to be about the closed card', () => {
  const call = { tool: 'alarm', args: { time: '07:00', label: 'gym' }, question: 'q' };
  const c = { text: 'x', how: 'cancelled' as const, call };
  const no = jest.fn(async () => true);
  const o = { pick: 'answer', read: false, bare: false, refuses: no };
  test('the sorter’s own pick of the card’s tool: a request of its own', async () => {
    expect(await closedReading(c, { ...o, pick: 'alarm' })).toBe('own');
    expect(await closedReading(c, o)).toBe('change');
    expect(no).not.toHaveBeenCalled();
  });
  test('the card given up after its Cancel was tapped', async () => {
    expect(await closedReading(c, { ...o, pick: 'alarm', bare: true })).toBe('refused');
    // Read already with the message that closed it.
    expect(await closedReading(c, { ...o, bare: true, read: true })).toBe('change');
  });
  test('a draft’s card is changed as before', async () => {
    expect(await closedReading({ text: 'x', how: 'cancelled', draft: 'd' }, { ...o, pick: 'event' })).toBe('change'); // prettier-ignore
  });
  test('a new time on a card that cancelled an alarm is one to set', () => {
    const cancel = { tool: 'alarm', args: { do: 'cancel', time: '07:00' }, question: 'q' };
    expect(changedCall(cancel, { time: '08:00' })).toEqual({ time: '08:00' });
    expect(changedCall(cancel, { do: 'cancel', time: '08:00' })).toEqual({ do: 'cancel', time: '08:00' }); // prettier-ignore
    expect(changedCall(call, { time: '08:00' })).toEqual({ time: '08:00', label: 'gym' });
  });
  test('taking back what was never set, and a change that keeps nothing, are seen', () => {
    expect(undoesClosed(call, { ...call.args, do: 'cancel' })).toBe(true);
    expect(undoesClosed(call, { ...call.args, time: '08:00' })).toBe(false);
    const r = { args: { what: 'x', when: 'tomorrow' } };
    expect(keepsNothing(r, { what: 'y', when: '7:00' })).toBe(true);
    expect(keepsNothing(r, { what: 'x', when: '7:00' })).toBe(false);
    // Another thing to set, and nothing read as a change: never "nothing left to change".
    const c = { ...r, tool: 'reminder', question: 'q' };
    expect(ownAfterAll(c, null, 'event')).toBe(true);
    expect(ownAfterAll(c, { when: '7:00' }, 'event')).toBe(false);
    expect(ownAfterAll(c, { what: 'y', when: '7:00' }, 'alarm')).toBe(true);
    expect(ownAfterAll(c, { when: '7:00' }, 'alarm')).toBe(false);
    expect(ownAfterAll(c, { unsure: 'when' }, 'event')).toBe(false);
    expect(ownAfterAll(c, null, 'reminder')).toBe(false);
    expect(ownAfterAll(c, null, 'calculate')).toBe(false);
  });
});

test('a short answer is said again beside the reply to it, a long one is not', () => {
  expect(repliedLine('The Volga\nis longest.')).toBe('Your last answer: "The Volga is longest."\n');
  expect(repliedLine('x'.repeat(400))).toBe('');
  expect(repliedLine(' ')).toBe('');
});
