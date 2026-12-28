/**
 * Routines by asking (phone, vc13): "Every weekday at 8am, tell me the weather" gave today's
 * weather and set nothing up; "What routines do I have?" read out the to-dos. The routine tool
 * sets one up after a card that shows the schedule and the action, lists them, and deletes after
 * a card that says which.
 */
import { Platform } from 'react-native';

import { resetContinue } from '@/engine/continue-request';
import { notices } from '@/engine/notices';
import { routineTool } from '@/engine/routines-tool';
import { addRoutine, deleteRoutine, listRoutines, setRoutinesStore } from '@/engine/routines-store';

jest.mock('@/engine/settings', () => ({ getSettings: () => ({}), updateSettings: () => {} }));
jest.mock('@/engine/activity', () => ({ record: jest.fn() }));
let mockLocationOn = false;
jest.mock('@/engine/location-track', () => ({ hasLocationPermission: () => mockLocationOn }));
jest.mock('@/integrations/open-item', () => ({
  screenLink: (label: string, href: string) => ({ label, open: `href:${href}` }),
}));

const NOW = new Date(2026, 10, 30, 9, 0);
const ask = jest.fn(async (_p: string, _s: string, _n: number) => '');

function memStore() {
  const m = new Map<string, string>();
  return { get: (k: string) => m.get(k) ?? null, set: (k: string, v: string) => void m.set(k, v) };
}
const cards = () => notices.all.filter((n) => n.kind === 'decision');
const tap = (label: string) => {
  const c = cards().find((n) => n.actions?.some((a) => a.label === label))!;
  notices.act(c.key, 'go', Date.now() + 60_000);
};
const flush = () => new Promise((r) => setTimeout(r, 0));

beforeAll(() => {
  Platform.OS = 'android';
});
afterAll(() => {
  Platform.OS = 'ios';
});
beforeEach(() => {
  resetContinue();
  notices.all.forEach((n) => notices.dismiss(n.key));
  setRoutinesStore(memStore(), {
    setPlan: () => {},
    canExact: () => true,
    openExactSettings: () => {},
  });
  ask.mockReset();
  ask.mockResolvedValue('');
});

describe('setting one up', () => {
  it('shows the schedule and the action on a card and saves nothing until it is tapped', async () => {
    const out = await routineTool(
      { do: 'add', when: 'every weekday at 8am', instruction: 'tell me the weather' },
      'Every weekday at 8am, tell me the weather',
      ask,
      NOW,
    );
    expect(out).toMatchObject({ kind: 'reply' });
    expect((out as { text: string }).text).toMatch(/^Weekdays at 08:00, I’ll tell you the weather/);
    expect(cards().map((n) => n.text)).toEqual([
      'Set up this routine? Monday to Friday; first Tuesday, December 1, 2026, 8:00 AM: tell me the weather.',
    ]);
    expect(listRoutines()).toEqual([]);
    tap('Set up');
    await flush();
    expect(listRoutines()).toMatchObject([
      { action: 'tell me the weather', when: { type: 'weekly', days: [1, 2, 3, 4, 5], hour: 8 } },
    ]);
  });

  it('a notification trigger is described on the card; a place says so when location is off', async () => {
    const n = await routineTool(
      {
        do: 'add',
        when: 'when a notification about my parcel arrives',
        instruction: 'tell me what it says',
      },
      'When a notification about my parcel arrives, tell me what it says',
      ask,
      NOW,
    );
    expect((n as { text: string }).text).toMatch(
      /^When a notification about my parcel arrives, I’ll tell you what it says/,
    );
    expect(cards().at(-1)!.text).toBe(
      'Set up this routine? When a notification about my parcel arrives: tell me what it says.',
    );
    const place = { do: 'add', when: 'when I get home', instruction: 'tell me my to-dos' };
    const off = await routineTool(place, 'When I get home tell me my to-dos', ask, NOW);
    expect((off as { text: string }).text).toMatch(/Location is not allowed for Sidekick yet/);
    mockLocationOn = true;
    const on = await routineTool(place, 'When I get home tell me my to-dos', ask, NOW);
    expect((on as { text: string }).text).not.toMatch(/Location/);
    mockLocationOn = false;
  });

  it('reads the request itself when the words given are not a schedule', async () => {
    await routineTool(
      { do: 'add', when: '', instruction: '' },
      'Every day at 6pm give me a recap of my day',
      ask,
      NOW,
    );
    expect(cards()[0].text).toBe(
      'Set up this routine? every day; first Monday, November 30, 2026, 6:00 PM: give me a recap of my day.',
    );
  });

  it('asks when there is no schedule to read, and sets nothing up Off the record', async () => {
    const none = await routineTool(
      { do: 'add', when: '', instruction: 'tell me a joke' },
      'Tell me a joke',
      ask,
      NOW,
    );
    expect((none as { text: string }).text).toMatch(/^When should I do it/);
    const off = await routineTool(
      { do: 'add', when: 'every day at 7am', instruction: 'brief me' },
      'Every day at 7am brief me',
      ask,
      NOW,
      true,
    );
    expect((off as { text: string }).text).toMatch(/^Off the record nothing is saved/);
    expect(cards()).toEqual([]);
  });
});

describe('listing and deleting', () => {
  it('lists the routines, not the to-dos', async () => {
    addRoutine(
      'x',
      { type: 'daily', hour: 18, minute: 0 },
      'give me a recap of my day',
      NOW.getTime(),
    );
    const out = await routineTool(
      { do: 'show', when: '', instruction: '' },
      'What routines do I have?',
      ask,
      NOW,
    );
    expect(ask.mock.calls[0][0]).toContain('Every day at 18:00: give me a recap of my day');
    expect((out as { text: string }).text).toBe('Every day at 18:00: give me a recap of my day');
  });

  it('deletes the one the model picked, after a card that names it', async () => {
    addRoutine(
      'a',
      { type: 'daily', hour: 18, minute: 0 },
      'give me a recap of my day',
      NOW.getTime(),
    );
    addRoutine('b', { type: 'daily', hour: 8, minute: 0 }, 'tell me the weather', NOW.getTime());
    ask.mockResolvedValue('{"items":[2]}');
    const out = await routineTool(
      { do: 'delete', when: '', instruction: 'weather' },
      'Delete my weather routine',
      ask,
      NOW,
    );
    expect((out as { text: string }).text).toMatch(
      /^That is 1 routine: “Every day at 08:00: tell me the weather”/,
    );
    expect(cards()[0].text).toBe(
      'Delete 1 routine: “Every day at 08:00: tell me the weather”? This can’t be undone.',
    );
    expect(listRoutines()).toHaveLength(2);
    tap('Delete');
    await flush();
    expect(listRoutines().map((r) => r.action)).toEqual(['give me a recap of my day']);
    expect(notices.all.some((n) => n.text === 'Deleted 1 routine.')).toBe(true);
  });
});

describe('monthly routines and ends (plan audit 21 Dec, rm-monthly-recurrence)', () => {
  it('a day of every month is set up as a monthly schedule, shown on the card', async () => {
    const out = await routineTool(
      { do: 'add', when: 'on the 1st of every month at 9am', instruction: 'tell me my budget' },
      'On the first of every month at 9am, tell me my budget',
      ask,
      NOW,
    );
    expect((out as { text: string }).text).toMatch(
      /^Every month on the 1st at 09:00, I’ll tell you your budget/,
    );
    expect(cards().at(-1)!.text).toBe(
      'Set up this routine? every month on day 1; first Tuesday, December 1, 2026, 9:00 AM: tell me my budget.',
    );
    tap('Set up');
    await flush();
    expect(listRoutines().at(-1)).toMatchObject({
      action: 'tell me my budget',
      when: { type: 'monthly', day: 1, hour: 9, minute: 0 },
    });
  });

  it('an end is kept with the schedule and shown; its words are not read as the start', async () => {
    const out = await routineTool(
      {
        do: 'add',
        when: 'every day at 7am until 31 January',
        instruction: 'tell me the weather',
        until: '31 January',
      },
      'Every day at 7am until 31 January, tell me the weather',
      ask,
      NOW,
    );
    expect((out as { text: string }).text).toMatch(/^Every day at 07:00 until .*Jan/);
    tap('Set up');
    await flush();
    const r = listRoutines().at(-1)!;
    expect(r.when).toMatchObject({ type: 'daily', hour: 7, minute: 0 });
    expect(new Date(r.when.until!)).toEqual(new Date(2027, 0, 31, 23, 59, 59, 999));
  });

  it('a trigger routine can end too', async () => {
    await routineTool(
      {
        do: 'add',
        when: 'when the phone starts charging',
        instruction: 'tell me my to-dos',
        until: 'next Friday',
      },
      'When I plug in my phone tell me my to-dos, until next Friday',
      ask,
      NOW,
    );
    expect(cards().at(-1)!.text).toMatch(
      /^Set up this routine\? When the phone starts charging until .*: tell me my to-dos\.$/,
    );
  });

  it('an end it cannot read, or one before the first time, is asked about', async () => {
    const unread = await routineTool(
      { do: 'add', when: 'every day at 7am', instruction: 'tell me the weather', until: 'soonish' },
      'Every day at 7am tell me the weather for a while',
      ask,
      NOW,
    );
    expect((unread as { text: string }).text).toBe(
      'When should the routine stop? Say a day, e.g. 31 March.',
    );
    const early = await routineTool(
      {
        do: 'add',
        when: 'on the 15th of every month at 9am',
        instruction: 'remind me to pay the bill',
        until: 'today',
      },
      'On the 15th of every month at 9am remind me to pay the bill, until today',
      ask,
      NOW,
    );
    expect((early as { text: string }).text).toMatch(/comes before the first time/);
  });

  it('an end left in when, with until empty, is the end and not part of the action', async () => {
    const out = await routineTool(
      {
        do: 'add',
        when: 'every morning at 7 until the end of March',
        instruction: 'tell me the weather',
      },
      'Every morning at 7 until the end of March, tell me the weather',
      ask,
      NOW,
    );
    expect((out as { text: string }).text).toMatch(/^Every day at 07:00 until .*Mar/);
    expect(cards().at(-1)!.text).toMatch(/: tell me the weather\.$/);
    tap('Set up');
    await flush();
    const r = listRoutines().at(-1)!;
    expect(r.action).toBe('tell me the weather');
    expect(new Date(r.when.until!)).toEqual(new Date(2027, 2, 31, 23, 59, 59, 999));
  });

  it('when words left over that are no time stay in the action', async () => {
    await routineTool(
      { do: 'add', when: 'every day at 7am in the kitchen', instruction: 'tell me the weather' },
      'Every day at 7am in the kitchen tell me the weather',
      ask,
      NOW,
    );
    expect(cards().at(-1)!.text).not.toMatch(/until/);
  });

  it('two set up in the same moment have their own ids, so deleting one keeps the other', () => {
    const random = jest.spyOn(Math, 'random').mockReturnValue(0.5);
    try {
      const at = NOW.getTime();
      addRoutine('a', { type: 'daily', hour: 18, minute: 0 }, 'read the news', at);
      addRoutine('b', { type: 'daily', hour: 8, minute: 0 }, 'tell me the weather', at);
      const [first, second] = listRoutines();
      expect(second.id).not.toBe(first.id);
      deleteRoutine(second.id);
      expect(listRoutines().map((r) => r.action)).toEqual(['read the news']);
    } finally {
      random.mockRestore();
    }
  });
});
