/** A message about a card that has just gone (src/engine/closed-card.ts, actions.ts). */
import { closedDraftPlan, draftSummary, drafts, planIntent } from '../src/engine/actions';
import {
  changedCall,
  CLOSED_ASK,
  closedArgs,
  CLOSED_DONE,
  CLOSED_GONE,
  CLOSED_MS,
  closedCard,
  parseClosed,
} from '../src/engine/closed-card';
import type { Draft } from '../src/integrations/types';
import { setPrefsStore } from '../src/integrations/prefs';

jest.mock('../src/engine/llm', () => ({ askLlm: jest.fn() }));
jest.mock('@op-engineering/op-sqlite', () => ({ open: jest.fn() }));
jest.mock('../src/engine/settings', () => ({
  getSettings: () => ({ actionSend: 'instant' }),
  updateSettings: () => {},
}));
jest.mock('../src/integrations/google-tasks', () => ({ syncGoogleTasks: async () => 0 }));
jest.mock('../src/memory/followups', () => ({ onFollowupsChange: () => () => {} }));
jest.mock('../src/memory/outbox', () => ({}));
jest.mock('../src/integrations/contacts', () => ({ findContact: async () => null }));
jest.mock('../src/memory/sources', () => ({}));
jest.mock('../src/integrations/calendar', () => ({}));

// Sunday 29 November 2026, 10:00; the event is on Tuesday at 15:00.
const NOW = new Date(2026, 10, 29, 10, 0);
const START = new Date(2026, 11, 1, 15, 0).getTime();

beforeEach(() => {
  drafts.clear();
  closedCard.clear();
  const m = new Map<string, string>();
  setPrefsStore({ get: (k) => m.get(k) ?? null, set: (k, v) => void m.set(k, v) });
});

const event = async () => {
  const p = await planIntent(
    {
      type: 'event',
      title: 'Vet',
      start: START,
      end: START + 3_600_000,
      allDay: false,
      location: '',
    },
    NOW,
  );
  if (p?.kind !== 'draft') throw new Error();
  return p.draft;
};

it('reads one letter', () => {
  expect(parseClosed('A')).toBe(true);
  expect(parseClosed(' b.')).toBe(false);
  expect(parseClosed('About')).toBeNull();
});

it('the card is kept for one message, and not for long', async () => {
  const d = await event();
  expect(closedCard.take()).toBeNull();
  drafts.cancel(d.id);
  expect(closedCard.take()).toMatchObject({ how: 'cancelled', draft: d.id });
  expect(closedCard.take()).toBeNull();
  closedCard.set({ text: 'x', how: 'cancelled' }, 0);
  expect(closedCard.take(CLOSED_MS + 1)).toBeNull();
});

it('a new time makes the cancelled event again, on its day, and waits for a tap', async () => {
  const d = await event();
  drafts.cancel(d.id);
  const p = await closedDraftPlan(d.id, { do: 'change', time: '4:30' }, NOW);
  if (p.kind !== 'draft') throw new Error(p.text);
  expect(p.draft.id).not.toBe(d.id);
  expect(p.draft).toMatchObject({
    status: 'draft',
    fields: { title: 'Vet', start: new Date(2026, 11, 1, 16, 30).getTime() },
  });
  expect(p.again).toMatch(/cancelled/);
  expect(draftSummary(p.draft, 'ask')).toMatch(/Tap Add/);
  expect(drafts.get(d.id)?.status).toBe('cancelled');
});

it('one already in the calendar is changed there; one already sent is said to be', async () => {
  const d = await event();
  drafts.put({ ...d, status: 'sent', link: { label: 'Open', open: 'event:77' } } as Draft);
  const p = await closedDraftPlan(d.id, { do: 'change', day: 'Friday' }, NOW);
  // The day as the draft tool's values write it, or the reason it was not read: never a new event.
  if (p.kind === 'draft') expect(p.draft.fields).toMatchObject({ eventId: '77' });
  else expect(p.text).toContain(CLOSED_ASK);
  const t = await closedDraftPlan(d.id, { do: 'change', time: '16:30' }, NOW);
  expect(t).toMatchObject({ kind: 'draft', draft: { fields: { eventId: '77' } } });
  if (t.kind === 'draft') expect(draftSummary(t.draft, 'ask')).toMatch(/Tap Save/);
  const m = { ...d, id: 'm', kind: 'message', status: 'sent', fields: { name: 'Bo', to: '1', text: 'hi', app: 'sms' } }; // prettier-ignore
  drafts.put(m as unknown as Draft);
  expect(await closedDraftPlan('m', { do: 'change', text: 'hello' }, NOW)).toMatchObject({
    kind: 'reply',
    text: CLOSED_DONE,
  });
});

it('nothing read asks for the whole thing; a card that is gone is not cancelled twice', async () => {
  const d = await event();
  drafts.cancel(d.id);
  const n = drafts.all().length;
  expect(await closedDraftPlan(d.id, null, NOW)).toMatchObject({ text: CLOSED_ASK });
  expect(await closedDraftPlan(d.id, { do: 'change' }, NOW)).toMatchObject({ text: CLOSED_ASK });
  expect(await closedDraftPlan(d.id, { do: 'cancel' }, NOW)).toMatchObject({ text: CLOSED_GONE });
  const bad = await closedDraftPlan(d.id, { do: 'change', time: 'whenever' }, NOW);
  expect(bad).toMatchObject({ kind: 'reply', text: expect.stringContaining(CLOSED_ASK) });
  expect(drafts.all().length).toBe(n);
});

it('a call that waited for OK keeps what it had, with what is new over it', () => {
  const c = { args: { what: 'water', when: 'tomorrow at 7pm' }, question: 'q' };
  expect(changedCall(c, { when: 'tomorrow at 8pm', what: '' })).toEqual({
    what: 'water',
    when: 'tomorrow at 8pm',
  });
  expect(changedCall(c, { what: 'water' })).toBeNull();
  expect(changedCall(c, null)).toBeNull();
  expect(changedCall(c, { what: 'x', unsure: 'when' })).toBeNull();
});

it('the clock time the reply says is read on its own', async () => {
  const says = (t: string) => async () => t;
  expect(await closedArgs('q', { do: 'change', time: '15:30' }, says('half past four'))).toEqual({
    do: 'change',
    time: '4:30',
  });
  expect(await closedArgs('q', { do: 'change', time: '16:30' }, says('half past four'))).toEqual({
    do: 'change',
    time: '16:30',
  });
  expect(await closedArgs('q', null, says('half before five'))).toMatchObject({ time: '4:30' });
  expect(await closedArgs('q', { do: 'change', day: 'Friday' }, says('none'))).toEqual({
    do: 'change',
    day: 'Friday',
  });
});

it('a time in digits is read as it stands, with no pass', async () => {
  const never = async () => {
    throw new Error('asked');
  };
  expect(await closedArgs('à 16h30', { do: 'change', time: '6:30' }, never)).toMatchObject({
    time: '16:30',
  });
  expect(await closedArgs('9:15', null, never)).toEqual({ do: 'change', time: '9:15' });
  // An hour in digits with its half in words goes to the reader of spoken times.
  expect(await closedArgs('5時半', null, async () => 'half past five')).toMatchObject({
    time: '5:30',
  });
});

it('a new day that could not be settled is asked for, and the reply is still about the card', async () => {
  const d = await event();
  drafts.cancel(d.id);
  closedCard.clear();
  const p = await closedDraftPlan(d.id, { do: 'change', day: '', unsure: 'Which day?' }, NOW);
  expect(p).toMatchObject({ kind: 'reply', text: 'Which day?' });
  expect(closedCard.take()).toMatchObject({ how: 'cancelled', draft: d.id });
});

it('a time the request has in digits is not taken for its date’s number', async () => {
  const got = { do: 'change', day: '2027-03-06', time: '14:00', ampm: 'pm' };
  expect(await closedArgs('plutôt samedi 6 mars à 14 h', got, async () => 'six')).toEqual(got);
});
