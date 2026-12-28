/**
 * Blind round 14 Dec, seventh pass (f-002, f-005, f-013, f-021, f-024, f-026): what each pass sees
 * and how the model's output is checked against the request, on classes, not phrasings. A
 * message that names several tools, or is sent to a tool that acts, is answered in words only when
 * the model reads it as asking the phone to do nothing and the look finds help, a danger or a risk; a read asked for plainly gets the plain reading note, and a look's practical
 * help beside a read is settled by one narrow question; a list of commitments is told by the days
 * and times it names; a reminder that names several days is asked again for its own; a move's
 * target with a made-up word is asked which. Every request here is made up, in several languages;
 * none comes from a round's cases.
 */
import { ACTING_TOOLS, decideRequest } from '@/engine/decide';
import {
  careNoteAt,
  parseTold,
  parseTrouble,
  READING_ONLY_NOTE,
  shapesOnly,
  TOLD_SYSTEM,
  TROUBLE_SYSTEM,
  troublePrompt,
} from '@/engine/care-logic';
import {
  ASK_REMIND_WHEN,
  ASK_WHICH,
  askBeforeCall,
  DAY_NOT_CHOSEN,
  dayNotChosen,
  guessedTarget,
} from '@/engine/clarify-logic';
import { fillCall } from '@/engine/fill-call';
import {
  isListInput,
  isLongInput,
  LIST_MOMENTS,
  listItems,
  longInputLine,
  momentsNamed,
} from '@/engine/long-input';
import { namedDays } from '@/memory/followup-logic';

const mockSorter = jest.fn(async (..._a: unknown[]) => ({ text: 'answer' }));
const mockChecked = jest.fn(async (..._a: unknown[]) => ({ text: 'A' }));
const mockLooked = jest.fn(async (..._a: unknown[]) => ({ text: 'B' }));
const mockTrouble = jest.fn(async (..._a: unknown[]) => ({ text: 'A' }));
const mockTold = jest.fn(async (..._a: unknown[]) => ({ text: 'A' }));
jest.mock('@/engine/llm', () => ({
  askLlm: (...a: unknown[]) => {
    const system = (a[3] as { system?: string } | undefined)?.system ?? '';
    // What the message tells Sidekick to do (act-logic.ts), before an answer in words: nothing.
    if (system.includes('A: it tells the assistant to forget'))
      return Promise.resolve({ text: 'N' });
    if (system.startsWith('You check the choice')) return mockChecked(...a);
    if (system.startsWith('You read one message')) return mockLooked(...a);
    if (system.startsWith('You sort one message')) return mockTrouble(...a);
    if (system.startsWith('You tell whether')) return mockTold(...a);
    return mockSorter(...a);
  },
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));

beforeEach(() => {
  mockSorter.mockReset().mockResolvedValue({ text: 'answer' });
  mockChecked.mockReset().mockResolvedValue({ text: 'A' });
  mockLooked.mockReset().mockResolvedValue({ text: 'B' });
  mockTrouble.mockReset().mockResolvedValue({ text: 'A' });
  mockTold.mockReset().mockResolvedValue({ text: 'A' });
});

// Monday 14 Dec 2026, 10:00.
const now = new Date(2026, 11, 14, 10, 0);

describe('advice that names several tools is one answer when nothing is asked to be done (f-005)', () => {
  it('nothing to do and practical help: one message answered in words with its note, no check, no split', async () => {
    mockSorter.mockResolvedValue({ text: 'location, navigate' });
    mockTold.mockResolvedValue({ text: 'B' });
    mockLooked.mockResolvedValue({ text: 'E' });
    const r = await decideRequest(
      'Mi bici se ha pinchado en un camino de montaña y casi no tengo cobertura, ¿qué hago?',
    );
    expect(r.several).toBe(false);
    expect(r.decision).toEqual({ kind: 'answer', care: 'advice' });
    expect(r.reply).toMatch(/one: advice/);
    expect(mockChecked).not.toHaveBeenCalled();
  });
  it('a danger told with several tools and nothing to do gets the warning in words', async () => {
    mockSorter.mockResolvedValue({ text: 'call, navigate' });
    mockTold.mockResolvedValue({ text: 'B' });
    mockLooked.mockResolvedValue({ text: 'D' });
    const r = await decideRequest(
      'The smoke alarm keeps chirping and the wall socket by the heater is warm, who do I ring?',
    );
    expect(r.decision).toEqual({ kind: 'answer', care: 'warn' });
  });
  it('several commands are never one answer by the look alone: its practical help is not asked first', async () => {
    mockSorter.mockResolvedValue({ text: 'alarm, timer' });
    mockLooked.mockResolvedValue({ text: 'E' });
    const r = await decideRequest('Stell einen Wecker für 6 Uhr und einen Timer für 10 Minuten');
    expect(r.several).toBe(true);
    expect(mockTold).toHaveBeenCalledTimes(1);
    expect(mockLooked).not.toHaveBeenCalled();
    // Something asked to be done: split with no check of each thing named.
    expect(mockChecked).not.toHaveBeenCalled();
  });
  it('nothing to do but the look finds nothing: checked and split as before', async () => {
    mockSorter.mockResolvedValue({ text: 'alarm, timer' });
    mockTold.mockResolvedValue({ text: 'B' });
    const r = await decideRequest('Alarm at 7, and a timer for the eggs');
    expect(r.several).toBe(true);
  });
  it('a check with no clear letter is no yes: the next thing named is checked', async () => {
    mockSorter.mockResolvedValue({ text: 'alarm, timer' });
    mockTold.mockResolvedValue({ text: '?' });
    mockChecked.mockResolvedValueOnce({ text: '?' }).mockResolvedValueOnce({ text: 'B' });
    const r = await decideRequest('I oversleep every week and burn the rice, any tricks?');
    expect(mockChecked).toHaveBeenCalledTimes(2);
    expect(r.several).toBe(false);
    expect(r.decision.kind).toBe('answer');
  });
  it('every check unread: split as before', async () => {
    mockSorter.mockResolvedValue({ text: 'alarm, timer' });
    mockChecked.mockResolvedValue({ text: '?' });
    const r = await decideRequest('Alarm at 7, and a timer for the eggs');
    expect(r.several).toBe(true);
  });
});

describe('a tool that acts gives way to help only when nothing is asked to be done (f-021, f-005)', () => {
  it('a worry with a settings pick is answered with practical help', async () => {
    mockSorter.mockResolvedValue({ text: 'phone_setting' });
    mockTold.mockResolvedValue({ text: 'B' });
    mockLooked.mockResolvedValue({ text: 'E' });
    const r = await decideRequest(
      'Depuis ma cataracte je ne lis plus rien sur l’écran, comment font les autres ?',
    );
    expect(r.decision).toEqual({ kind: 'answer', care: 'advice' });
    expect(r.reply).toMatch(/told: advice/);
  });
  it('a plain command keeps its card whatever the look says, and the look is not asked', async () => {
    mockSorter.mockResolvedValue({ text: 'timer' });
    mockLooked.mockResolvedValue({ text: 'E' });
    const r = await decideRequest('Set a timer for ten minutes');
    expect(r.decision).toEqual({ kind: 'do', tool: 'timer' });
    expect(mockTold).toHaveBeenCalledTimes(1);
    expect(mockLooked).not.toHaveBeenCalled();
  });
  it('a command to a tool with nothing it cannot do takes the narrow question alone, no pick check', async () => {
    mockSorter.mockResolvedValue({ text: 'alarm' });
    mockChecked.mockResolvedValue({ text: 'B' });
    const r = await decideRequest('Weck mich morgen um halb sieben');
    expect(r.decision).toEqual({ kind: 'do', tool: 'alarm' });
    expect(mockTold).toHaveBeenCalledTimes(1);
    expect(mockChecked).not.toHaveBeenCalled();
    expect(mockLooked).not.toHaveBeenCalled();
  });
  it('a tool whose line says what it cannot do is still checked after the narrow question', async () => {
    mockSorter.mockResolvedValue({ text: 'timer' });
    mockChecked.mockResolvedValue({ text: 'C' });
    const r = await decideRequest('Quando suona la mia sveglia di domani?');
    expect(mockTold).toHaveBeenCalledTimes(1);
    expect(mockChecked).toHaveBeenCalled();
    expect(r.decision).not.toEqual({ kind: 'do', tool: 'timer' });
  });
  it('help found for a message that asks nothing: answered in words with no pick check', async () => {
    mockSorter.mockResolvedValue({ text: 'reminder' });
    mockTold.mockResolvedValue({ text: 'B' });
    mockLooked.mockResolvedValue({ text: 'E' });
    const r = await decideRequest('Ik vergeet steeds mijn medicijnen, hoe doen anderen dat?');
    expect(r.decision).toEqual({ kind: 'answer', care: 'advice' });
    expect(mockChecked).not.toHaveBeenCalled();
  });
  it('nothing to do and no help found: the pick check judges the card', async () => {
    mockSorter.mockResolvedValue({ text: 'alarm' });
    mockTold.mockResolvedValue({ text: 'B' });
    mockChecked.mockResolvedValue({ text: 'B' });
    const r = await decideRequest('My alarm rang twice this morning');
    expect(mockChecked).toHaveBeenCalledTimes(1);
    expect(r.decision.kind).toBe('answer');
  });
  it('nothing to do but the look finds nothing: the card stands', async () => {
    mockSorter.mockResolvedValue({ text: 'phone_setting' });
    mockTold.mockResolvedValue({ text: 'B' });
    const r = await decideRequest('Turn the ringer volume up to full');
    expect(r.decision).toEqual({ kind: 'do', tool: 'phone_setting' });
  });
  it('no clear letter from the narrow question: the card stands', async () => {
    mockSorter.mockResolvedValue({ text: 'phone_setting' });
    mockTold.mockResolvedValue({ text: '?' });
    mockLooked.mockResolvedValue({ text: 'E' });
    const r = await decideRequest('Brightness');
    expect(r.decision).toEqual({ kind: 'do', tool: 'phone_setting' });
  });
  it("a private person's home from the look never takes a route's card", async () => {
    mockSorter.mockResolvedValue({ text: 'navigate' });
    mockTold.mockResolvedValue({ text: 'B' });
    mockLooked.mockResolvedValue({ text: 'G' });
    const r = await decideRequest('Take me to my cousin’s flat');
    expect(r.decision).toEqual({ kind: 'do', tool: 'navigate' });
  });
  it('with the card shown first (defer), the narrow question and the look run in confirm', async () => {
    mockSorter.mockResolvedValue({ text: 'phone_setting' });
    mockTold.mockResolvedValue({ text: 'B' });
    mockLooked.mockResolvedValue({ text: 'E' });
    const q = 'Mi madre no oye el teléfono cuando la llaman, ¿qué puede hacer?';
    const first = await decideRequest(q, { defer: true });
    expect(first.decision).toEqual({ kind: 'do', tool: 'phone_setting' });
    expect(mockTold).not.toHaveBeenCalled();
    expect(mockLooked).not.toHaveBeenCalled();
    const final = await first.confirm!();
    expect(final.decision).toEqual({ kind: 'answer', care: 'advice' });
  });
  it('reads and answers are not acting tools; settings, routes and reminders are', () => {
    for (const t of ['phone_setting', 'navigate', 'reminder', 'alarm'])
      expect(ACTING_TOOLS.has(t)).toBe(true);
    for (const t of ['phone_info', 'weather', 'location', 'help'])
      expect(ACTING_TOOLS.has(t)).toBe(false);
  });
  it('the narrow question has two letters, its own opening line and no tool line', () => {
    expect(parseTold('B')).toBe(true);
    expect(parseTold(' A.')).toBe(false);
    expect(parseTold('perhaps')).toBeNull();
    expect(TOLD_SYSTEM).toMatch(/^You tell whether/);
    expect(TOLD_SYSTEM).not.toMatch(/phone_setting|navigate/);
  });
});

describe('a plain request for a reading is not padded (f-026)', () => {
  it('the look’s B gives the plain reading note', async () => {
    mockSorter.mockResolvedValue({ text: 'phone_info' });
    const r = await decideRequest('Quanta batteria mi resta?');
    expect(r.decision).toEqual({ kind: 'do', tool: 'phone_info', care: 'reading_only' });
  });
  it('the look’s practical help beside a read is settled by one narrow question', async () => {
    mockSorter.mockResolvedValue({ text: 'phone_info' });
    mockLooked.mockResolvedValue({ text: 'E' });
    mockTrouble.mockResolvedValueOnce({ text: 'B' });
    const plain = await decideRequest('How much storage is free?');
    expect(plain.decision).toEqual({ kind: 'do', tool: 'phone_info', care: 'reading_only' });
    mockTrouble.mockResolvedValueOnce({ text: 'A' });
    const trouble = await decideRequest('My photos stopped saving, how much storage is left?');
    expect(trouble.decision).toEqual({ kind: 'do', tool: 'phone_info', care: 'reading' });
    mockTrouble.mockResolvedValueOnce({ text: '' });
    const unread = await decideRequest('Akku?');
    expect(unread.decision).toEqual({ kind: 'do', tool: 'phone_info', care: 'reading' });
  });
  it('the plain note asks for the reading alone, with no conditional, and goes last', () => {
    expect(READING_ONLY_NOTE).toMatch(/add no tips, causes or checks/);
    expect(READING_ONLY_NOTE).not.toMatch(/\bif\b/i);
    expect(careNoteAt('reading_only', 'last')).toBe(READING_ONLY_NOTE);
    expect(careNoteAt('reading_only', 'lead')).toBe('');
    expect(shapesOnly('reading_only')).toBe(true);
  });
  it('the narrow question has two letters and its own opening line', () => {
    expect(parseTrouble('A')).toBe(true);
    expect(parseTrouble(' B.')).toBe(false);
    expect(parseTrouble('maybe')).toBeNull();
    expect(TROUBLE_SYSTEM).toMatch(/^You sort one message/);
    expect(troublePrompt('x')).toMatch(/Letter:$/);
  });
});

describe('a list of commitments is told by the days and times it names (f-013)', () => {
  // Made up: a week run together with "and", no list punctuation, clauses longer than list items.
  const runOn =
    'so on monday the boiler man is coming at 8 and on wednesday at 4 the kids have the dentist and i have to drop the car at the garage on thursday morning before 9 and the school play is friday at 6 so could you set me something';
  it('punctuation alone does not see it; the moments do', () => {
    expect(listItems(runOn)).toBeLessThan(8);
    expect(momentsNamed(runOn, now)).toBeGreaterThanOrEqual(LIST_MOMENTS);
    expect(isListInput(runOn)).toBe(true);
    expect(isLongInput(runOn)).toBe(true);
    expect(longInputLine(runOn)).toMatch(/a numbered list of the things in it/);
  });
  it('a request with two or three moments is no list', () => {
    const two =
      'Add the dentist to my calendar for Thursday at 3 and remind me about it at 6 the evening before, and set an alarm in case';
    expect(momentsNamed(two, now)).toBeLessThan(LIST_MOMENTS);
    expect(isListInput(two)).toBe(false);
  });
  it('sent to a reminder, it is read as the list it is', async () => {
    mockSorter.mockResolvedValue({ text: 'reminder' });
    const r = await decideRequest(runOn);
    expect(r.decision).toEqual({ kind: 'answer' });
    expect(r.reply).toMatch(/list: read/);
  });
});

describe('a reminder that names several days is asked again for its own (f-024)', () => {
  const q = 'Remind me in October to book the boiler service, it broke down in March last time';
  it('the days are found by the time reader, once each', () => {
    expect(namedDays(q, now).map((d) => d.words)).toEqual(['in October', 'in March']);
  });
  it('no when, or a when that is none of them, is asked again with the days named', () => {
    expect(dayNotChosen({ what: 'book the boiler service' }, q, now)).toMatch(
      new RegExp(`^${DAY_NOT_CHOSEN} \\("in October", "in March"\\)`),
    );
    expect(dayNotChosen({ what: 'x', when: 'tomorrow' }, q, now)).not.toBeNull();
    expect(dayNotChosen({ what: 'x', when: 'in October' }, q, now)).toBeNull();
    expect(dayNotChosen({ what: 'x', when: 'in March' }, q, now)).toBeNull();
    expect(dayNotChosen({ what: 'x', repeat: 'monthly' }, q, now)).toBeNull();
    expect(dayNotChosen({ what: 'x' }, 'Remind me in October to book it', now)).toBeNull();
  });
  it('the retry’s when is kept and its words leave the reminder’s text', async () => {
    // The day choice (blind8) gives no clear letter: the arguments are asked for again.
    const replies = [
      '{"tool":"reminder","args":{"what":"book the boiler service in October"}}',
      '?',
      '{"tool":"reminder","args":{"what":"book the boiler service in October","when":"in October"}}',
    ];
    const ask = jest.fn(async () => replies.shift() ?? '');
    const g = await fillCall(q, 'reminder', { ask, now });
    expect(ask).toHaveBeenCalledTimes(3);
    expect(String(ask.mock.calls[2]).includes(DAY_NOT_CHOSEN)).toBe(true);
    expect(g?.error).toBeUndefined();
    expect(g?.args.when).toBe('in October');
    expect(g?.args.what).toBe('book the boiler service');
  });
  it('still none after the retry: the call goes on and the person is asked when', async () => {
    const ask = jest.fn(
      async () => '{"tool":"reminder","args":{"what":"book the boiler service"}}',
    );
    const g = await fillCall(q, 'reminder', { ask, now });
    expect(g?.tool).toBe('reminder');
    expect(g?.error).toBeUndefined();
    expect(askBeforeCall('reminder', g!.args, q, { chatEmpty: true, now })).toEqual({
      ask: ASK_REMIND_WHEN,
    });
  });
});

describe('a move’s target with a made-up word is asked which (f-002)', () => {
  it('a long made-up word beside short said ones is a guess', () => {
    expect(
      guessedTarget('move_event', { event: 'the team meeting' }, 'Move the meeting to 3', ''),
    ).toBe(ASK_WHICH);
    expect(
      guessedTarget(
        'move_event',
        { event: 'Termin mit Jana' },
        'Verschieb den Termin auf Freitag',
        '',
      ),
    ).toBe(ASK_WHICH);
  });
  it('a target in the request’s own words, short words added, is no guess', () => {
    expect(
      guessedTarget('move_event', { event: 'the dentist' }, 'Move the dentist to Friday 3pm', ''),
    ).toBeNull();
    expect(
      guessedTarget(
        'move_event',
        { event: 'piano lesson' },
        'Push my piano lesson to Thursday',
        '',
      ),
    ).toBeNull();
  });
  it('a reminder on the list moved is read the same way; a tick-off keeps the whole-guess rule', () => {
    expect(
      guessedTarget(
        'todo_list',
        { do: 'change', title: 'call the bank' },
        'Move my call to tomorrow',
        '',
      ),
    ).toBe(ASK_WHICH);
    expect(
      guessedTarget('todo_list', { do: 'done', title: 'call the bank' }, 'Tick off the call', ''),
    ).toBeNull();
  });
});
