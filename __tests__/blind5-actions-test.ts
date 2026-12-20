/**
 * Blind round 14 Dec, fifth pass on actions and speed (f-002, f-005, f-014, f-016, f-024): a month
 * alone is a reminder's date, a week or month asked about on its first day is the stretch just
 * lived through, a move with no time it can read is asked before its card, advice whose sorter
 * reply named several tools is answered in words, and the side passes on the way to a first output
 * load their fixed prompts from disk. Every request here is made up, in several languages.
 */
import { decideRequest, cardAnswer, deletedKind } from '@/engine/decide';
import { splitRequest } from '@/engine/multi';
import {
  ASK_MOVE_TO,
  ASK_WHICH,
  askBeforeCall,
  guessedTarget,
  unclearMove,
} from '@/engine/clarify-logic';
import { cardLines, requestFor } from '@/engine/approval-logic';
import { repairArgs } from '@/engine/tools-logic';
import { parseWhen, splitWhen } from '@/memory/followup-logic';
import { parseTimeRange } from '@/memory/time-range';
import { healthSpan } from '@/integrations/health-logic';
import { Replay } from '../bench/llm/replay';

const mockSorter = jest.fn(async (..._a: unknown[]) => ({ text: 'answer' }));
const mockChecked = jest.fn(async (..._a: unknown[]) => ({ text: 'A' }));
const mockLooked = jest.fn(async (..._a: unknown[]) => ({ text: 'B' }));
const mockOther = jest.fn(async (..._a: unknown[]) => ({ text: '1' }));
jest.mock('@/engine/llm', () => ({
  askLlm: (...a: unknown[]) => {
    const system = (a[3] as { system?: string } | undefined)?.system ?? '';
    if (system.startsWith('You check the choice')) return mockChecked(...a);
    if (system.startsWith('You read one message')) return mockLooked(...a);
    // The split pass, the card's pass and the delete pass.
    if (/^(You do not answer|A card on a phone)/.test(system)) return mockOther(...a);
    return mockSorter(...a);
  },
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));

// Monday 7 Dec 2026, 11:00; Thursday 10 Dec 2026, 11:00; Friday 1 Jan 2027, 11:00.
const monday = new Date(2026, 11, 7, 11, 0);
const thursday = new Date(2026, 11, 10, 11, 0);
const newYear = new Date(2027, 0, 1, 11, 0);
const at = (y: number, m: number, d: number, h = 0) => new Date(y, m, d, h).getTime();

describe('a week or a month asked about on its first day (f-016)', () => {
  it('this week on a Monday is the last seven days, not today from midnight', () => {
    const r = parseTimeRange('give me a summary of this week', monday)!;
    expect(r.from).toBe(at(2026, 11, 0));
    expect(r.label).toBe('the last 7 days');
  });
  it('later in the week it starts on Monday, as before', () => {
    expect(parseTimeRange('what happened this week', thursday)!.from).toBe(at(2026, 11, 7));
  });
  it('this month on the 1st is the last month up to now', () => {
    const r = parseTimeRange('recap this month for me', newYear)!;
    expect(r.from).toBe(at(2026, 11, 1));
    expect(parseTimeRange('recap this month', thursday)!.from).toBe(at(2026, 11, 1));
  });
  it('a recap’s span is repaired to it whatever the model wrote', () => {
    const args = repairArgs(
      'recap',
      'what did I get up to this week?',
      { from: at(2026, 11, 7), to: monday.getTime() },
      monday,
    );
    expect(args.from).toBe(at(2026, 11, 0));
  });
  it('a health read of this week on a Monday covers seven days', () => {
    expect(healthSpan('this week', monday)).toMatchObject({
      from: at(2026, 11, 0),
      label: 'the last 7 days',
    });
    expect(healthSpan('this week', thursday).from).toBe(at(2026, 11, 7));
  });
});

describe('a reminder for a month with no day (f-024)', () => {
  it('the time reader reads a month alone as its first day, the next time it comes', () => {
    expect(parseWhen('in October', thursday)).toEqual({
      at: at(2027, 9, 1, 9),
      allDay: true,
    });
    expect(new Date(parseWhen('February', thursday)!.at).getFullYear()).toBe(2027);
    expect(new Date(parseWhen('in May', thursday)!.at).getMonth()).toBe(4);
    expect(new Date(parseWhen('September 2028', thursday)!.at).getFullYear()).toBe(2028);
    expect(new Date(parseWhen('in March at 6pm', thursday)!.at).getHours()).toBe(18);
  });
  it('May as the verb is no date', () => {
    expect(parseWhen('you may want to check', thursday)).toBeNull();
    expect(parseWhen('May I ask something', thursday)).toBeNull();
  });
  it('a date with its day still reads as before', () => {
    expect(parseWhen('3rd of April', thursday)!.at).toBe(at(2027, 3, 3, 9));
  });
  it('the month is the request’s time words, not the reminder’s text', () => {
    expect(splitWhen('remind me in August to renew the car tax')).toMatchObject({
      whenText: 'in August',
    });
  });
  it('time words left out of when are taken from the request, and the card has its date', () => {
    const q = 'Remind me in October to book the boiler service';
    const args = repairArgs(
      'reminder',
      q,
      { what: 'book the boiler service in October' },
      thursday,
    );
    expect(args.when).toBe('in October');
    const card = cardLines(requestFor('reminder', args, {}, undefined, thursday)).join('\n');
    expect(card).toMatch(/October/);
  });
  it('a clock time the request names wins over time words that lost it', () => {
    const q = 'remind me at 7 tonight to call the vet';
    const args = repairArgs('reminder', q, { what: 'call the vet', when: 'tonight' }, thursday);
    expect(new Date(parseWhen(String(args.when), thursday)!.at).getHours()).toBe(19);
    // Words that read to the same moment stand as written.
    const same = { what: 'call the vet', when: '7pm' };
    expect(repairArgs('reminder', q, same, thursday)).toEqual(same);
  });
  it('a reminder with no time words stays a to-do, and a time the model wrote stands', () => {
    const a = { what: 'reply to the note from a friend' };
    expect(
      repairArgs('reminder', 'remind me to reply to the note from a friend', a, thursday),
    ).toEqual(a);
    const b = { what: 'water the plants', when: 'tomorrow at 8' };
    expect(
      repairArgs('reminder', 'remind me tomorrow at 8 to water the plants', b, thursday),
    ).toEqual(b);
  });
});

describe('a move whose target or time is not clear is asked before its card (f-002)', () => {
  const chat = { chatEmpty: false, chat: 'Dentist on Friday at 10\n', now: thursday };
  it('no new time it can read, and nothing else changes: when to, before any card', () => {
    expect(unclearMove('move_event', { event: 'dentist', to: 'a bit later' }, thursday)).toBe(
      ASK_MOVE_TO,
    );
    expect(unclearMove('move_event', { event: 'dentist' }, thursday)).toBe(ASK_MOVE_TO);
    expect(
      askBeforeCall('move_event', { event: 'dentist' }, 'shift the dentist please', chat),
    ).toEqual({ ask: ASK_MOVE_TO });
  });
  it('a time it reads, a new name or a new place: no question', () => {
    expect(
      unclearMove('move_event', { event: 'dentist', to: 'Monday at 4pm' }, thursday),
    ).toBeNull();
    expect(unclearMove('move_event', { event: 'dentist', title: 'Check-up' }, thursday)).toBeNull();
    expect(unclearMove('alarm', {}, thursday)).toBeNull();
    expect(
      askBeforeCall(
        'move_event',
        { event: 'dentist', to: 'Monday at 4pm' },
        'move the dentist to Monday at 4pm',
        chat,
      ),
    ).toBeNull();
  });
  it('a target that is only pointing words, with a time or without, is asked which', () => {
    expect(
      guessedTarget('move_event', { event: 'that one on Friday' }, 'move that one on Friday', ''),
    ).toBe(ASK_WHICH);
    expect(guessedTarget('move_event', { event: 'the thing' }, 'verschieb das Ding', '')).toBe(
      ASK_WHICH,
    );
  });
});

describe('advice whose sorter reply named several things (f-005)', () => {
  beforeEach(() => {
    mockSorter.mockReset();
    mockChecked.mockReset();
    mockLooked.mockReset();
    mockLooked.mockResolvedValue({ text: 'B' });
  });
  it('is answered in words when the check says it asks for none of them', async () => {
    mockSorter.mockResolvedValueOnce({ text: 'location, navigate' });
    mockChecked.mockResolvedValueOnce({ text: 'B' }).mockResolvedValueOnce({ text: 'B' });
    const r = await decideRequest(
      'Je me suis perdu en randonnée et je n’ai plus de réseau, que dois-je faire ?',
    );
    expect(r.several).toBe(false);
    expect(r.decision.kind).toBe('answer');
    expect(r.reply).toMatch(/not asked/);
    // The check read the whole message with the first thing named.
    expect(String(mockChecked.mock.calls[0][0])).toMatch(/randonnée/);
    expect(String(mockChecked.mock.calls[0][0])).toMatch(/location/);
    expect(String(mockChecked.mock.calls[1][0])).toMatch(/navigate/);
  });
  it('one thing named that is asked for keeps the request in parts', async () => {
    mockSorter.mockResolvedValueOnce({ text: 'media, weather' });
    mockChecked.mockResolvedValueOnce({ text: 'B' }).mockResolvedValueOnce({ text: 'A' });
    const r = await decideRequest('Pausa la música y dime qué tiempo hará mañana');
    expect(r.several).toBe(true);
    expect(mockChecked).toHaveBeenCalledTimes(2);
  });
  it('a real request for several things is still split', async () => {
    mockSorter.mockResolvedValueOnce({ text: 'alarm, message' });
    mockChecked.mockResolvedValueOnce({ text: 'A' });
    const r = await decideRequest('Stell einen Wecker auf 6 und schreib Jana, dass ich spät komme');
    expect(r.several).toBe(true);
  });
  it('a part of a split request is not checked again', async () => {
    mockSorter.mockResolvedValueOnce({ text: 'timer, alarm' });
    const r = await decideRequest('set a timer for 5 minutes', { part: true });
    expect(mockChecked).not.toHaveBeenCalled();
    expect(r.several).toBe(true);
  });
});

describe('side passes on the way to a first output load their fixed prompts from disk (f-014)', () => {
  const opts = () => mockOther.mock.calls.at(-1)?.[3] as { diskSystem?: boolean; system?: string };
  it('the split pass, the card’s pass and the delete pass', async () => {
    mockOther.mockResolvedValue({ text: '1' });
    await splitRequest('turn on the torch and call Ana');
    expect(opts()).toMatchObject({ diskSystem: true });
    await cardAnswer('ja bitte', {
      text: 'Delete 1 reminder?',
      question: 'x',
      yes: 'Delete',
      no: 'Cancel',
    });
    expect(opts()).toMatchObject({ diskSystem: true });
    await deletedKind('borra mi recordatorio de la farmacia');
    expect(opts()).toMatchObject({ diskSystem: true });
  });
});

describe('the blind runner times the wait before the first output (f-014)', () => {
  it('passes before the answer whole, the answer to its first token', () => {
    const rp = new Replay('/nonexistent-bench-dir-for-test');
    Object.assign(rp.times, {
      'c#0': { secs: 1, prefill: 0, decode: 0 },
      'c#1': { secs: 0.5, prefill: 0, decode: 0 },
      'c#2': { secs: 12, prefill: 0, decode: 0, ttft: 0.8 },
    });
    const ask = rp.ask('c');
    void ask('a', '', 1);
    void ask('b', '', 1);
    void ask('c', '', 1);
    expect(rp.firstOutput('c', 0, 2, true)).toBe(2.3);
    // A card or a question back: every pass of the turn.
    expect(rp.firstOutput('c', 0, rp.calls('c'), false)).toBe(13.5);
  });
});
