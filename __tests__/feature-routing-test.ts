/**
 * Spoken requests for the features of 21 Dec (fix/feature-routing): a word about the waiting draft
 * or the text being read aloud, what a request sorted to routine really sets up, free time as a
 * choice, and a draft's new day and time as values, never as time words read by code.
 */
import { decideRequest } from '@/engine/decide';
import {
  DRAFT_REPLY_SYSTEM,
  draftReplyPrompt,
  parseDraftReply,
  parseRoutineKind,
  READING_STATE,
  ROUTINE_SYSTEM,
} from '@/engine/decide-logic';
import { draftClock, draftDay, retimed } from '@/engine/readback-logic';
import { freeAsk, repairArgs, toolByName, validateCall } from '@/engine/tools-logic';
import type { Draft } from '@/integrations/types';

/** The sorter's word, and each narrow pass's letter, by the pass's own system prompt. */
const mock = { sorter: 'answer', reply: 'A', draft: 'A', routine: 'A', asked: 'A' };
const mockSeen: string[] = [];
jest.mock('@/engine/llm', () => ({
  askLlm: async (...a: unknown[]) => {
    const system = (a[3] as { system?: string } | undefined)?.system ?? '';
    const said = (kind: string, text: string) => {
      mockSeen.push(kind);
      return { text };
    };
    if (system.startsWith('A phone assistant holds a draft')) return said('draft', mock.draft);
    if (system.includes('What does it ask for?')) return said('routine', mock.routine);
    if (system.startsWith('You check the choice')) return said('asked', mock.asked);
    if (system.startsWith('You read requests to a phone')) return said('lookback', 'yes');
    if (system.startsWith('You read one message')) return said('look', 'B');
    if (system.startsWith('You tell whether')) return said('told', 'A');
    if (system.startsWith('You sort requests')) return said('sorter', mock.sorter);
    return said('reply', mock.reply);
  },
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));

const tool = (d: { kind: string; tool?: string }) => (d.kind === 'do' ? d.tool : d.kind);
const DRAFT = { q: 'Text Ada that lunch is off', a: 'Text to Ada: Lunch is off. Send it?' };

beforeEach(() => {
  mockSeen.length = 0;
  Object.assign(mock, { sorter: 'answer', reply: 'A', draft: 'A', routine: 'A', asked: 'A' });
});

describe('a word about the waiting draft', () => {
  it('goes to the draft tool when the sorter names a tool that makes a draft', async () => {
    mock.sorter = 'message';
    const r = await decideRequest('to Ben, not Ada', {
      draftOpen: true,
      draft: DRAFT.a,
      previous: DRAFT,
    });
    expect(tool(r.decision)).toBe('draft');
    expect(mockSeen).toContain('draft');
  });

  it('keeps a request of its own, and asks nothing when the sorter said draft', async () => {
    Object.assign(mock, { sorter: 'message', draft: 'B' });
    const own = await decideRequest('also text Ben that I am late', {
      draftOpen: true,
      draft: DRAFT.a,
      previous: DRAFT,
    });
    expect(tool(own.decision)).toBe('message');
    mockSeen.length = 0;
    mock.sorter = 'draft';
    const said = await decideRequest('send it', { draftOpen: true, draft: DRAFT.a });
    expect(tool(said.decision)).toBe('draft');
    expect(mockSeen).not.toContain('draft');
  });

  it('is not asked for another tool on a request of its own, nor with no draft', async () => {
    Object.assign(mock, { sorter: 'weather', reply: 'B' });
    const r = await decideRequest('will it rain?', {
      draftOpen: true,
      draft: DRAFT.a,
      previous: DRAFT,
    });
    expect(tool(r.decision)).toBe('weather');
    expect(mockSeen).not.toContain('draft');
    mock.sorter = 'message';
    await decideRequest('text Ben hello', {});
    expect(mockSeen).not.toContain('draft');
  });

  it('reads the draft and the message, and only a clear letter', () => {
    expect(draftReplyPrompt('make it 4', DRAFT.a)).toBe(
      `Draft: "${DRAFT.a}"\nMessage: "make it 4"\nA or B?`,
    );
    expect(draftReplyPrompt('make it 4')).toBe('Message: "make it 4"\nA or B?');
    expect(parseDraftReply(' A.')).toBe(true);
    expect(parseDraftReply('B')).toBe(false);
    expect(parseDraftReply('Maybe')).toBeNull();
    expect(DRAFT_REPLY_SYSTEM.length).toBeLessThan(700);
  });
});

describe('a word about the text being read aloud', () => {
  const reading = { device: { reading: true } } as Parameters<typeof decideRequest>[1];

  it('says the state with the request, and takes "again" as the reading’s', async () => {
    expect(READING_STATE).toMatch(/reading/);
    mock.sorter = 'repeat';
    expect(tool((await decideRequest('otra vez', reading)).decision)).toBe('reading');
    // With nothing read aloud, the last answer is said again as before.
    expect(tool((await decideRequest('otra vez', {})).decision)).toBe('repeat');
  });
});

describe('what a request sorted to routine sets up', () => {
  it('keeps a routine with no pick check, and hands the rest to its own tool', async () => {
    mock.sorter = 'routine';
    const kept = await decideRequest('every day at 7 read me the news', {});
    expect(tool(kept.decision)).toBe('routine');
    expect(mockSeen).toEqual(expect.arrayContaining(['sorter', 'routine']));
    expect(mockSeen).not.toContain('asked');
    mockSeen.length = 0;
    mock.routine = 'B';
    expect(tool((await decideRequest('quiet the chat app for an hour', {})).decision)).toBe(
      'missed',
    );
    expect(mockSeen).not.toContain('asked');
    mock.routine = 'C';
    expect(tool((await decideRequest('say who rings', {})).decision)).toBe('app_setting');
  });

  it('leaves an unread letter, or something else, to the usual check', async () => {
    Object.assign(mock, { sorter: 'routine', routine: 'D' });
    const r = await decideRequest('do the thing later', {});
    expect(tool(r.decision)).toBe('routine');
    expect(mockSeen).toContain('asked');
    expect(parseRoutineKind('A')).toBe('routine');
    expect(parseRoutineKind(' B.')).toBe('missed');
    expect(parseRoutineKind('C')).toBe('app_setting');
    expect(parseRoutineKind('D')).toBeNull();
    expect(parseRoutineKind('routine')).toBeNull();
    expect(ROUTINE_SYSTEM.length).toBeLessThan(1100);
  });
});

describe('notifications read as put off', () => {
  it('are not read again as a stretch of time to forget', async () => {
    Object.assign(mock, { sorter: 'routine', routine: 'B' });
    const q = 'Alle Dinge für 15 Minuten wegtun';
    expect(tool((await decideRequest(q, {})).decision)).toBe('missed');
    expect(mockSeen).not.toContain('lookback');
  });
});

describe('free time as a choice', () => {
  const calendar = toolByName('calendar')!;
  const fill = (args: Record<string, unknown>) => {
    const v = validateCall({ tool: 'calendar', args }, [calendar]);
    if (!v.ok) throw new Error(v.error);
    return repairArgs('calendar', '', v.args);
  };

  it('turns the choice and the part of the day into free, after and before', () => {
    expect(fill({ when: 'Friday', want: 'free', part: 'afternoon' })).toEqual({
      when: 'Friday',
      free: true,
      after: '12:00',
      before: '18:00',
    });
    expect(fill({ want: 'free', part: 'morning', minutes: 60 })).toEqual({
      free: true,
      minutes: 60,
      before: '12:00',
    });
    // A clock time said for an end stays.
    expect(freeAsk({ want: 'free', part: 'evening', after: '19:30' })).toEqual({
      free: true,
      after: '19:30',
    });
  });

  it('lists events when the choice is left out or says so', () => {
    expect(fill({ when: 'today' })).toEqual({ when: 'today' });
    expect(fill({ when: 'today', want: 'events', part: 'morning' })).toEqual({ when: 'today' });
  });
});

describe('a draft’s new day and time as values', () => {
  const draft = toolByName('draft')!;
  const check = (args: Record<string, unknown>) => validateCall({ tool: 'draft', args }, [draft]);
  const now = new Date(2026, 11, 21, 10, 0); // a Monday
  const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).getTime();
  const event = (h: number, allDay = false) =>
    ({
      id: 'e',
      kind: 'event',
      title: 'Add Test',
      fields: { title: 'Test', start: at(25, h), end: at(25, h + 1), allDay, location: '' },
      integration: 'calendar',
      status: 'draft',
      at: 0,
    }) as Draft;
  const text = {
    id: 'm',
    kind: 'message',
    title: 'Text',
    fields: { name: 'Sam', to: '+1', text: 'Hi', app: 'sms' },
    integration: 'messages',
    status: 'draft',
    at: 0,
  } as Draft;

  it('reads a day as today, tomorrow, the next such weekday or a date', () => {
    expect(draftDay('today', now)).toBe(at(21, 0));
    expect(draftDay('Tomorrow', now)).toBe(at(22, 0));
    expect(draftDay('saturday', now)).toBe(at(26, 0));
    // The same weekday is next week's.
    expect(draftDay('monday', now)).toBe(at(28, 0));
    expect(draftDay('2026-12-30', now)).toBe(at(30, 0));
    expect(draftDay('2026-02-31', now)).toBeNull();
    expect(draftDay('morgen', now)).toBeNull();
  });

  it('reads a clock in digits with its half, and no words', () => {
    expect(draftClock('4:30')).toEqual({ h: 4, m: 30, half: null });
    expect(draftClock('4:30', 'pm')).toEqual({ h: 16, m: 30, half: 'pm' });
    expect(draftClock('18')).toEqual({ h: 18, m: 0, half: 'pm' });
    expect(draftClock('12', 'am')).toEqual({ h: 0, m: 0, half: 'am' });
    expect(draftClock('6pm')).toEqual({ h: 18, m: 0, half: 'pm' });
    expect(draftClock('half past four')).toBeNull();
  });

  it('takes an hour with no half as the reading nearest the draft’s own time', () => {
    expect(retimed(event(15), '', '4:30', now)).toMatchObject({ start: at(25, 16, 30) });
    expect(retimed(event(9), '', '8:15', now)).toMatchObject({ start: at(25, 8, 15) });
    expect(retimed(event(9), '', '8:15', now, 'pm')).toMatchObject({ start: at(25, 20, 15) });
    // An all-day event given a time falls in the day and is an hour long.
    expect(retimed(event(0, true), '', '3', now)).toEqual({
      start: at(25, 15),
      end: at(25, 16),
      allDay: false,
    });
    // An unscheduled message goes at the next of the two readings.
    expect(retimed(text, '', '11:30', now)).toEqual({ scheduledAt: at(21, 11, 30) });
    expect(retimed(text, '', '9:30', now)).toEqual({ scheduledAt: at(21, 21, 30) });
    expect(retimed(text, 'saturday', '', now)).toEqual({ scheduledAt: at(26, 9) });
    expect(retimed(text, 'samedi', '', now)).toBeNull();
  });

  it('asks again for a time in words or a day that is no value', () => {
    expect(check({ do: 'change', time: 'half past four' })).toEqual({
      ok: false,
      error: 'time is not a clock in digits: write it as H:MM',
    });
    expect(check({ do: 'change', day: 'morgen früh' })).toMatchObject({ ok: false });
    expect(check({ do: 'change', day: 'tomorrow', time: '16:30' })).toEqual({
      ok: true,
      args: { do: 'change', day: 'tomorrow', time: '16:30' },
    });
  });

  it('reads the choice written as the key, and a part with no choice as a change', () => {
    expect(check({ change: { time: '4:30' } })).toEqual({
      ok: true,
      args: { do: 'change', time: '4:30' },
    });
    expect(check({ place: 'room 3' })).toEqual({
      ok: true,
      args: { do: 'change', place: 'room 3' },
    });
    expect(check({})).toMatchObject({ ok: false });
  });

  it('makes a send with a new part a change that was said as a send', () => {
    expect(repairArgs('draft', '', { do: 'send', to: 'Ben', text: 'send it to Ben' })).toEqual({
      do: 'change',
      to: 'Ben',
      sent: true,
    });
    expect(repairArgs('draft', '', { do: 'send', text: 'send it' })).toEqual({ do: 'send' });
    // A half of the day with no clock beside it names no time.
    expect(repairArgs('draft', '', { do: 'change', day: 'tomorrow', ampm: 'am' })).toEqual({
      do: 'change',
      day: 'tomorrow',
    });
  });
});
