/**
 * Replies say only what happened: the Contacts screen is said to be open only when it opened, a
 * new event's card says what the sending setting does next, and the event lasts as long as said.
 */
import { addContact, draftSummary, drafts, planIntent } from '../src/engine/actions';
import { launchOutcome } from '../src/engine/launch-logic';
import { eventMinutes, matchEvents } from '../src/integrations/calendar-logic';
import { isGone, markGone } from '../src/integrations/open-item';
import { setPrefsStore } from '../src/integrations/prefs';

const mockForm = { result: 'open' as 'open' | 'fail' | 'saved', asked: 0, card: false };
const mockSave = jest.fn(async (n: { name: string }) =>
  mockForm.card ? { kind: 'reply' as const, text: `Tap Save on the card to add ${n.name}.` } : null,
);

jest.mock('../src/engine/llm', () => ({ askLlm: jest.fn() }));
jest.mock('@op-engineering/op-sqlite', () => ({ open: jest.fn() }));
jest.mock('../src/engine/settings', () => ({
  getSettings: () => ({ actionSend: 'countdown' }),
  updateSettings: () => {},
}));
jest.mock('../src/integrations/google-tasks', () => ({ syncGoogleTasks: async () => 0 }));
jest.mock('../src/memory/followups', () => ({ onFollowupsChange: () => () => {} }));
jest.mock('../src/memory/outbox', () => ({}));
jest.mock('../src/integrations/contacts', () => ({ findContact: async () => null }));
jest.mock('../src/memory/sources', () => ({}));
jest.mock('../src/integrations/calendar', () => ({}));
jest.mock('../src/integrations/contact-edit', () => ({
  planSaveContact: (n: { name: string }) => mockSave(n),
  presentNewContact: () => {
    mockForm.asked++;
    if (mockForm.result === 'fail') return Promise.reject(new Error('No activity'));
    if (mockForm.result === 'saved') return Promise.resolve(true);
    return new Promise(() => {}); // open until the user closes it
  },
}));

beforeEach(() => {
  drafts.clear();
  const m = new Map<string, string>();
  setPrefsStore({ get: (k) => m.get(k) ?? null, set: (k, v) => void m.set(k, v) });
});

describe('a screen another app shows', () => {
  it('open while it has not failed within moments; closed or failed when it settles', async () => {
    expect(await launchOutcome(new Promise(() => {}), 5)).toEqual({ state: 'open' });
    expect(await launchOutcome(Promise.resolve(true), 5)).toEqual({ state: 'closed', value: true });
    const e = new Error('x');
    expect(await launchOutcome(Promise.reject(e), 5)).toEqual({ state: 'failed', error: e });
  });
});

describe('add contact', () => {
  it('a card that saves directly comes first, with every detail that was said', async () => {
    mockForm.card = true;
    const asked = mockForm.asked;
    expect(
      await addContact('Zed Testperson', '01632 960001', '', { birthday: '12 March' }),
    ).toEqual({ kind: 'reply', text: 'Tap Save on the card to add Zed Testperson.' });
    expect(mockSave).toHaveBeenLastCalledWith({
      name: 'Zed Testperson',
      phone: '01632 960001',
      email: '',
      address: '',
      birthday: { day: 12, month: 3 },
    });
    expect(mockForm.asked).toBe(asked);
    mockForm.card = false;
  });

  it('no card (no permission to write): says the Contacts app is open only when it opened', async () => {
    jest.useFakeTimers();
    mockForm.result = 'open';
    const p = addContact('Zed Testperson', '01632 960001', '');
    await jest.advanceTimersByTimeAsync(2000);
    expect(await p).toEqual({
      kind: 'reply',
      done: true,
      text: 'Your Contacts app is open with Zed Testperson (01632 960001) filled in, so tap Save there to keep it.',
    });
    jest.useRealTimers();
    mockForm.result = 'saved';
    expect(await addContact('Zed Testperson', '01632 960001', '')).toMatchObject({
      text: 'Saved Zed Testperson (01632 960001) in your contacts.',
    });
  });

  it("no card and the Contacts app doesn't open: says so and where to allow it", async () => {
    mockForm.result = 'fail';
    expect(await addContact('Amy Pond', '', 'amy@example.org')).toMatchObject({
      done: false,
      text: expect.stringMatching(/^I couldn't open your Contacts app to save Amy Pond/),
    });
  });
});

describe('a new event', () => {
  const now = new Date(2026, 10, 30, 10, 0);
  const start = new Date(2026, 11, 15, 15, 0).getTime();

  it('lasts as long as said: the filled minutes, else said in the time words, else an hour', () => {
    expect(eventMinutes(30, '15 Dec 2026 3pm')).toBe(30);
    expect(eventMinutes(undefined, '15 Dec 2026 3pm for 30 minutes')).toBe(30);
    expect(eventMinutes(undefined, 'Friday 3pm for an hour and a half')).toBe(90);
    expect(eventMinutes(undefined, 'Friday 3pm for 2 hours')).toBe(120);
    expect(eventMinutes(undefined, 'Friday for half an hour')).toBe(30);
    expect(eventMinutes(0, 'Friday 3pm')).toBe(60);
    expect(eventMinutes(99999, 'Friday 3pm')).toBe(60);
  });

  it("the card's sentence says what happens next under each sending setting", async () => {
    const p = await planIntent(
      {
        type: 'event',
        title: 'Sidekick test',
        start,
        end: start + 30 * 60_000,
        allDay: false,
        location: '',
      },
      now,
    );
    if (p?.kind !== 'draft') throw new Error('no draft');
    expect(p.draft.fields).toMatchObject({ end: start + 30 * 60_000 });
    expect(draftSummary(p.draft, 'ask')).toBe("Here's the event. Tap Add when it looks right.");
    expect(draftSummary(p.draft, 'countdown')).toBe(
      "Here's the event; it's added in 5 seconds unless you tap Cancel.",
    );
    expect(draftSummary(p.draft, 'instant')).toBe('Adding the event to your calendar now.');
    // The card says what autoSend really does: with approvals on (the default) an event waits
    // for the tap, and a message, email or call always does.
    expect(draftSummary(p.draft)).toBe("Here's the event. Tap Add when it looks right.");
    const msg = {
      id: 'm',
      kind: 'message',
      title: 'Message to Sam',
      fields: { name: 'Sam', to: '+44', text: 'Hi', app: 'sms' },
      integration: 'messages',
      status: 'draft',
      at: 0,
    } as unknown as Parameters<typeof draftSummary>[0];
    expect(draftSummary(msg)).not.toMatch(/seconds|now/);
  });
});

describe('finding an event by the words said', () => {
  const ev = (id: string, title: string) => ({ id, title });
  it('tolerates extra words and a typo, and prefers the title said most fully', () => {
    const list = [ev('a', 'Sidekick test'), ev('b', 'Sidekick launch event'), ev('c', 'Dentist')];
    expect(matchEvents(list, 'Sidekick test event').map((e) => e.id)).toEqual(['a']);
    expect(matchEvents(list, 'dentsit').map((e) => e.id)).toEqual(['c']);
    expect(matchEvents(list, 'haircut')).toEqual([]);
  });

  it("a deleted event's Open button goes", () => {
    expect(isGone('event:x1')).toBe(false);
    markGone(['event:x1']);
    expect(isGone('event:x1')).toBe(true);
  });
});
