/**
 * The two levels of protection for spoken settings changes: an approval card that works only
 * after a short delay and expires (critical), and the delete sheet that needs DELETE typed
 * (destructive). Normal changes apply at once with Undo.
 */
import { Platform } from 'react-native';

import {
  cancelDelete,
  confirmDelete,
  pendingDelete,
  requestDelete,
  typedConfirms,
} from '@/engine/delete-confirm';
import { setActivitySink } from '@/engine/activity';
import { settingById } from '@/engine/settings-registry';
import { actionable, APPROVE_ARM_MS, APPROVE_EXPIRES_MS, Notices, notices } from '@/engine/notices';

const mockStore: Record<string, string> = {};
jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: {
    kvGet: (k: string) => mockStore[k] ?? null,
    kvSet: (k: string, v: string) => {
      mockStore[k] = v;
    },
    getDeviceInfo: () => ({ soc: '', totalRamMb: 8000 }),
  },
}));
jest.mock('expo-local-authentication', () => ({
  authenticateAsync: jest.fn(async () => ({ success: true })),
}));
jest.mock('@/engine/device-profile', () => ({
  recommended: () => ({
    fps: 1,
    frameWindow: 2,
    imageDetail: 'medium',
    videoKeepHours: 24,
    audioKeepDays: 30,
    voice: 'pocket',
    storageReserveGB: 2,
  }),
}));
jest.mock('@/engine/listen', () => ({
  configureListening: jest.fn(),
  pushAssistantPrompt: jest.fn(),
  wakeLine: (p: string) => ({ line: p, phrase: p }),
}));
jest.mock('@/engine/language', () => ({ applySpeechModel: jest.fn() }));
jest.mock('@/engine/llm', () => ({ resetBackendChoice: jest.fn(), unloadLlm: jest.fn() }));
jest.mock('@/engine/devices', () => ({
  listInputs: () => ({ cameras: [], mics: [] }),
  listOutputs: () => [],
  setAudioOverride: jest.fn(),
  setCamera: jest.fn(),
}));
jest.mock('@/engine/drive-backup-schedule', () => ({
  backupNow: jest.fn(),
  backupBlocked: jest.fn(async () => null),
}));
jest.mock('@/engine/followup-notify', () => ({ allowExactReminders: jest.fn() }));
jest.mock('@/engine/model-updates', () => ({
  chatChoice: () => 'recommended',
  setChatChoice: jest.fn(),
}));
jest.mock('@/engine/places', () => ({
  addPausePlaceHere: jest.fn(),
  askLocationPermission: jest.fn(async () => true),
  pushPauseRules: jest.fn(),
  removePausePlace: jest.fn(),
}));
jest.mock('@/engine/routines-store', () => ({
  deleteRoutine: jest.fn(),
  listRoutines: () => [],
  openExactRoutineSettings: jest.fn(),
  updateRoutine: jest.fn(),
}));
const mockKeepEstimates = jest.fn((..._a: unknown[]): Record<number, string> => ({}));
jest.mock('@/engine/storage-monitor', () => ({
  diskSpace: () => ({ free: 1e10, total: 1e11 }),
  keepPeriods: () => ({ videoKeepHours: 24, audioKeepDays: 30, stillsKeepDays: 90 }),
  measureUsageNow: async () => ({
    video: 2e9,
    stills: 0,
    photos: 0,
    audio: 1e8,
    text: 0,
    models: 0,
  }),
  setStillsKeepDays: jest.fn(),
  setThumbsKeepDays: jest.fn(),
  smallPicturesKeepDays: () => 36500,
  keepEstimates: (...a: unknown[]) => mockKeepEstimates(...a),
  stillsKeepDays: () => null,
}));
jest.mock('@/engine/data-export', () => ({ deleteAllData: jest.fn(), exportAllData: jest.fn() }));
jest.mock('@/engine/picture', () => ({ deletePictureModel: jest.fn() }));
jest.mock('@/integrations/google', () => ({
  connectGoogleResult: jest.fn(async () => ({ ok: true })),
}));
jest.mock('@/memory/gallery', () => ({
  addPhotoFolder: jest.fn(async () => null),
  chooseMorePhotos: jest.fn(),
  galleryStats: async () => ({ photos: 1200, read: 900, done: 1000, failed: 0 }),
  PHOTO_FOLDERS: { camera: 'camera', screenshots: 'shots' },
  removePhotoFolder: jest.fn(),
  removePhotoIndex: jest.fn(),
  setPhotoSearch: jest.fn(async () => 'none'),
}));
jest.mock('@/memory/timeline', () => ({ countVideo: jest.fn() }));
jest.mock('@/memory/places-store', () => ({ clearTrack: jest.fn(), trackSize: async () => 12 }));
jest.mock('@/memory/store', () => ({
  applyRetention: jest.fn(),
  countMoments: jest.fn(async () => 42),
  deleteRange: jest.fn(),
}));
jest.mock('@/memory/sources', () => ({
  clearContacts: jest.fn(),
  countKind: async () => 7,
  deleteSource: jest.fn(),
  folderLabel: (u: string) => u,
  notificationAccessGranted: () => true,
  openNotificationAccess: jest.fn(),
  pickFolder: jest.fn(),
  removeFolder: jest.fn(),
  requestCalendar: jest.fn(async () => true),
  requestContacts: jest.fn(async () => true),
  fileLabel: (u: string) => u,
  PICK_START: { documents: 'docs', downloads: 'dl' },
  pickFiles: jest.fn(async () => 0),
  removePickedFile: jest.fn(),
  setNotificationCapture: jest.fn(),
  stopFolders: jest.fn(),
  syncNow: jest.fn(async () => 0),
}));

/* eslint-disable @typescript-eslint/no-require-imports */
const { appSettingTool, offerBlockedSetting, settingsGuide } =
  require('@/engine/app-settings') as typeof import('@/engine/app-settings');
const { pendingRequests, PENDING_WINDOW_MS } =
  require('@/engine/pending-request') as typeof import('@/engine/pending-request');
const { getSettings, updateSettings } =
  require('@/engine/settings') as typeof import('@/engine/settings');
const { deleteAllData } = require('@/engine/data-export') as { deleteAllData: jest.Mock };
const gallery = require('@/memory/gallery') as Record<string, jest.Mock>;
const sources = require('@/memory/sources') as Record<string, jest.Mock>;
const { REGISTRY, SECTION_NAMES, SWITCH_OF } =
  require('@/engine/settings-registry') as typeof import('@/engine/settings-registry');
const { setSwitch } = require('@/integrations/prefs') as typeof import('@/integrations/prefs');
/* eslint-enable @typescript-eslint/no-require-imports */

beforeAll(() => {
  // The record of what Sidekick did is not under test here: no database is opened for it.
  setActivitySink(async () => {});
  Platform.OS = 'android';
});
afterAll(() => {
  Platform.OS = 'ios';
});

const clearNotices = () => notices.all.forEach((n) => notices.dismiss(n.key));
beforeEach(() => {
  clearNotices();
  cancelDelete();
  updateSettings({ webLookup: false, imageDetail: null, consent: 'auto' });
});

describe('approval cards', () => {
  it('a tap before the delay or after expiry does nothing', () => {
    const list = new Notices();
    const ran = jest.fn();
    list.post(
      { key: 'k', kind: 'decision', text: 'x', at: 0, armAt: 1500, expiresAt: 120_000 },
      ran,
    );
    expect(list.act('k', 'approve', 1000)).toBe(false);
    expect(ran).not.toHaveBeenCalled();
    expect(list.all).toHaveLength(1); // still there to tap once armed
    expect(list.act('k', 'approve', 1600)).toBe(true);
    expect(ran).toHaveBeenCalledWith('approve');

    list.post(
      { key: 'k2', kind: 'decision', text: 'x', at: 0, armAt: 1500, expiresAt: 120_000 },
      ran,
    );
    expect(list.act('k2', 'approve', 120_000)).toBe(false);
    expect(list.all).toHaveLength(0); // expired: gone
    expect(ran).toHaveBeenCalledTimes(1);
  });

  it('expire() drops cards whose time is up; plain cards stay', () => {
    const list = new Notices();
    list.post({ key: 'a', kind: 'decision', text: 'x', at: 0, expiresAt: 10 });
    list.post({ key: 'b', kind: 'decision', text: 'y', at: 0 });
    list.expire(11);
    expect(list.all.map((n) => n.key)).toEqual(['b']);
    expect(actionable({}, 0)).toBe(true);
  });

  it('a critical change by voice only posts the card; Approve works after the delay', async () => {
    const t0 = Date.now();
    const said = await appSettingTool({ do: 'on', setting: 'online_lookup' });
    expect(said).toBe('Tap Approve to turn on online lookup.');
    expect(getSettings().webLookup).toBe(false);
    const card = notices.all.find((n) => n.armAt !== undefined)!;
    expect(card.text).toMatch(/Wikipedia and DuckDuckGo/);
    expect(card.armAt! - t0).toBeGreaterThanOrEqual(APPROVE_ARM_MS);
    expect(card.expiresAt! - t0).toBeGreaterThanOrEqual(APPROVE_EXPIRES_MS);
    expect(notices.act(card.key, 'approve', card.at + 100)).toBe(false);
    expect(getSettings().webLookup).toBe(false);
    expect(notices.act(card.key, 'approve', card.armAt!)).toBe(true);
    await new Promise((r) => setTimeout(r, 0));
    expect(getSettings().webLookup).toBe(true);
  });
});

describe('normal changes', () => {
  it('apply at once with Undo on the reply', async () => {
    const said = await appSettingTool({ do: 'set', setting: 'image_detail', value: 'high' });
    expect(said).toBe('Image detail is now High.');
    expect(getSettings().imageDetail).toBe('high');
    const card = notices.all.find((n) => n.actions?.[0]?.id === 'undo')!;
    expect(card).toBeTruthy();
    notices.act(card.key, 'undo');
    await new Promise((r) => setTimeout(r, 0));
    expect(getSettings().imageDetail).toBeNull(); // back to Recommended
  });

  it('says a part of Settings for "what are my privacy settings"', async () => {
    const said = await appSettingTool({ do: 'list', setting: 'consent_mode' });
    expect(said).toMatch(/^Privacy settings: /);
    expect(said).toMatch(/Online lookup: off/);
  });

  it('a group of settings says each one, and asks which to change', async () => {
    const said = await appSettingTool({ do: 'get', setting: 'keep_periods' });
    expect(said.split('; ').length).toBeGreaterThan(1);
    expect(await appSettingTool({ do: 'set', setting: 'keep_periods', value: '30' })).toMatch(
      /^Which one\? /,
    );
  });
});

it('on iPhone, Android-only settings say so', async () => {
  Platform.OS = 'ios';
  try {
    expect(await appSettingTool({ do: 'off', setting: 'consent_mode' })).toBe(
      'Consent mode isn’t on iPhone.',
    );
  } finally {
    Platform.OS = 'android';
  }
});

describe('deleting', () => {
  it('needs DELETE typed; a tap or other words do nothing', async () => {
    const run = jest.fn();
    const done = jest.fn();
    requestDelete({ title: 'Delete?', lines: ['3 notes deleted.'], run, onDone: done });
    expect(await confirmDelete('')).toBe(false);
    expect(await confirmDelete('yes')).toBe(false);
    expect(await confirmDelete('delet')).toBe(false);
    expect(run).not.toHaveBeenCalled();
    expect(pendingDelete()).not.toBeNull();
    expect(await confirmDelete(' delete ')).toBe(true);
    expect(run).toHaveBeenCalledTimes(1);
    expect(done).toHaveBeenCalledWith(true);
    expect(pendingDelete()).toBeNull();
    expect(typedConfirms('DELETE')).toBe(true);
  });

  it('cancelling deletes nothing', async () => {
    const run = jest.fn();
    const done = jest.fn();
    requestDelete({ title: 'Delete?', lines: [], run, onDone: done });
    cancelDelete();
    expect(await confirmDelete('DELETE')).toBe(false);
    expect(run).not.toHaveBeenCalled();
    expect(done).toHaveBeenCalledWith(false);
  });

  it('by voice opens the sheet with counts and sizes, and offers export first', async () => {
    const said = await appSettingTool({ do: 'set', setting: 'delete_everything' });
    expect(said).toMatch(/type DELETE/);
    const r = pendingDelete()!;
    expect(r.title).toBe('Delete everything?');
    expect(r.lines.join(' ')).toMatch(/42 memories/);
    expect(r.lines.join(' ')).toMatch(/GB/);
    expect(r.exportFirst).toBe(true);
    expect(deleteAllData).not.toHaveBeenCalled();
    expect(await confirmDelete('DELETE')).toBe(true);
    expect(deleteAllData).toHaveBeenCalled();
  });

  it('"all" with a removal is everything saved: the same sheet, never a list of Settings', async () => {
    // Phone, 20 Dec: a request to erase everything remembered was filled as all and only listed
    // the parts of Settings.
    const said = await appSettingTool({ do: 'remove', setting: 'all' });
    expect(said).toMatch(/type DELETE/);
    expect(pendingDelete()!.title).toBe('Delete everything?');
    cancelDelete();
    expect(await appSettingTool({ do: 'list', setting: 'all' })).toMatch(/^Ask about one part/);
  });

  it('the last N minutes, or a stretch between two times, goes through the sheet to deleteRange', async () => {
    const { deleteRange } = jest.requireMock('@/memory/store') as { deleteRange: jest.Mock };
    const before = Date.now();
    const said = await appSettingTool({ do: 'set', setting: 'delete_range', minutes: 10 });
    expect(said).toMatch(/last 10 minutes/);
    const r = pendingDelete()!;
    expect(r.title).toBe('Delete the last 10 minutes?');
    expect(r.lines.join(' ')).toMatch(/42 memories/);
    expect(deleteRange).not.toHaveBeenCalled();
    expect(await confirmDelete('DELETE')).toBe(true);
    const [from, to] = deleteRange.mock.calls[0];
    expect(to - from).toBe(11 * 60_000);
    expect(from).toBeGreaterThanOrEqual(before - 10 * 60_000);
    deleteRange.mockClear();
    const a = Date.parse('2026-12-05T14:00:00');
    const b = Date.parse('2026-12-05T15:00:00');
    await appSettingTool({ do: 'set', setting: 'delete_range', from: a, to: b });
    await confirmDelete('DELETE');
    expect(deleteRange).toHaveBeenCalledWith(a, b);
    deleteRange.mockClear();
    expect(await appSettingTool({ do: 'set', setting: 'delete_range' })).toMatch(/how far back/i);
    expect(pendingDelete()).toBeNull();
  });

  it('a shorter keep period is a deletion too', async () => {
    updateSettings({ videoKeepHours: null });
    await appSettingTool({ do: 'set', setting: 'keep_video', value: '2 hours' });
    const r = pendingDelete()!;
    expect(r.lines[0]).toBe('Video older than 2 hours is deleted for good.');
    expect(getSettings().videoKeepHours).toBeNull();
    await confirmDelete('DELETE');
    expect(getSettings().videoKeepHours).toBe(2);
  });
});

describe('keep periods say what they cost', () => {
  it('the confirmation carries what the new period would use and whether it fits', async () => {
    updateSettings({ videoKeepHours: null });
    mockKeepEstimates.mockReturnValueOnce({ 2: '≈ 1.0 GB · fits' });
    await appSettingTool({ do: 'set', setting: 'keep_video', value: '2 hours' });
    expect(mockKeepEstimates).toHaveBeenLastCalledWith('video', [2]);
    expect(pendingDelete()!.lines[0]).toBe(
      'Video older than 2 hours is deleted for good. It would use ≈ 1.0 GB · fits.',
    );
    cancelDelete();
  });

  it('a failing estimate leaves the confirmation as it was', async () => {
    updateSettings({ videoKeepHours: null });
    mockKeepEstimates.mockImplementationOnce(() => {
      throw new Error('no space reading');
    });
    await appSettingTool({ do: 'set', setting: 'keep_video', value: '2 hours' });
    expect(pendingDelete()!.lines[0]).toBe('Video older than 2 hours is deleted for good.');
    cancelDelete();
  });
});

describe('phone search', () => {
  it('photo search off and removing the index open the sheet with the photo count', async () => {
    updateSettings({ sourceGallery: true });
    await appSettingTool({ do: 'off', setting: 'search_photos' });
    let r = pendingDelete()!;
    expect(r.title).toBe('Stop searching photos?');
    expect(r.lines[0]).toMatch(/1,?200 photos \(/);
    expect(gallery.setPhotoSearch).not.toHaveBeenCalled();
    await confirmDelete('DELETE');
    expect(gallery.setPhotoSearch).toHaveBeenCalledWith(false);

    await appSettingTool({ do: 'set', setting: 'remove_photo_index' });
    r = pendingDelete()!;
    expect(r.title).toBe('Remove the photo index?');
    expect(gallery.removePhotoIndex).not.toHaveBeenCalled();
    await confirmDelete('DELETE');
    expect(gallery.removePhotoIndex).toHaveBeenCalled();
  });

  it('turning folders off is a deletion; turning photos on needs Approve', async () => {
    updateSettings({ sourceFolders: true, sourceGallery: false });
    await appSettingTool({ do: 'off', setting: 'folders_source' });
    expect(pendingDelete()!.lines[0]).toMatch(/7 passages/);
    await confirmDelete('DELETE');
    expect(sources.stopFolders).toHaveBeenCalled();

    expect(await appSettingTool({ do: 'on', setting: 'search_photos' })).toMatch(/^Tap Approve/);
    expect(notices.all.some((n) => n.armAt !== undefined)).toBe(true);
  });

  it('pause and the battery settings change at once', async () => {
    expect(await appSettingTool({ do: 'on', setting: 'pause_phone_search' })).toBe(
      'Pause reading is now on.',
    );
    expect(getSettings().searchPaused).toBe(true);
    await appSettingTool({ do: 'off', setting: 'read_photos_on_battery' });
    expect(getSettings().indexOnBattery).toBe(false);
    await appSettingTool({ do: 'set', setting: 'lowest_battery_for_reading', value: '50%' });
    expect(getSettings().indexMinBattery).toBe(50);
  });
});

describe('a request refused because a setting is off', () => {
  const asked: string[] = [];
  let stop = () => {};
  beforeEach(() => {
    asked.length = 0;
    pendingRequests.clear();
    stop = pendingRequests.onRun((q) => asked.push(q));
  });
  afterEach(() => stop());
  const tick = () => new Promise((r) => setTimeout(r, 5));

  it('offers the Approve card at once and asks the request again after the approval', async () => {
    const how = offerBlockedSetting('online_lookup', 'when will it next rain');
    expect(how).toMatch(/^Choose below: just this once/);
    const card = notices.all.find((n) => n.armAt !== undefined)!;
    expect(card.text).toMatch(/Go online for this\?/);
    // "Just this once" first (the default), the whole-app choice second.
    expect(card.actions?.map((a) => a.id)).toEqual(['once', 'approve']);
    expect(getSettings().webLookup).toBe(false);
    expect(asked).toEqual([]);
    notices.act(card.key, 'approve', card.armAt!);
    await tick();
    expect(getSettings().webLookup).toBe(true);
    expect(asked).toEqual(['when will it next rain']);
    // Asked once: a later change doesn't ask it again.
    updateSettings({ webLookup: false });
    updateSettings({ webLookup: true });
    await tick();
    expect(asked).toHaveLength(1);
  });

  it('runs it too when the setting is switched on another way ("turn on online lookup")', async () => {
    offerBlockedSetting('online_lookup', 'will it rain tomorrow');
    clearNotices(); // the first card ignored
    await appSettingTool({ do: 'on', setting: 'online_lookup' });
    const card = notices.all.find((n) => n.armAt !== undefined)!;
    notices.act(card.key, 'approve', card.armAt!);
    await tick();
    expect(asked).toEqual(['will it rain tomorrow']);
  });

  it('its Approve card goes once the setting is on another way, as the request runs (vc13)', async () => {
    offerBlockedSetting('online_lookup', 'will it rain this evening');
    const card = notices.all.find((n) => n.armAt !== undefined)!;
    updateSettings({ imageDetail: 'high' }); // another setting: the card stays
    expect(notices.all.some((n) => n.key === card.key)).toBe(true);
    updateSettings({ webLookup: true }); // Online back on (Settings, the header switch)
    await tick();
    expect(asked).toEqual(['will it rain this evening']);
    expect(notices.all.some((n) => n.key === card.key)).toBe(false);
  });

  it('an Approve card from "turn on …" goes once the setting is switched on by hand (vc16)', async () => {
    expect(await appSettingTool({ do: 'on', setting: 'online_lookup' })).toMatch(/Approve/);
    const card = notices.all.find((n) => n.group === 'approve:online_lookup')!;
    updateSettings({ imageDetail: 'high' }); // another setting: the card stays
    expect(notices.all.some((n) => n.key === card.key)).toBe(true);
    updateSettings({ webLookup: true }); // the switch in Settings
    expect(notices.all.some((n) => n.key === card.key)).toBe(false);
  });

  it('so does one for a connection’s switch, switched on on its page (vc16)', async () => {
    const id = REGISTRY.find((d) => d.store === 'prefs' && d.type === 'boolean')!.id;
    await appSettingTool({ do: 'off', setting: id });
    clearNotices();
    offerBlockedSetting(id, 'what is on my calendar this week');
    const card = notices.all.find((n) => n.group === `approve:${id}`)!;
    expect(card).toBeDefined();
    setSwitch(SWITCH_OF[id].integration, SWITCH_OF[id].sw, true);
    expect(notices.all.some((n) => n.key === card.key)).toBe(false);
  });

  it('does nothing when the setting comes on after the window, or another setting changes', async () => {
    offerBlockedSetting('online_lookup', 'will it rain', Date.now() - PENDING_WINDOW_MS - 1000);
    updateSettings({ imageDetail: 'high' });
    updateSettings({ webLookup: true });
    await tick();
    expect(asked).toEqual([]);
  });

  it('works for a connection switch too (needs a permission or setting → approve → continue)', async () => {
    const id = REGISTRY.find((d) => d.store === 'prefs' && d.type === 'boolean')!.id;
    await appSettingTool({ do: 'off', setting: id });
    clearNotices();
    expect(offerBlockedSetting(id, 'what is on my calendar today')).toMatch(/^Tap Approve below/);
    const card = notices.all.find((n) => n.armAt !== undefined)!;
    notices.act(card.key, 'approve', card.armAt!);
    await tick();
    expect(asked).toEqual(['what is on my calendar today']);
  });

  it('a setting that cannot be approved here says where it is', () => {
    expect(offerBlockedSetting('delete_everything', 'x')).toMatch(/^Turn it on in Settings → /);
    expect(offerBlockedSetting('no_such_setting', 'x')).toBe('');
    expect(pendingRequests.waiting()).toBeNull();
  });
});

describe('the AI knows every setting (for questions about the app)', () => {
  it('each setting of the registry is in the guide with a plain description and its value now', () => {
    for (const section of Object.keys(SECTION_NAMES)) {
      const part = settingsGuide(section);
      for (const d of REGISTRY.filter((x) => x.section === section)) {
        // A description a lay user can read: a few words, not an id or a code name.
        expect({ id: d.id, plain: d.desc.trim().length >= 12 && !/[_{}<>]/.test(d.desc) }).toEqual({
          id: d.id,
          plain: true,
        });
        expect(part).toContain(`- ${d.name}`);
        expect(part).toContain(d.desc);
      }
    }
    expect(settingsGuide('privacy')).toMatch(/- Online lookup: .*\. Now: off/);
    updateSettings({ webLookup: true });
    expect(settingsGuide('privacy')).toMatch(/- Online lookup: .*\. Now: on/);
  });

  it('one setting named: only that one, with the short description and the longer detail kept beside it', () => {
    for (const d of REGISTRY) {
      const part = settingsGuide(undefined, d.id);
      expect(part.split('\n')).toHaveLength(1);
      expect(part).toContain(
        `${d.name} (More, top right → Settings → ${SECTION_NAMES[d.section]}): ${d.desc}.`,
      );
      if (d.detail !== undefined) {
        expect(d.detail.trim().length).toBeGreaterThan(40);
        expect(part).toContain(d.detail);
      }
      expect(part.length).toBeLessThan(1400);
    }
    const lookup = settingsGuide(undefined, 'online_lookup');
    expect(lookup).toMatch(/MET Norway/);
    expect(lookup).toMatch(/Now: off\./);
    // A group ("keep periods") brings its settings; an unknown id falls back to the lists.
    expect(settingsGuide(undefined, 'keep_periods').split('\n').length).toBeGreaterThan(2);
    expect(settingsGuide(undefined, 'no_such')).toBe(settingsGuide());
  });

  it('without a part named: every part with names and values, short enough for the phone', () => {
    const all = settingsGuide();
    for (const d of REGISTRY) expect(all).toContain(d.name);
    for (const name of Object.values(SECTION_NAMES))
      expect(all).toMatch(new RegExp(`^${name}: `, 'm'));
    expect(all).toMatch(/Online lookup \(off\)/);
    expect(all.length).toBeLessThan(6500);
  });
});

describe('"set Sidekick as my default assistant"', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const native = require('../modules/sidekick-native').default as {
    openAssistantSettings?: jest.Mock;
  };
  it("opens the phone's Digital assistant screen at once and says what to tap there", async () => {
    native.openAssistantSettings = jest.fn(() => true);
    const said = await appSettingTool({ setting: 'phone_assistant' });
    expect(native.openAssistantSettings).toHaveBeenCalledTimes(1);
    expect(said).toMatch(/assistant screen is open\. Tap “Digital assistant app”.*choose Sidekick/);
    native.openAssistantSettings = jest.fn(() => false);
    expect(await appSettingTool({ setting: 'phone_assistant' })).toMatch(/Couldn’t open/);
  });

  it('on an iPhone it says truthfully that there is no such role, and what there is', async () => {
    Platform.OS = 'ios';
    native.openAssistantSettings = jest.fn(() => true);
    const said = await appSettingTool({ setting: 'phone_assistant' });
    expect(said).toMatch(/only Siri can be its assistant.*Shortcuts app.*Action Button/);
    expect(native.openAssistantSettings).not.toHaveBeenCalled();
    Platform.OS = 'android';
  });

  it('the AI is told what the role unlocks', () => {
    const part = settingsGuide(undefined, 'phone_assistant');
    expect(part).toMatch(/assist gesture/);
    expect(part).toMatch(/texts \(SMS\) and the call history/);
    expect(part).toMatch(/only while Sidekick holds the role/);
  });
});

describe('the settings on the open page, for the help tool’s screen part', () => {
  it('lists each setting of the page with its value, and nothing for another screen', () => {
    const { pageSettingLines } =
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      require('@/engine/app-settings') as typeof import('@/engine/app-settings');
    const lines = pageSettingLines('/settings/assistant');
    expect(lines.length).toBeGreaterThan(3);
    for (const l of lines) expect(l).toMatch(/^[^:]+: .+/);
    expect(lines.join('\n')).toMatch(/Speak answers/);
    expect(pageSettingLines('/settings/assistant?x=1/')).toEqual(lines);
    expect(pageSettingLines('/')).toEqual([]);
    expect(pageSettingLines(null)).toEqual([]);
  });
});

/* eslint-disable @typescript-eslint/no-require-imports */
describe('Online lookup, just this once (qol-online-once)', () => {
  const online = () => require('@/engine/online-access') as typeof import('@/engine/online-access');
  const asked: string[] = [];
  let stop = () => {};
  beforeEach(() => {
    asked.length = 0;
    pendingRequests.clear();
    online().clearOnlineOnce();
    stop = pendingRequests.onRun((q) => asked.push(q));
  });
  afterEach(() => stop());
  const tick = () => new Promise((r) => setTimeout(r, 5));

  it('"Just this once" asks the request again, with online open for it alone and the setting off', async () => {
    offerBlockedSetting('online_lookup', 'weather in leeds');
    const card = notices.all.find((n) => n.armAt !== undefined)!;
    expect(card.actions?.[0]).toEqual({ label: 'Just this once', id: 'once' });
    expect(card.actions?.[1]).toEqual({ label: 'Always allow online', id: 'approve' });
    notices.act(card.key, 'once', card.armAt!);
    await tick();
    expect(asked).toEqual(['weather in leeds']);
    expect(getSettings().webLookup).toBe(false);
    // Closed until the request itself starts; another question never gets it.
    expect(online().onlineAllowed()).toBe(false);
    online().beginOnlineOnce('something else');
    expect(online().onlineAllowed()).toBe(false);
    online().beginOnlineOnce('weather in leeds');
    expect(online().onlineAllowed()).toBe(true);
    // The request is over: said once, closed again, setting still off.
    expect(online().endOnlineOnce()).toBe(true);
    expect(online().onlineAllowed()).toBe(false);
    expect(getSettings().webLookup).toBe(false);
  });

  it('"Always allow online" still turns Online lookup on for the app', async () => {
    offerBlockedSetting('online_lookup', 'weather in leeds');
    const card = notices.all.find((n) => n.armAt !== undefined)!;
    notices.act(card.key, 'approve', card.armAt!);
    await tick();
    expect(getSettings().webLookup).toBe(true);
    expect(asked).toEqual(['weather in leeds']);
    expect(online().onlineAllowed()).toBe(true);
  });

  it('a spoken "turn on online lookup" keeps its single Approve card', async () => {
    await appSettingTool({ do: 'on', setting: 'online_lookup' });
    const card = notices.all.find((n) => n.armAt !== undefined)!;
    expect(card.actions).toEqual([{ label: 'Approve', id: 'approve' }]);
  });

  it('a one-off yes that is never asked for runs out', () => {
    online().grantOnlineOnce('weather', 1000);
    online().beginOnlineOnce('weather', 1000 + online().ONCE_WAIT_MS + 1);
    expect(online().onlineAllowed()).toBe(false);
  });
});

describe('quiet actions (qol-quiet-actions)', () => {
  it('a setting changed at once is self-evident: a fading status line with Undo, no answer', async () => {
    const { appSettingResult } =
      require('@/engine/app-settings') as typeof import('@/engine/app-settings');
    updateSettings({ haptics: true });
    const r = await appSettingResult({ do: 'off', setting: 'vibrate' });
    expect(r.quiet).toBe(true);
    const chip = notices.all.find((n) => n.kind === 'info' && n.actions?.[0]?.id === 'undo')!;
    expect(chip.text).toMatch(/: off/);
    expect(chip.fadeMs).toBeGreaterThan(0);
    expect(getSettings().haptics).toBe(false);
    notices.act(chip.key, 'undo');
    await new Promise((r2) => setTimeout(r2, 5));
    // Back to the recommended value (stored as no choice).
    expect(getSettings().haptics ?? true).toBe(true);
  });

  it('a connection turned off without its name is asked about; named, it goes off at once', async () => {
    const { appSettingResult } =
      require('@/engine/app-settings') as typeof import('@/engine/app-settings');
    const { isOn, setSwitch } =
      require('@/integrations/prefs') as typeof import('@/integrations/prefs');
    const off = { do: 'off', setting: 'calls_log' };
    setSwitch('calls', 'log', true);
    const asked = await appSettingResult(off, 'q');
    expect(asked).toMatchObject({ text: expect.stringMatching(/^Tap Approve to turn off /) });
    expect(asked.quiet).toBeUndefined();
    expect(isOn('calls', 'log')).toBe(true);
    const name = settingById('calls_log')!.name;
    expect((await appSettingResult(off, `${name}: off`)).quiet).toBe(true);
    expect(isOn('calls', 'log')).toBe(false);
    // One that only speaks takes nothing away: off at once, named or not.
    updateSettings({ sayCaller: true });
    expect((await appSettingResult({ do: 'off', setting: 'say_who_is_calling' }, 'q')).quiet).toBe(
      true,
    );
    expect(getSettings().sayCaller).toBe(false);
  });

  it('Undo of a switch that gives access puts it on again only after Approve', async () => {
    const { appSettingResult } =
      require('@/engine/app-settings') as typeof import('@/engine/app-settings');
    updateSettings({ webLookup: true });
    // Nothing is lost with it: off at once, though the request did not name it.
    expect((await appSettingResult({ do: 'off', setting: 'online_lookup' }, 'q')).quiet).toBe(true);
    expect(getSettings().webLookup).toBe(false);
    const chip = notices.all.find((n) => n.actions?.[0]?.id === 'undo' && /: off/.test(n.text))!;
    expect(chip.text).toMatch(/^Online lookup/);
    notices.act(chip.key, 'undo');
    expect(getSettings().webLookup).toBe(false);
    const card = notices.all.find((n) => n.actions?.some((x) => x.id === 'approve'))!;
    notices.act(card.key, 'approve', card.armAt!);
    await new Promise((r) => setTimeout(r, 5));
    expect(getSettings().webLookup).toBe(true);
    updateSettings({ webLookup: false });
  });

  it('a question about a value, a change that needs Approve and a refusal still get an answer', async () => {
    const { appSettingResult } =
      require('@/engine/app-settings') as typeof import('@/engine/app-settings');
    expect((await appSettingResult({ do: 'get', setting: 'vibrate' })).quiet).toBeUndefined();
    const on = await appSettingResult({ do: 'on', setting: 'online_lookup' });
    expect(on.quiet).toBeUndefined();
    expect(
      (await appSettingResult({ do: 'on', setting: 'no_such_setting' })).quiet,
    ).toBeUndefined();
    expect(getSettings().webLookup).toBe(false);
  });

  it('turning Online lookup off is quiet (the owner’s example)', async () => {
    const { appSettingResult } =
      require('@/engine/app-settings') as typeof import('@/engine/app-settings');
    updateSettings({ webLookup: true });
    const r = await appSettingResult({ do: 'off', setting: 'online_lookup' });
    expect(r.quiet).toBe(true);
    expect(notices.all.map((n) => n.text)).toContain('Online lookup: off');
  });

  it('a notice with fadeMs goes by itself', () => {
    jest.useFakeTimers();
    const list = new Notices();
    list.post({ key: 'q', kind: 'info', text: 'Online lookup: off', fadeMs: 1000 });
    expect(list.all).toHaveLength(1);
    jest.advanceTimersByTime(1001);
    expect(list.all).toHaveLength(0);
    jest.useRealTimers();
  });
});
/* eslint-enable @typescript-eslint/no-require-imports */
