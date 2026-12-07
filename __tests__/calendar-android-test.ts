/**
 * The phone's calendars as Android lists them (rows as expo-calendar returns them on a phone with a
 * Google account): which are read, which take new events, which one a new event goes to, and that
 * the legacy API answers when the "next" one lists nothing usable. Pure logic in
 * integrations/calendar-logic.ts; the loading in integrations/calendar.ts with the module mocked.
 */
import { setIntegrationsNative } from '../src/integrations/native';
import {
  accessWord,
  type CalRow,
  calendarLine,
  canRead,
  canWrite,
  pickCalendar,
} from '../src/integrations/calendar-logic';

const ACCOUNT = 'sam@example.invalid';
const google = { type: 'com.google', name: ACCOUNT, isLocalAccount: false };

/** What a Pixel with one Google account and the default extras lists. */
const PIXEL: CalRow[] = [
  {
    id: '1',
    title: 'Holidays in United Kingdom',
    isPrimary: false,
    isVisible: true,
    isSynced: true,
    allowsModifications: false,
    accessLevel: 'read',
    ownerAccount: 'en.uk#holiday@group.v.calendar.google.com',
    source: google,
  },
  {
    id: '2',
    title: 'Birthdays',
    isPrimary: false,
    isVisible: true,
    isSynced: true,
    allowsModifications: false,
    accessLevel: 'read',
    ownerAccount: '#contacts@group.v.calendar.google.com',
    source: google,
  },
  {
    id: '3',
    title: ACCOUNT,
    isPrimary: true,
    isVisible: true,
    isSynced: true,
    allowsModifications: true,
    accessLevel: 'owner',
    ownerAccount: ACCOUNT,
    source: google,
  },
  {
    id: '4',
    title: 'Family',
    isPrimary: false,
    isVisible: true,
    isSynced: true,
    allowsModifications: true,
    accessLevel: 'contributor',
    ownerAccount: 'family@group.calendar.google.com',
    source: google,
  },
];

describe('which calendars are read and written', () => {
  it('reads every shown calendar, read-only ones too', () => {
    expect(PIXEL.filter(canRead).map((c) => c.id)).toEqual(['1', '2', '3', '4']);
  });

  it('skips a calendar the phone hides', () => {
    expect(canRead({ id: 'x', isVisible: false })).toBe(false);
    expect(canRead({ id: 'x' })).toBe(true); // a field the phone did not give is not a "no"
  });

  it('writes to owner, editor, contributor and root; not to read, respond, free/busy, none', () => {
    const w = (accessLevel: string | number) => canWrite({ id: 'x', accessLevel });
    expect(['owner', 'editor', 'contributor', 'root'].every(w)).toBe(true);
    expect(['read', 'respond', 'freebusy', 'override', 'none'].some(w)).toBe(false);
    expect([700, 600, 500, 800].every(w)).toBe(true);
    expect([200, 300, 100, 0].some(w)).toBe(false);
  });

  it('trusts the access level over allowsModifications, and the flag when there is no level', () => {
    expect(canWrite({ id: 'x', accessLevel: 'read', allowsModifications: true })).toBe(false);
    expect(canWrite({ id: 'x', accessLevel: 'owner', allowsModifications: false })).toBe(true);
    expect(canWrite({ id: 'x', allowsModifications: false })).toBe(false); // iPhone: no level
    expect(canWrite({ id: 'x', allowsModifications: true })).toBe(true);
    expect(canWrite({ id: 'x' })).toBe(true);
  });

  it('reads the level as a word or as the provider’s number', () => {
    expect(accessWord('Owner')).toBe('owner');
    expect(accessWord(700)).toBe('owner');
    expect(accessWord(500)).toBe('contributor');
    expect(accessWord(undefined)).toBe('');
    expect(accessWord(12345)).toBe('');
  });
});

describe('the calendar a new event goes to', () => {
  it('is the primary one, not the first listed or a read-only one', () => {
    expect(pickCalendar(PIXEL)?.id).toBe('3');
  });

  it('is the account’s own calendar when none says it is primary', () => {
    const rows = PIXEL.map((c) => ({ ...c, isPrimary: false }));
    expect(pickCalendar(rows)?.id).toBe('3'); // owner level, synced, a real account
  });

  it('is a contributor calendar when it is the only one that takes events', () => {
    expect(pickCalendar(PIXEL.filter((c) => c.id !== '3'))?.id).toBe('4');
  });

  it('prefers the synced Google calendar to a local one, and a shown one to a hidden one', () => {
    const local: CalRow = {
      id: '9',
      title: 'Phone',
      isPrimary: false,
      isVisible: true,
      isSynced: true,
      accessLevel: 'owner',
      ownerAccount: 'Phone',
      source: { type: 'LOCAL', name: 'Phone', isLocalAccount: true },
    };
    expect(pickCalendar([local, ...PIXEL])?.id).toBe('3');
    const hiddenPrimary = PIXEL.map((c) => (c.id === '3' ? { ...c, isVisible: false } : c));
    expect(pickCalendar(hiddenPrimary)?.id).toBe('4');
  });

  it('uses a hidden calendar rather than saying none takes events', () => {
    expect(pickCalendar([{ id: '5', accessLevel: 'owner', isVisible: false }])?.id).toBe('5');
  });

  it('is none when nothing takes events', () => {
    expect(pickCalendar(PIXEL.slice(0, 2))).toBeNull();
    expect(pickCalendar([])).toBeNull();
  });

  it('works on iPhone rows (no access level)', () => {
    const rows: CalRow[] = [
      { id: 'a', title: 'Subscribed', allowsModifications: false },
      { id: 'b', title: 'Home', allowsModifications: true, isPrimary: false },
      { id: 'c', title: 'Work', allowsModifications: true, isPrimary: true },
    ];
    expect(pickCalendar(rows)?.id).toBe('c');
    expect(pickCalendar(rows.slice(0, 2))?.id).toBe('b');
  });

  it('keeps the first writable iPhone calendar whatever its account (no Android account types)', () => {
    const rows: CalRow[] = [
      { id: 'a', allowsModifications: true, source: { type: 'local', isLocalAccount: true } },
      { id: 'b', allowsModifications: true, source: { type: 'calDAV', name: 'iCloud' } },
    ];
    expect(pickCalendar(rows)?.id).toBe('a');
  });
});

describe('the log line for a calendar', () => {
  it('holds the flags and the account type, never a name', () => {
    const line = calendarLine(PIXEL[2]);
    expect(line).toBe(
      'visible=1 modifiable=1 access=owner source=com.google primary=1 synced=1 read=1 write=1',
    );
    expect(line).not.toContain(ACCOUNT);
    expect(calendarLine({ id: 'x' })).toContain('visible=? modifiable=? access=-');
    expect(calendarLine({ id: 'x', source: { type: 'a b/c@d' } })).toContain('source=abcd ');
  });
});

// ---- Loading: the next API, then the legacy one on Android ----

const mockApi = {
  next: [] as Record<string, unknown>[],
  nextThrows: false,
  nextEvents: [] as Record<string, unknown>[],
  legacy: [] as Record<string, unknown>[],
  legacyEvents: [] as Record<string, unknown>[],
  legacyThrows: false,
  created: [] as { via: string; calendar: string; title: string }[],
  asked: [] as string[],
};

const mockOs = { OS: 'android' };

jest.mock('react-native', () => ({
  Platform: {
    get OS() {
      return mockOs.OS;
    },
  },
  Linking: {},
}));
jest.mock('expo', () => ({ requireOptionalNativeModule: () => null }));
jest.mock('../src/integrations/open-item', () => ({ markGone: () => {} }));
jest.mock('expo-calendar', () => ({
  EntityTypes: { EVENT: 'event' },
  getCalendarPermissions: async () => ({ status: 'granted' }),
  requestCalendarPermissions: async () => ({ status: 'granted' }),
  getCalendars: async () => {
    if (mockApi.nextThrows) throw new Error('Calendars could not be found');
    return mockApi.next.map((c) => ({
      ...c,
      createEvent: async (d: { title: string }) => {
        mockApi.created.push({ via: 'next', calendar: String(c.id), title: d.title });
        return { id: '900', createAttendee: async () => {} };
      },
    }));
  },
  listEvents: async (ids: string[]) => {
    mockApi.asked.push(`next ${ids.join(',')}`);
    return mockApi.nextEvents;
  },
}));
jest.mock('expo-calendar/legacy', () => ({
  EntityTypes: { EVENT: 'event' },
  getCalendarsAsync: async () => {
    if (mockApi.legacyThrows) throw new Error('Calendars could not be found');
    return mockApi.legacy;
  },
  getEventsAsync: async (ids: string[]) => {
    mockApi.asked.push(`legacy ${ids.join(',')}`);
    return mockApi.legacyEvents;
  },
  createEventAsync: async (calendar: string, d: { title: string }) => {
    mockApi.created.push({ via: 'legacy', calendar, title: d.title });
    return '901';
  },
}));

const DAY = 86_400_000;
const at = (h: number) => new Date(2026, 11, 8, h).toISOString();
const event = (id: string, calendarId: string, title: string, h: number) => ({
  id,
  calendarId,
  title,
  startDate: at(h),
  endDate: at(h + 1),
  allDay: false,
  location: null,
});

beforeEach(() => {
  Object.assign(mockApi, {
    next: [],
    nextThrows: false,
    legacyThrows: false,
    nextEvents: [],
    legacy: [],
    legacyEvents: [],
    created: [],
    asked: [],
  });
  mockOs.OS = 'android';
  setIntegrationsNative(null);
  jest.spyOn(console, 'log').mockImplementation(() => {});
});

/* eslint-disable @typescript-eslint/no-require-imports */
const calendar = () =>
  require('../src/integrations/calendar') as typeof import('../src/integrations/calendar');
/* eslint-enable @typescript-eslint/no-require-imports */
const week = (from = new Date(2026, 11, 7).getTime()) => [from, from + 7 * DAY] as const;

describe('reading the week on Android', () => {
  it('lists events of the shown calendars through the next API', async () => {
    mockApi.next = PIXEL;
    mockApi.nextEvents = [event('e1', '3', 'Dentist', 10), event('e2', '1', 'Bank holiday', 0)];
    const events = await calendar().listEvents(...week());
    expect(events.map((e) => [e.title, e.calendar])).toEqual([
      ['Bank holiday', 'Holidays in United Kingdom'],
      ['Dentist', ACCOUNT],
    ]);
    expect(mockApi.asked).toEqual(['next 1,2,3,4']);
  });

  it('asks the legacy API when the next one lists no calendar', async () => {
    mockApi.legacy = PIXEL;
    mockApi.legacyEvents = [event('e1', '3', 'Dentist', 10)];
    const events = await calendar().listEvents(...week());
    expect(events.map((e) => e.title)).toEqual(['Dentist']);
    expect(mockApi.asked).toEqual(['legacy 1,2,3,4']);
  });

  it('asks the legacy API when the next one fails', async () => {
    mockApi.nextThrows = true;
    mockApi.legacy = PIXEL;
    mockApi.legacyEvents = [event('e1', '4', 'Pottery', 18)];
    expect((await calendar().listEvents(...week())).map((e) => e.title)).toEqual(['Pottery']);
  });

  it('asks the legacy API when the next one finds calendars but none shown', async () => {
    mockApi.next = PIXEL.map((c) => ({ ...c, isVisible: false }));
    mockApi.legacy = PIXEL;
    mockApi.legacyEvents = [event('e1', '3', 'Dentist', 10)];
    expect((await calendar().listEvents(...week())).length).toBe(1);
  });

  it('asks the legacy API for events when the next one finds none', async () => {
    mockApi.next = PIXEL;
    mockApi.legacy = PIXEL;
    mockApi.legacyEvents = [event('e1', '3', 'Dentist', 10)];
    expect((await calendar().listEvents(...week())).length).toBe(1);
    expect(mockApi.asked).toEqual(['next 1,2,3,4', 'legacy 1,2,3,4']);
  });

  it('is empty when the week has nothing, in both', async () => {
    mockApi.next = PIXEL;
    mockApi.legacy = PIXEL;
    expect(await calendar().listEvents(...week())).toEqual([]);
  });

  it('on iPhone does not try the legacy API', async () => {
    mockOs.OS = 'ios';
    mockApi.next = [];
    mockApi.legacy = PIXEL;
    mockApi.legacyEvents = [event('e1', '3', 'Dentist', 10)];
    expect(await calendar().listEvents(...week())).toEqual([]);
    expect(mockApi.asked).toEqual([]);
    mockApi.nextThrows = true;
    await expect(calendar().listEvents(...week())).rejects.toThrow('could not be found');
  });
});

const fields = {
  type: 'event' as const,
  title: 'Walrus lunch',
  start: new Date(2026, 11, 8, 13).getTime(),
  end: new Date(2026, 11, 8, 14).getTime(),
  allDay: false,
};

describe('adding an event on Android', () => {
  it('goes to the primary calendar through the next API', async () => {
    mockApi.next = [...PIXEL].reverse();
    const saved = await calendar().saveEvent(fields as never);
    expect(mockApi.created).toEqual([{ via: 'next', calendar: '3', title: 'Walrus lunch' }]);
    expect(saved).toEqual({ id: '900', calendar: ACCOUNT });
  });

  it('goes to the primary calendar through the legacy API when the next one lists none', async () => {
    mockApi.legacy = PIXEL;
    const saved = await calendar().saveEvent(fields as never);
    expect(mockApi.created).toEqual([{ via: 'legacy', calendar: '3', title: 'Walrus lunch' }]);
    expect(saved.id).toBe('901');
  });

  it('goes to a calendar the legacy API says takes events when the next one says none do', async () => {
    mockApi.next = PIXEL.map((c) => ({ ...c, accessLevel: undefined, allowsModifications: false }));
    mockApi.legacy = PIXEL;
    await calendar().saveEvent(fields as never);
    expect(mockApi.created[0]).toMatchObject({ via: 'legacy', calendar: '3' });
  });

  it('says so when no calendar takes events', async () => {
    mockApi.next = PIXEL.slice(0, 2);
    mockApi.legacy = PIXEL.slice(0, 2);
    await expect(calendar().saveEvent(fields as never)).rejects.toThrow(
      'No calendar on this phone accepts new events',
    );
  });

  it('lists the calendars that take events when a named one is not there', async () => {
    mockApi.next = PIXEL;
    await expect(
      calendar().saveEvent({ ...fields, calendar: 'Holidays' } as never),
    ).rejects.toThrow(`No calendar called "Holidays" (you have ${ACCOUNT}, Family)`);
  });

  it('goes to the named calendar', async () => {
    mockApi.next = PIXEL;
    await calendar().saveEvent({ ...fields, calendar: 'Family' } as never);
    expect(mockApi.created[0].calendar).toBe('4');
  });
});

/** The provider read directly: what a phone answers when one odd calendar breaks both expo APIs. */
const mockNative = (over: Record<string, unknown> = {}) => {
  const calls = { insert: [] as unknown[][], deleted: [] as string[], events: [] as string[][] };
  setIntegrationsNative({
    calendarList: () =>
      JSON.stringify([
        {
          id: '7',
          title: 'Tasks',
          accessLevel: 'owner',
          visible: true,
          synced: true,
          primary: false,
          ownerAccount: null,
          sourceType: 'com.google.tasks',
          sourceName: ACCOUNT,
        },
        {
          id: '8',
          title: ACCOUNT,
          accessLevel: 'owner',
          visible: true,
          synced: true,
          primary: true,
          ownerAccount: ACCOUNT,
          sourceType: 'com.google',
          sourceName: ACCOUNT,
        },
        {
          id: '9',
          title: 'Holidays',
          accessLevel: 'read',
          visible: true,
          synced: true,
          primary: false,
          ownerAccount: null,
          sourceType: 'com.google',
          sourceName: ACCOUNT,
        },
      ]),
    calendarEvents: (ids: string[]) => {
      calls.events.push(ids);
      return JSON.stringify([
        {
          id: 11,
          title: 'Dentist',
          start: 1,
          end: 2,
          allDay: false,
          location: '',
          notes: '',
          calendarId: 8,
          repeats: false,
        },
      ]);
    },
    calendarInsert: (...a: unknown[]) => {
      calls.insert.push(a);
      return '55';
    },
    calendarDelete: (id: string) => {
      calls.deleted.push(id);
      return true;
    },
    ...over,
  } as never);
  return calls;
};

describe('when both expo APIs fail on one odd calendar', () => {
  it('reads the week from the provider itself', async () => {
    mockApi.nextThrows = true;
    mockApi.legacyThrows = true;
    const calls = mockNative();
    const events = await calendar().listEvents(...week());
    expect(events.map((e) => [e.title, e.calendar])).toEqual([['Dentist', ACCOUNT]]);
    expect(calls.events).toEqual([['7', '8', '9']]);
  });

  it('reads from the provider when the expo APIs list nothing', async () => {
    mockNative();
    expect((await calendar().listEvents(...week())).length).toBe(1);
  });

  it('reads events from the provider when the calendars list but the events query throws', async () => {
    mockApi.next = PIXEL;
    mockApi.legacy = PIXEL;
    mockApi.nextEvents = [];
    const calls = mockNative();
    // the expo APIs list calendars and find no events; the provider's own query answers
    expect((await calendar().listEvents(...week())).map((e) => e.title)).toEqual(['Dentist']);
    expect(calls.events.length).toBe(1);
  });

  it('keeps the expo answer when it has events', async () => {
    mockApi.next = PIXEL;
    mockApi.nextEvents = [event('e1', '3', 'Dentist', 10)];
    const calls = mockNative();
    expect((await calendar().listEvents(...week())).length).toBe(1);
    expect(calls.events).toEqual([]);
  });

  it('adds the event to the primary calendar through the provider', async () => {
    mockApi.nextThrows = true;
    mockApi.legacyThrows = true;
    const calls = mockNative();
    const saved = await calendar().saveEvent({
      title: 'Walrus lunch',
      start: new Date(2026, 11, 9, 12).getTime(),
      end: new Date(2026, 11, 9, 13).getTime(),
      allDay: false,
      location: 'Pier',
      repeat: 'weekly',
      remind: 10,
    } as never);
    expect(saved).toEqual({ id: '55', calendar: ACCOUNT });
    expect(calls.insert[0].slice(0, 2)).toEqual(['8', 'Walrus lunch']);
    expect(calls.insert[0].slice(4, 5)).toEqual([false]);
    expect(calls.insert[0].slice(5, 6)).toEqual(['Pier']);
    expect(calls.insert[0].slice(7)).toEqual(['weekly', 10]);
    expect(mockApi.created).toEqual([]);
  });

  it('adds through the provider when the expo create call throws', async () => {
    mockApi.next = PIXEL.map((c) => ({ ...c }));
    const exp = jest.requireMock('expo-calendar') as { getCalendars: () => Promise<unknown[]> };
    const orig = exp.getCalendars;
    exp.getCalendars = async () =>
      (await orig()).map((c) => ({
        ...(c as object),
        createEvent: async () => {
          throw new Error('Invalid column');
        },
      }));
    const calls = mockNative();
    try {
      const saved = await calendar().saveEvent({
        title: 'Walrus lunch',
        start: 1,
        end: 2,
        allDay: false,
        location: '',
      } as never);
      expect(saved.id).toBe('55');
      expect(calls.insert[0][0]).toBe('3');
    } finally {
      exp.getCalendars = orig;
    }
  });

  it('is not used on iPhone', async () => {
    mockOs.OS = 'ios';
    mockApi.nextThrows = true;
    const calls = mockNative();
    await expect(calendar().listEvents(...week())).rejects.toThrow();
    expect(calls.events).toEqual([]);
  });

  it('still says nothing is there when the provider has no usable calendar', async () => {
    mockApi.nextThrows = true;
    mockApi.legacyThrows = true;
    mockNative({ calendarList: () => '[]' });
    expect(await calendar().listEvents(...week())).toEqual([]);
  });
});
