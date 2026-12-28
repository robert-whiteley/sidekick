/**
 * Blind round 14 Dec, eighth pass (f-002, f-005, f-013, f-021, f-024, f-027): classes, not
 * phrasings. A move whose target is the request itself is asked which one; a reminder that names
 * several days gets no made-up repeat and its own day by a one-letter choice, with the request's
 * own words out of its text; a list of commitments with days and times ends with an offer of
 * reminders; a read that shows a card is withdrawn for a problem told with nothing asked, as an
 * acting tool's card is; a reading's note names the person's own figures as theirs. Every request
 * here is made up, in several languages; none comes from a round's cases.
 */
import { CARD_READS, decideRequest, STATE_READS } from '@/engine/decide';
import {
  ADVICE_NOTE,
  careNoteAt,
  figuresOf,
  READING_NOTE,
  READING_ONLY_NOTE,
  theirFiguresLine,
  TOLD_SYSTEM,
} from '@/engine/care-logic';
import {
  ASK_WHICH,
  askBeforeCall,
  copiesNewTime,
  DAY_CHOICE_SYSTEM,
  dayChoicePrompt,
  guessedTarget,
  parseDayChoice,
  withoutUnsaidRepeat,
} from '@/engine/clarify-logic';
import { chooseDay, fillCall } from '@/engine/fill-call';
import { longInputLine } from '@/engine/long-input';
import { repairArgs } from '@/engine/tools-logic';
import { parseWhen } from '@/memory/followup-logic';

const mockSorter = jest.fn(async (..._a: unknown[]) => ({ text: 'answer' }));
const mockChecked = jest.fn(async (..._a: unknown[]) => ({ text: 'A' }));
const mockLooked = jest.fn(async (..._a: unknown[]) => ({ text: 'B' }));
const mockTold = jest.fn(async (..._a: unknown[]) => ({ text: 'A' }));
jest.mock('@/engine/llm', () => ({
  askLlm: (...a: unknown[]) => {
    const system = (a[3] as { system?: string } | undefined)?.system ?? '';
    // What the message tells Sidekick to do (act-logic.ts), before an answer in words: nothing.
    if (system.includes('A: it tells the assistant to forget'))
      return Promise.resolve({ text: 'N' });
    if (system.startsWith('You check the choice')) return mockChecked(...a);
    if (system.startsWith('You read one message')) return mockLooked(...a);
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
  mockTold.mockReset().mockResolvedValue({ text: 'A' });
});

// Monday 14 Dec 2026, 10:00.
const now = new Date(2026, 11, 14, 10, 0);

describe('a move whose target is the request itself is asked which one (f-002)', () => {
  it('the target holds the new time written for the move', () => {
    const q = 'Could you shift it to Thursday morning';
    const args = { event: 'shift it to Thursday morning', to: 'Thursday morning' };
    expect(copiesNewTime('move_event', args, args.event, q)).toBe(true);
    expect(guessedTarget('move_event', args, q, null)).toBe(ASK_WHICH);
  });
  it('the whole request as the target, with no new time written', () => {
    const q = 'Push it back to Wednesday at 4 thanks';
    const args = { event: 'Push it back to Wednesday at 4 thanks' };
    expect(askBeforeCall('move_event', args, q, { chatEmpty: true, now })).toEqual({
      ask: ASK_WHICH,
    });
  });
  it('a named event stays: its card shows it', () => {
    const q = 'Move the book club to Wednesday at 4';
    const args = { event: 'book club', to: 'Wednesday at 4' };
    expect(copiesNewTime('move_event', args, args.event, q)).toBe(false);
    expect(askBeforeCall('move_event', args, q, { chatEmpty: true, now })).toBeNull();
  });
  it('an event named with its own time is no copy, and a rename keeps its name', () => {
    expect(
      copiesNewTime(
        'move_event',
        { event: '9am standup', to: '10am' },
        '9am standup',
        'Move my 9am standup to 10am',
      ),
    ).toBe(false);
    expect(
      copiesNewTime(
        'move_event',
        { event: '3pm review', title: 'Budget review' },
        '3pm review',
        'Rename my 3pm review to Budget review',
      ),
    ).toBe(false);
  });
  it('only a move is read this way', () => {
    expect(copiesNewTime('reminder', { what: 'x', when: 'Friday' }, 'x Friday', 'x')).toBe(false);
  });
});

describe('a reminder that names several days: no made-up repeat, its own day chosen (f-024)', () => {
  const q = 'Remind me in July to service the lawnmower, it broke in April';
  it('a repeat no words state is dropped where the days are read', () => {
    expect(withoutUnsaidRepeat({ what: 'x', when: 'July', repeat: 'monthly' }, q, now)).toEqual({
      what: 'x',
      when: 'July',
    });
    // A repeat the request states stands.
    const weekly = 'Remind me every Monday and Thursday to water the herbs';
    expect(withoutUnsaidRepeat({ what: 'x', repeat: 'weekly' }, weekly, now).repeat).toBe('weekly');
    // One day named: the repeat is the model's to write.
    expect(
      withoutUnsaidRepeat({ what: 'x', repeat: 'yearly' }, 'Remind me in July to pay it', now)
        .repeat,
    ).toBe('yearly');
  });
  it('the choice lists each day as the request words it, lettered, and reads one letter', () => {
    const p = dayChoicePrompt(q, ['in July', 'in April']);
    expect(p).toContain('A: "in July"');
    expect(p).toContain('B: "in April"');
    expect(parseDayChoice(' B', ['in July', 'in April'])).toBe('in April');
    expect(parseDayChoice('C', ['in July', 'in April'])).toBeNull();
    expect(parseDayChoice('maybe', ['in July', 'in April'])).toBeNull();
    expect(DAY_CHOICE_SYSTEM).toMatch(/One letter/);
  });
  it('the chosen day is the when, and its words leave the reminder’s text', async () => {
    const replies = [
      '{"tool":"reminder","args":{"what":"service the lawnmower in July","repeat":"monthly"}}',
      'A',
    ];
    const ask = jest.fn(async () => replies.shift() ?? '');
    const g = await fillCall(q, 'reminder', { ask, now });
    expect(ask).toHaveBeenCalledTimes(2);
    expect(ask.mock.calls[1]).toEqual(
      expect.arrayContaining([dayChoicePrompt(q, ['in July', 'in April']), DAY_CHOICE_SYSTEM]),
    );
    expect(g?.error).toBeUndefined();
    expect(g?.args).toEqual({ what: 'service the lawnmower', when: 'in July' });
  });
  it('no choice is asked when fewer than two days are named', async () => {
    const ask = jest.fn(async () => 'A');
    expect(await chooseDay('Remind me in July to pay it', now, ask)).toBeNull();
    expect(ask).not.toHaveBeenCalled();
  });
  it('the request written as the thing loses its own asking words', () => {
    expect(
      repairArgs(
        'reminder',
        'In March I need reminding to renew it',
        {
          what: 'remind me to renew the parking permit',
          when: 'in March',
        },
        now,
      ).what,
    ).toBe('Renew the parking permit');
    expect(
      repairArgs('reminder', 'Erinnere mich im März', { what: 'Parkausweis erneuern' }, now).what,
    ).toBe('Parkausweis erneuern');
  });
  it('a when that is the month May alone has its date; May as a verb has none', () => {
    expect(new Date(parseWhen('May', now)!.at).getMonth()).toBe(4);
    expect(parseWhen('May I ask something', now)).toBeNull();
  });
});

describe('a list of commitments with days and times offers reminders (f-013)', () => {
  const week =
    'Monday choir at 7 like always, Tuesday the plumber between 8 and 12, Wednesday yoga at 6, ' +
    'Thursday the car tax is due, Friday dinner at Ana’s at 7:30 and I said I would bring a salad';
  it('the offer is decided by the time reader, not left to the model', () => {
    // The offer is now a card put after the answer by code (blind-round8-test.ts): the model is
    // told not to offer.
    expect(longInputLine(week)).toMatch(/Do not offer reminders: a card after your answer does/);
    // What they do every week is taken out after the answer, a line at a time (withoutRegular).
    expect(longInputLine(week)).toMatch(/a numbered list of the things in it/);
  });
  it('a long text with no day or time keeps the offer only when asked', () => {
    const essay = `${'A paragraph about the history of the village and its old mill. '.repeat(30)}`;
    expect(longInputLine(essay)).toMatch(/When it asks for reminders/);
    expect(longInputLine(essay)).not.toMatch(/a card after your answer/);
  });
});

describe('a read with a card is no help for a problem told with nothing asked (f-005)', () => {
  it('reads of other apps with a card are checked; the phone’s own state is not', () => {
    expect(CARD_READS.has('location')).toBe(true);
    expect(CARD_READS.has('calendar')).toBe(true);
    for (const t of STATE_READS) expect(CARD_READS.has(t)).toBe(false);
  });
  it('nothing asked and practical help: answered in words with the note', async () => {
    mockSorter.mockResolvedValue({ text: 'location' });
    mockTold.mockResolvedValue({ text: 'B' });
    mockLooked.mockResolvedValue({ text: 'E' });
    const r = await decideRequest(
      'Ich habe im Parkhaus am Flughafen vergessen, auf welcher Ebene mein Auto steht',
    );
    expect(r.decision).toEqual({ kind: 'answer', care: 'advice' });
    expect(r.reply).toMatch(/told: advice/);
  });
  it('a question for what the phone keeps keeps its read', async () => {
    mockSorter.mockResolvedValue({ text: 'location' });
    mockTold.mockResolvedValue({ text: 'A' });
    const r = await decideRequest('Where did I leave the car?');
    expect(r.decision).toEqual({ kind: 'do', tool: 'location' });
  });
  it('the told check has a worked case each way for a lost thing', () => {
    expect(TOLD_SYSTEM).toMatch(/Letter: A[\s\S]*Letter: B$/);
  });
});

describe('needs of the senses or body get the features made for them first (f-021)', () => {
  it('the practical note says so', () => {
    expect(ADVICE_NOTE).toMatch(/start with the accessibility features made for that need/);
  });
});

describe('a reading’s note names the person’s own figures as theirs (f-027)', () => {
  it('figures in any script, once each', () => {
    expect(figuresOf('it said 3,5 GB then 3,5 GB again and 12%')).toEqual(['3,5', '12']);
    expect(figuresOf('बैटरी ४० प्रतिशत')).toEqual(['४०']);
    expect(figuresOf('no numbers here')).toEqual([]);
  });
  it('the line goes with both reading notes, and only when there are figures', () => {
    const q = 'My tablet says 7 GB free and apps crash, check storage';
    expect(careNoteAt('reading', 'last', q)).toBe(READING_NOTE + theirFiguresLine(q));
    expect(careNoteAt('reading_only', 'last', q)).toBe(READING_ONLY_NOTE + theirFiguresLine(q));
    expect(theirFiguresLine(q)).toMatch(/never write 7 as what the phone shows/);
    expect(careNoteAt('reading', 'last', 'check my storage')).toBe(READING_NOTE);
    expect(careNoteAt('advice', 'last', q)).not.toContain(theirFiguresLine(q));
  });
});
