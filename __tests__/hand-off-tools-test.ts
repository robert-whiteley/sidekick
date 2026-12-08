/**
 * The tools that hand over to the phone's own apps or read Sidekick's own record: the Camera
 * app, more pages of the phone's settings, what Sidekick did, and
 * the places near here. Each goes through runTool, where an action that was carried out is
 * also written to the record.
 */
import { setActivitySink } from '@/engine/activity';
import type { ActivityEntry } from '@/engine/activity-logic';
import { planIntent } from '@/engine/actions';
import { runTool } from '@/engine/tools';
import { PHONE_PAGES, toolByName, validateCall } from '@/engine/tools-logic';
import { setIntegrationsNative } from '@/integrations/native';
import { PANEL_NAMES } from '@/integrations/phone-controls-logic';
import { setPrefsStore } from '@/integrations/prefs';

declare const __dirname: string;

const mockOs = { OS: 'android' };
// The approval gate is tested in approval-test.ts; here every call passes it.
jest.mock('@/engine/approvals', () => ({ gateTool: async () => ({ ok: true, request: null }) }));
jest.mock('react-native', () => ({
  get Platform() {
    return mockOs;
  },
  Linking: { openURL: async () => {} },
  PermissionsAndroid: { check: async () => true },
}));
jest.mock('expo', () => ({ requireOptionalNativeModule: () => null }));
jest.mock('@/engine/llm', () => ({ askLlm: jest.fn() }));
jest.mock('@/engine/interpreter', () => ({}));
jest.mock('@/engine/quick-commands', () => ({ runParsedCommand: jest.fn() }));
jest.mock('@/engine/app-settings', () => ({}));
jest.mock('@/engine/actions', () => ({ planIntent: jest.fn() }));
jest.mock('@/engine/online-queue', () => ({ navigateOffline: async () => null }));
jest.mock('@/integrations/extras', () => ({ runExtra: jest.fn() }));
jest.mock('@/memory/store', () => ({}));
jest.mock('@op-engineering/op-sqlite', () => ({ open: jest.fn() }));
const mockSearch = jest.fn();
jest.mock('@/memory/activity', () => ({
  searchActivity: (q: object) => mockSearch(q),
  addActivity: jest.fn(),
}));
const mockNear = jest.fn();
jest.mock('@/engine/location', () => ({ nearbyPlaces: () => mockNear() }));
jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: { kvGet: () => null, kvSet: () => {} },
}));
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { extra: {} } } }));
jest.mock('expo-application', () => ({ nativeApplicationVersion: '2', nativeBuildVersion: '1' }));

const NOW = new Date(2026, 10, 29, 12, 0);
const ctx = { log: () => {}, now: NOW };
const rows: ActivityEntry[] = [];
const settle = () => new Promise((r) => setTimeout(r, 0));
const native = {
  openCamera: jest.fn((_mode: string) => true),
  openPanel: jest.fn((_kind: string) => true),
};

beforeEach(() => {
  rows.length = 0;
  mockOs.OS = 'android';
  Object.values(native).forEach((f) => f.mockClear());
  const kv = new Map<string, string>();
  setPrefsStore({ get: (k) => kv.get(k) ?? null, set: (k, v) => void kv.set(k, v) });
  setIntegrationsNative(native as never);
  setActivitySink(async (e) => void rows.push(e));
});
afterAll(() => setActivitySink(null));

describe('a note', () => {
  it('never from a routine (notes-test.ts has the rest)', async () => {
    expect(await runTool('note', { text: 'x' }, 'q', { ...ctx, routine: true }, NOW)).toBeNull();
    expect(
      await runTool('camera_app', { mode: 'photo' }, 'q', { ...ctx, routine: true }, NOW),
    ).toBeNull();
  });
});

describe('the Camera app', () => {
  it('opens in the mode asked for, and says so; iPhone says it cannot', async () => {
    for (const mode of ['photo', 'selfie', 'video']) {
      const out = await runTool('camera_app', { mode }, 'q', ctx, NOW);
      expect(native.openCamera).toHaveBeenLastCalledWith(mode);
      expect(out).toMatchObject({
        plan: { done: true, text: expect.stringMatching(/^Your Camera app is open/) },
      });
    }
    mockOs.OS = 'ios';
    expect(await runTool('camera_app', { mode: 'photo' }, 'q', ctx, NOW)).toMatchObject({
      plan: {
        done: false,
        text: expect.stringMatching(/^iPhone doesn’t let apps open the Camera app/),
      },
    });
    await settle();
    expect(rows.map((r) => [r.app, r.item, r.status])).toEqual([
      ['Camera', 'photo', 'done'],
      ['Camera', 'selfie', 'done'],
      ['Camera', 'video', 'done'],
      ['Camera', 'photo', 'failed'],
    ]);
  });
});

describe('pages of the phone’s settings', () => {
  it('every page the tool offers has a name and a request in the native module', async () => {
    const kt = jest
      .requireActual<{ readFileSync: (p: string, e: string) => string }>('fs')
      .readFileSync(
        `${__dirname}/../modules/sidekick-native/android/src/main/java/dev/sidekick/engine/integrations/PhoneControls.kt`,
        'utf8',
      );
    for (const page of PHONE_PAGES) {
      expect(PANEL_NAMES[page]).toBeTruthy();
      expect(kt).toContain(`"${page}" ->`);
    }
    expect(Object.keys(PANEL_NAMES).sort()).toEqual([...PHONE_PAGES].sort());
    const spec = toolByName('phone_setting')!;
    expect(
      validateCall({ tool: 'phone_setting', args: { setting: 'hotspot', on: true } }, [spec]).ok,
    ).toBe(true);
  });

  it('opens the page, says Android does not let apps flip the switch, and records it', async () => {
    // The real control runs (phone-controls.ts is not replaced in this file).
    const out = await runTool('phone_setting', { setting: 'hotspot', on: true }, 'q', ctx, NOW);
    expect(native.openPanel).toHaveBeenCalledWith('hotspot');
    expect(out).toMatchObject({
      plan: {
        done: true,
        text: 'Android only lets you turn on the hotspot yourself, so I opened the switch.',
      },
    });
    expect(await runTool('phone_setting', { setting: 'display' }, 'q', ctx, NOW)).toMatchObject({
      plan: { text: 'I opened the phone’s settings for the display.' },
    });
    await settle();
    expect(rows.map((r) => [r.kind, r.app, r.item])).toEqual([
      ['setting', 'Phone settings', 'hotspot, on yes'],
      ['setting', 'Phone settings', 'display'],
    ]);
  });
});

describe('what Sidekick did, and the places near here', () => {
  it('the activity tool searches the record and hands the model the rows', async () => {
    mockSearch.mockResolvedValue({
      rows: [
        {
          id: 1,
          at: NOW.getTime() - 3600e3,
          tool: 'event',
          kind: 'calendar',
          app: 'Calendar',
          item: 'Dentist',
          open: 'event:4',
          status: 'done',
          note: 'Added to Personal.',
          by: 'sidekick',
        },
      ],
      total: 1,
    });
    const from = NOW.getTime() - 7 * 86400e3;
    const out = await runTool(
      'activity',
      { from, kind: 'calendar', app: 'Calendar' },
      'q',
      ctx,
      NOW,
    );
    expect(mockSearch).toHaveBeenCalledWith({
      from,
      to: undefined,
      kind: 'calendar',
      app: 'Calendar',
      about: undefined,
      limit: 20,
    });
    if (out?.kind !== 'answer') throw new Error('not an answer');
    expect(out.data).toMatch(
      /\| event \| Calendar \| Dentist \| by Sidekick \| done: Added to Personal\./,
    );
    // Reading the record is not itself recorded.
    await settle();
    expect(rows).toEqual([]);
  });

  it('nearby: the rows of places for the model, or what to say without a location', async () => {
    mockNear.mockResolvedValueOnce({
      data: 'Places around…\n- Banbury | 5.2 km | north-east | 47,000\n',
    });
    expect(await runTool('location', { question: 'nearest_places' }, 'q', ctx, NOW)).toEqual({
      kind: 'answer',
      data: 'Places around…\n- Banbury | 5.2 km | north-east | 47,000\n',
    });
    mockNear.mockResolvedValueOnce({ text: "I can't get your location right now." });
    expect(await runTool('location', { question: 'nearest_places' }, 'q', ctx, NOW)).toEqual({
      kind: 'reply',
      text: "I can't get your location right now.",
    });
    expect(await runTool('location', { question: 'parked' }, 'q', ctx, NOW)).toEqual({
      kind: 'rules',
      text: 'where did I park',
    });
  });

  it('a tool that sets something at once is recorded where tools finish', async () => {
    jest.mocked(planIntent).mockResolvedValue({
      kind: 'reply',
      text: 'Alarm set for 07:00 in your Clock app.',
      done: true,
      links: [{ label: 'Open alarms', open: 'clock:alarms' }],
    });
    await runTool('alarm', { time: '07:00' }, 'q', ctx, NOW);
    await runTool('alarm', { time: '07:00' }, 'q', { ...ctx, offRecord: true }, NOW);
    await settle();
    expect(rows).toEqual([
      {
        at: NOW.getTime(),
        tool: 'alarm',
        kind: 'alarm',
        app: 'Clock',
        item: '07:00',
        open: 'clock:alarms',
        status: 'done',
        note: 'Alarm set for 07:00 in your Clock app.',
        by: 'sidekick',
      },
    ]);
  });
});

describe('validateCall keeps a choice that is the tool name', () => {
  it('remember with do=remember is valid, not "do missing"', () => {
    expect(
      validateCall({ tool: 'remember', args: { do: 'remember', fact: 'Parked on level 3' } }),
    ).toEqual({ ok: true, args: { do: 'remember', fact: 'Parked on level 3' } });
  });
  it('still drops the tool name as a free-text value', () => {
    expect(validateCall({ tool: 'open_app', args: { app: 'open_app' } }).ok).toBe(false);
  });
});

describe('a choice written as the reply key', () => {
  const ok = (args: Record<string, unknown>) =>
    validateCall({ tool: 'phone_setting', args }, [toolByName('phone_setting')!]);
  it('takes the key as the setting and its flag as on', () => {
    expect(ok({ bluetooth: 'off' })).toEqual({
      ok: true,
      args: { setting: 'bluetooth', on: false },
    });
    expect(ok({ torch: true })).toEqual({ ok: true, args: { setting: 'torch', on: true } });
  });
  it('takes the key as the setting and its object as the other arguments', () => {
    expect(ok({ hotspot: { on: true } })).toEqual({
      ok: true,
      args: { setting: 'hotspot', on: true },
    });
    expect(ok({ text_size: { level: 'up' } })).toEqual({
      ok: true,
      args: { setting: 'text_size' },
    });
  });
  it('leaves a call that has its setting alone', () => {
    expect(ok({ setting: 'torch', on: true })).toEqual({
      ok: true,
      args: { setting: 'torch', on: true },
    });
  });
});
