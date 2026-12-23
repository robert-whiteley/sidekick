import {
  addContact,
  contactNumber,
  drafts,
  planDeleteEvents,
  moveEventTo,
  noEventNamed,
  planIntent,
  readCalendar,
  runAction,
} from '../src/engine/actions';
import { notices } from '../src/engine/notices';
import {
  beginRequest,
  endRequest,
  resetContinue,
  setRerunner,
} from '../src/engine/continue-request';
import type { CalEvent } from '../src/integrations/calendar-logic';
import { setPrefsStore } from '../src/integrations/prefs';

const mockCal = {
  status: 'undetermined',
  events: [] as CalEvent[],
  deleted: [] as string[],
  found: null as null | Record<string, unknown>,
};
const mockSettings = { actionSend: 'ask', sourceContacts: false, sourceCalendar: false };

jest.mock('../src/engine/llm', () => ({ askLlm: jest.fn() }));
jest.mock('@op-engineering/op-sqlite', () => ({ open: jest.fn() }));
jest.mock('../src/engine/settings', () => ({
  getSettings: () => mockSettings,
  updateSettings: (p: object) => Object.assign(mockSettings, p),
}));
jest.mock('../src/integrations/google-tasks', () => ({ syncGoogleTasks: async () => 0 }));
jest.mock('../src/memory/followups', () => ({ onFollowupsChange: () => () => {} }));
jest.mock('../src/memory/outbox', () => ({}));
jest.mock('../src/integrations/contacts', () => ({ findContact: async () => null }));
jest.mock('../src/memory/sources', () => ({
  syncNow: jest.fn(async () => 1),
  contactDetails: async (n: string) => `${n}: 0123.`,
  contactLinks: async (n: string) => [{ label: `Open ${n} in Contacts`, open: 'contact:7' }],
}));
jest.mock('expo-contacts', () => ({
  getPermissionsAsync: async () => ({ status: 'undetermined', canAskAgain: true }),
  requestPermissionsAsync: async () => ({ status: 'granted' }),
}));
jest.mock('expo-calendar', () => ({
  getCalendarPermissions: async () => ({ status: mockCal.status, canAskAgain: true }),
  requestCalendarPermissions: async () => {
    mockCal.status = 'granted';
    return { status: 'granted' };
  },
}));
jest.mock('../src/integrations/calendar', () => ({
  calendarAllowed: async () => mockCal.status === 'granted',
  listEvents: async (from: number, to: number) =>
    mockCal.events.filter((e) => e.start < to && e.end > from),
  deleteEvents: async (ids: string[]) => {
    mockCal.deleted.push(...ids);
    return { deleted: ids, failed: 0 };
  },
  saveEvent: async () => ({ id: 'new1', calendar: 'Personal' }),
  findEvent: async () => mockCal.found,
}));

// Sunday 29 November 2026, 10:00.
const now = new Date(2026, 10, 29, 10, 0);
const dentist: CalEvent = {
  id: 'e1',
  title: 'Dentist',
  start: new Date(2026, 10, 30, 15, 0).getTime(),
  end: new Date(2026, 10, 30, 16, 0).getTime(),
  allDay: false,
  location: '',
  calendar: 'Personal',
  repeats: false,
};
const flush = async () => {
  for (let i = 0; i < 10; i++) await new Promise((r) => setTimeout(r, 0));
};
const card = () => notices.all.filter((n) => n.key.startsWith('continue:')).at(-1);

let asked: string[];
beforeEach(() => {
  resetContinue();
  notices.all.forEach((n) => notices.dismiss(n.key));
  drafts.clear();
  asked = [];
  setRerunner((q) => asked.push(q));
  Object.assign(mockCal, { status: 'undetermined', events: [dentist], deleted: [] });
  mockSettings.sourceContacts = false;
  const m = new Map<string, string>();
  setPrefsStore({ get: (k) => m.get(k) ?? null, set: (k, v) => void m.set(k, v) });
});

it('without the permission: asks on a card, then the same request is asked again', async () => {
  beginRequest("What's on my calendar tomorrow?");
  const r = await readCalendar('tomorrow', '', now);
  endRequest();
  expect(r).toEqual({
    kind: 'reply',
    text: "Sidekick needs calendar permission to read your calendar. Tap Allow below and I'll carry on.",
  });
  expect(card()?.text).toBe(
    'To read your calendar, Sidekick needs calendar permission. Your events are read on this ' +
      'phone and never leave it.',
  );
  notices.act(card()!.key, 'go');
  await flush();
  await flush();
  expect(mockCal.status).toBe('granted');
  expect(asked).toEqual(["What's on my calendar tomorrow?"]);
});

it('with it: says what is on, with a button that opens each event', async () => {
  mockCal.status = 'granted';
  const r = await readCalendar('tomorrow', '', now);
  if (r?.kind !== 'reply') throw new Error();
  expect(r.text).toMatch(/^1 event in your calendar tomorrow:\n• 3:00\sPM to 4:00\sPM: Dentist/);
  expect(r.links).toEqual([{ label: 'Open Dentist', open: 'event:e1' }]);
  expect(card()).toBeUndefined();
  // A named event with no day: looked for over the coming year.
  const named = await readCalendar('', 'dentist appointment', now);
  expect(named).toMatchObject({ text: expect.stringMatching(/in the coming year for "dentist/) });
  // A named thing that is not in the calendar: left to the normal answer (memory).
  expect(await readCalendar('', 'car registration', now)).toBeNull();
  // A day said and a name that matches nothing: the day's events are listed.
  const day = await readCalendar('tomorrow', "what's on my calendar", now);
  expect(day).toMatchObject({
    text: expect.stringMatching(/Nothing in my calendar matched.*Dentist/s),
  });
  expect(await readCalendar('today', '', now)).toMatchObject({
    text: 'Nothing in your calendar today.',
    links: [],
  });
});

it('reads live once the permission is granted, whatever the memory data-source switch says', async () => {
  // Settings › Connections › Calendar (sourceCalendar) only copies events into memory for search;
  // it is off here, and the memory copy holds nothing.
  mockCal.status = 'granted';
  mockSettings.sourceCalendar = false;
  const { syncNow } = jest.requireMock('../src/memory/sources');
  syncNow.mockClear();
  const r = await readCalendar('tomorrow', '', now);
  if (r?.kind !== 'reply') throw new Error();
  expect(r.text).toMatch(/Dentist/);
  expect(syncNow).not.toHaveBeenCalled();
  mockSettings.sourceCalendar = true;
});

it('deletes only after the card, which lists exactly what goes', async () => {
  mockCal.status = 'granted';
  const t0 = Date.now();
  const r = await planDeleteEvents('dentist', 'tomorrow', now);
  expect(r).toMatchObject({
    text: expect.stringMatching(/Nothing is deleted until you tap Delete/),
  });
  expect(mockCal.deleted).toEqual([]);
  const c = card()!;
  expect(c.text).toMatch(
    /^Delete this event from your calendar\?\n• .*Dentist \(Personal calendar\)/,
  );
  expect(c.actions).toEqual([{ label: 'Delete', id: 'go' }]);
  // An approval card: not on a tap straight away.
  expect(notices.act(c.key, 'go', t0)).toBe(false);
  expect(mockCal.deleted).toEqual([]);
  notices.act(c.key, 'go', t0 + 5000);
  await flush();
  await flush();
  expect(mockCal.deleted).toEqual(['e1']);
  expect(notices.all.at(-1)?.text).toMatch(/^Deleted from your calendar: Dentist/);
  expect(asked).toEqual([]);
});

it('delete says when nothing matches or nothing was named', async () => {
  mockCal.status = 'granted';
  expect(await planDeleteEvents('haircut', '', now)).toMatchObject({
    text: 'I can\'t find "haircut" in your calendar.',
  });
  expect(await planDeleteEvents('', '', now)).toMatchObject({
    text: expect.stringMatching(/^Which event/),
  });
  expect(card()).toBeUndefined();
});

it('an added event says where it went and can be opened', async () => {
  mockCal.status = 'granted';
  const p = await planIntent(
    {
      type: 'event',
      title: 'Dentist',
      start: dentist.start,
      end: dentist.end,
      allDay: false,
      location: '',
    },
    now,
  );
  if (p?.kind !== 'draft') throw new Error();
  const done = await runAction(p.draft.id);
  expect(done.status).toBe('sent');
  expect(done.note).toMatch(/^Added to your Personal calendar: Dentist, Mon/);
  expect(done.link).toEqual({ label: 'Open in Calendar', open: 'event:new1' });
});

it('a number asked before contacts are connected: Allow connects them and carries on', async () => {
  beginRequest("What's Mia's number?");
  const r = await contactNumber('Mia');
  endRequest();
  expect(r).toMatchObject({ text: expect.stringMatching(/^I need your contacts/) });
  notices.act(card()!.key, 'go');
  await flush();
  await flush();
  await flush();
  expect(mockSettings.sourceContacts).toBe(true);
  expect(asked).toEqual(["What's Mia's number?"]);
  expect(await contactNumber('Mia')).toEqual({
    kind: 'reply',
    text: 'Mia: 0123.',
    links: [{ label: 'Open Mia in Contacts', open: 'contact:7' }],
  });
});

it('an event is renamed or moved on a card, saved only on Save', async () => {
  mockCal.status = 'granted';
  mockCal.found = { ...dentist };
  const p = await moveEventTo('dentist', '', now, { title: 'Hygienist' });
  if (p?.kind !== 'draft' || p.draft.kind !== 'event') throw new Error();
  expect(p.draft.title).toMatch(/^Change "Dentist", /);
  expect(p.draft.fields).toMatchObject({ title: 'Hygienist', start: dentist.start, eventId: 'e1' });
  const done = await runAction(p.draft.id);
  expect(done.note).toMatch(/^Updated in your Personal calendar: Hygienist/);
  // No new time and nothing else to change: asks.
  expect(await moveEventTo('dentist', '', now)).toMatchObject({
    text: expect.stringMatching(/^When should/),
  });
  mockCal.found = null;
});

it('a time of day alone keeps the event on its own day; a day said moves it there', async () => {
  mockCal.status = 'granted';
  mockCal.found = { ...dentist };
  const start = async (to: string) => {
    const p = await moveEventTo('dentist', to, now);
    if (p?.kind !== 'draft' || p.draft.kind !== 'event') throw new Error();
    return p.draft.fields.start;
  };
  expect(await start('at 4:00pm')).toBe(new Date(2026, 10, 30, 16, 0).getTime());
  expect(await start('Thursday at 4pm')).toBe(new Date(2026, 11, 3, 16, 0).getTime());
  expect(await start('Thursday')).toBe(new Date(2026, 11, 3, 15, 0).getTime());
  expect(await noEventNamed('dentist', now)).toBe(false);
  // None of that name: said, and which one is asked.
  mockCal.found = null;
  expect(await noEventNamed('dentist', now)).toBe(true);
  expect(await noEventNamed('', now)).toBe(false);
  expect(await moveEventTo('dentist', 'at 4:00pm', now)).toMatchObject({
    text: expect.stringMatching(/no event called “dentist”.*Which one/),
  });
  // No access: nothing is known of the calendar.
  mockCal.status = 'undetermined';
  expect(await noEventNamed('dentist', now)).toBe(false);
});

it('a new contact needs a number or an email before the Contacts screen opens', async () => {
  expect(await addContact('Priya Shah', '', '')).toEqual({
    kind: 'reply',
    text: "What is Priya Shah's number or email?",
  });
});
