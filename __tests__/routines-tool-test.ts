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
import { addRoutine, listRoutines, setRoutinesStore } from '@/engine/routines-store';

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
      'Set up this routine? Weekdays at 08:00: tell me the weather.',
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
      'Set up this routine? Every day at 18:00: give me a recap of my day.',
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
