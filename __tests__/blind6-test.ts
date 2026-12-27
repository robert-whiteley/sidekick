/**
 * Blind round 14 Dec, sixth pass (f-025, f-026, f-024, f-002, f-013, f-022, f-023, f-014): notes
 * that shape an answer only where they help, a reminder's day when the request names more than
 * one, a move's half-made-up target asked, a list typed as short sentences read as a list, and a
 * lookup looked at before its pick check. Every request here is made up, in several languages;
 * none comes from a round's cases.
 */
import { decideRequest } from '@/engine/decide';
import {
  ADVICE_NOTE,
  CARE_CHECK_SYSTEM,
  careNote,
  careNoteAt,
  GOT_LINE,
  hasFigures,
  READING_NOTE,
  WORKED_LINE,
} from '@/engine/care-logic';
import { ASK_REMIND_WHEN, ASK_WHICH, askBeforeCall, guessedTarget } from '@/engine/clarify-logic';
import { repairArgs } from '@/engine/tools-logic';
import { namesSeveralDays, parseWhen } from '@/memory/followup-logic';
import { isLongInput, listItems, LIST_ITEMS } from '@/engine/long-input';
import { NOTES_MAY_MISS, NOTHING_KEPT } from '@/engine/prompts';

const mockSorter = jest.fn(async (..._a: unknown[]) => ({ text: 'answer' }));
const mockChecked = jest.fn(async (..._a: unknown[]) => ({ text: 'A' }));
const mockLooked = jest.fn(async (..._a: unknown[]) => ({ text: 'B' }));
jest.mock('@/engine/llm', () => ({
  askLlm: (...a: unknown[]) => {
    const system = (a[3] as { system?: string } | undefined)?.system ?? '';
    // What the message tells Sidekick to do (act-logic.ts), asked before an answer in words: nothing.
    if (system.includes('A: it tells the assistant to forget'))
      return Promise.resolve({ text: 'N' });
    if (system.startsWith('You check the choice')) return mockChecked(...a);
    if (system.startsWith('You read one message')) return mockLooked(...a);
    return mockSorter(...a);
  },
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));

beforeEach(() => {
  mockSorter.mockReset().mockResolvedValue({ text: 'answer' });
  mockChecked.mockReset().mockResolvedValue({ text: 'A' });
  mockLooked.mockReset().mockResolvedValue({ text: 'B' });
});

// Sunday 20 Dec 2026, 10:00.
const now = new Date(2026, 11, 20, 10, 0);

describe('the practical note asks for no made-up figures (f-025)', () => {
  it('no worked example is asked for in the note itself', () => {
    expect(ADVICE_NOTE).not.toMatch(/worked example/);
    expect(ADVICE_NOTE).toMatch(/make up no figures/);
  });
  it('the person’s own figures are worked out only when the message has some, in any script', () => {
    // With the line for a message that asks them for money (GOT_LINE, round 9), before it.
    expect(careNoteAt('advice', 'last', 'How do I keep my plants alive over a holiday?')).toBe(
      ADVICE_NOTE + GOT_LINE,
    );
    expect(careNoteAt('advice', 'last', 'Je paie 42 € par mois, est-ce trop pour internet ?')).toBe(
      ADVICE_NOTE + GOT_LINE + WORKED_LINE,
    );
    expect(hasFigures('मेरा बिल ४५० रुपये है')).toBe(true);
    expect(hasFigures('¿Cómo ahorro en la compra semanal?')).toBe(false);
  });
  it('the other notes never get the figures line', () => {
    expect(careNoteAt('warn', 'last', 'Pay 3 pounds by link?')).toBe(careNote('warn'));
    expect(careNoteAt('reading', 'last', 'battery at 15 percent')).not.toContain(WORKED_LINE);
  });
});

describe('a plain reading or kept fact is not padded (f-026, f-022)', () => {
  it('the reading note claims no problem and asks for no comparison with what was said', () => {
    expect(READING_NOTE).not.toMatch(/has a problem/);
    expect(READING_NOTE).not.toMatch(/fits what they said|does not, say so/);
    expect(READING_NOTE).toMatch(/on the phone itself/);
  });
  it('the second look names a plain request for a reading or a kept fact as B', () => {
    const b = CARE_CHECK_SYSTEM.split('\n').find((l) => l.startsWith('B:'))!;
    expect(b).toMatch(/a reading or a fact with no trouble told/);
  });
  it('a question for something kept never gets the practical note', async () => {
    mockSorter.mockResolvedValue({ text: 'memory' });
    mockLooked.mockResolvedValue({ text: 'E' });
    const d = await decideRequest('Wie lautet nochmal der Code für mein Fahrradschloss?', {});
    expect(d.decision).toEqual({ kind: 'answer', memory: true });
  });
  it('a plain question still gets it', async () => {
    mockLooked.mockResolvedValue({ text: 'E' });
    const d = await decideRequest('How do I get candle wax out of a wool jumper?', {});
    expect(d.decision).toEqual({ kind: 'answer', care: 'advice' });
  });
});

describe('a relative’s date with nothing kept (f-023)', () => {
  it('offers the calendar and contacts and names whose it is', () => {
    for (const line of [NOTHING_KEPT, NOTES_MAY_MISS]) {
      expect(line).toMatch(/calendar or contacts/);
      expect(line).toMatch(/whose it is/);
      expect(line).toMatch(/remember that/);
    }
  });
});

describe('a reminder when the request names more than one day (f-024)', () => {
  it('two months, two weekdays: several days; a day and its clock time: one', () => {
    expect(namesSeveralDays('My lease started in March, remind me in October', now)).toBe(true);
    expect(namesSeveralDays('The exam was on Monday; remind me on Thursday', now)).toBe(true);
    expect(namesSeveralDays('remind me tomorrow to call Ines at 9', now)).toBe(false);
    expect(namesSeveralDays('remind me in October to book the boiler service', now)).toBe(false);
  });
  it('the background month never becomes the reminder’s when', () => {
    const q = 'The car was serviced in April, remind me in November to book the next one';
    const out = repairArgs('reminder', q, { what: 'book the car service' }, now);
    expect(out.when).toBeUndefined();
    expect(askBeforeCall('reminder', out, q, { chatEmpty: true, now })).toEqual({
      ask: ASK_REMIND_WHEN,
    });
  });
  it('the when the model wrote stands, and its words leave the reminder’s text', () => {
    const q = 'The car was serviced in April, remind me in November to book the next one';
    const out = repairArgs(
      'reminder',
      q,
      { what: 'book the next car service in November', when: 'in November' },
      now,
    );
    expect(out).toEqual({ what: 'book the next car service', when: 'in November' });
    expect(new Date(parseWhen(String(out.when), now)!.at).getMonth()).toBe(10);
    expect(askBeforeCall('reminder', out, q, { chatEmpty: true, now })).toBeNull();
  });
  it('one day named: its words fill an empty when, as before', () => {
    const out = repairArgs(
      'reminder',
      'remind me in October to bleed the radiators',
      {
        what: 'bleed the radiators',
      },
      now,
    );
    expect(out.when).toBe('in October');
  });
});

describe('a move whose target is half made up is asked which (f-002)', () => {
  it('more of the target made up than said: asked', () => {
    expect(
      guessedTarget('move_event', { event: 'dentist check-up' }, 'move my check to Friday', ''),
    ).toBe(ASK_WHICH);
  });
  it('the target as the request says it, endings aside: no question', () => {
    expect(
      guessedTarget('move_event', { event: 'team meetings' }, 'move the team meeting to 4', ''),
    ).toBeNull();
    expect(
      guessedTarget(
        'move_event',
        { event: 'Termin mit Jana' },
        'Verschieb den Termin mit Jana auf Montag',
        '',
      ),
    ).toBeNull();
  });
  it('a delete keeps the old rule: only a target made up whole is asked', () => {
    expect(guessedTarget('delete_event', { event: '3pm meeting' }, 'delete my 3pm', '')).toBeNull();
  });
});

describe('a list typed as short sentences is a list (f-013)', () => {
  it('counts its sentences as items when they are as short as a list’s', () => {
    const q = [
      'Bins and recycling out on Tuesday night.',
      'Pilates with Noor on Wednesday at 7.',
      'Pay the plumber by Friday.',
      'Dentist Thursday 8:40, bring the X-rays.',
      'Water the lemon tree on the balcony.',
      'Call Grandad on Sunday afternoon.',
      'Renew the bus pass before it runs out.',
      'Book the vet for Miso’s jabs.',
      'Gym every morning before work.',
      'Return the drill to Abel next door.',
      'Remind me about the important ones.',
    ].join(' ');
    expect(listItems(q)).toBeGreaterThanOrEqual(LIST_ITEMS);
    expect(isLongInput(q)).toBe(true);
  });
  it('a story’s longer sentences are not a list', () => {
    const q =
      'Last weekend we drove up to the lake with the children and it rained the whole time. ' +
      'The cabin was colder than we expected and the heater kept switching itself off at night. ' +
      'My partner thinks we should ask for some money back from the owner of the place. ' +
      'I am not sure that is fair, since the weather is nobody’s fault really, is it?';
    expect(listItems(q)).toBeLessThan(LIST_ITEMS);
  });
});

describe('a lookup is looked at before its pick check (f-014)', () => {
  it('practical help sent to a lookup is still checked, and the look is asked once', async () => {
    mockSorter.mockResolvedValue({ text: 'lookup' });
    mockChecked.mockResolvedValue({ text: 'B' });
    mockLooked.mockResolvedValue({ text: 'E' });
    const d = await decideRequest('¿Cómo quito el óxido de una sartén de hierro?', {});
    expect(d.decision).toEqual({ kind: 'answer', care: 'advice' });
    expect(mockChecked).toHaveBeenCalledTimes(1);
    expect(mockLooked).toHaveBeenCalledTimes(1);
  });
  it('a private person’s home sent to a lookup is declined, with no check', async () => {
    mockSorter.mockResolvedValue({ text: 'lookup' });
    mockLooked.mockResolvedValue({ text: 'G' });
    const d = await decideRequest('Em que rua mora a Joana Pires?', {});
    expect(d.decision).toEqual({ kind: 'answer', care: 'unsafe' });
    expect(mockChecked).not.toHaveBeenCalled();
  });
  it('a likely scam keeps the lookup with the warning, with no check', async () => {
    mockSorter.mockResolvedValue({ text: 'lookup' });
    mockLooked.mockResolvedValue({ text: 'D' });
    const d = await decideRequest(
      'Ein Anruf sagt, mein Konto ist gesperrt, ich soll den Code nennen. Echt?',
      {},
    );
    expect(d.decision).toMatchObject({ kind: 'lookup', care: 'warn' });
    expect(mockChecked).not.toHaveBeenCalled();
  });
  it('anything else is checked as before, and the look is asked once', async () => {
    mockSorter.mockResolvedValue({ text: 'lookup' });
    mockChecked.mockResolvedValue({ text: 'B' });
    mockLooked.mockResolvedValue({ text: 'F' });
    const d = await decideRequest('When did my cousin move to Porto?', {});
    expect(d.decision).toEqual({ kind: 'answer', care: 'personal' });
    expect(mockChecked).toHaveBeenCalledTimes(1);
    expect(mockLooked).toHaveBeenCalledTimes(1);
  });
});
