/**
 * Language packs (src/engine/language-packs.ts) with the phone stubbed: what each pack takes, the
 * one suggestion in another country, when the background may fetch and when it waits, mobile data
 * only by tap, and deleting a model that several languages share.
 */
import { Platform } from 'react-native';

import { interpretLanguage } from '@/engine/interpreter-logic';
import { sttFilesFor } from '@/engine/interpreter';
import {
  checkTravel,
  deletePlan,
  getPackByName,
  packRows,
  packsStorage,
  prefetchIfDue,
  queuedPacks,
  removePack,
  requestPack,
  resetPacks,
} from '@/engine/language-packs';
import { STAY_MS } from '@/engine/language-packs-logic';
import { getSettings, updateSettings } from '@/engine/settings';

type Cb = (id: string) => void;
const mockKv = new Map<string, string>();
const mockFiles = new Set<string>();
const mockPhone = {
  online: true,
  wifi: true,
  unmetered: true,
  charging: true,
  level: 0.9,
  saver: false,
  free: 30e9,
  mobileOk: false,
  v3Wanted: false,
  downloads: [] as { names: string[]; wifiOnly: boolean }[],
  cantHear: new Set<string>(),
};
const mockPosted: { key: string; kind: string; text: string; actions?: { id: string }[] }[] = [];
const mockOnAction = new Map<string, Cb>();
const mockDeleted: string[] = [];

jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: {
    getDeviceInfo: () => ({ filesDir: '/data/files', externalFilesDir: null }),
    kvGet: (k: string) => mockKv.get(k) ?? null,
    kvSet: (k: string, v: string | null) => (v === null ? mockKv.delete(k) : mockKv.set(k, v)),
    deleteFile: (p: string) => {
      mockDeleted.push(p);
      return true;
    },
    networkUnmetered: () => mockPhone.unmetered,
    interpretCanHear: (tag: string) => !mockPhone.cantHear.has(tag),
    ttsVoiceStatus: async () => 'ready',
  },
}));
jest.mock('expo-file-system', () => ({
  Directory: class {
    exists = true;
    size = 207e6;
    delete() {
      mockFiles.clear();
    }
  },
}));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('expo-speech', () => ({ getAvailableVoicesAsync: async () => [] }));
jest.mock('@/engine/llm', () => ({}));
jest.mock('@/engine/language', () => ({
  wantedSpeechModel: () => (mockPhone.v3Wanted ? 'parakeet-v3' : 'parakeet-v2'),
}));
jest.mock('@/engine/online-queue', () => ({ syncOnlineNative: () => {} }));
jest.mock('@/i18n', () => ({ phoneLocale: () => 'en-GB', tx: (s: string) => s }));
jest.mock('@/engine/battery', () => ({
  batteryState: async () => ({
    charging: mockPhone.charging,
    batteryLevel: mockPhone.level,
    lowPowerMode: mockPhone.saver,
  }),
}));
jest.mock('@/engine/device-profile', () => ({ currentTuning: () => ({ storageReserveGB: 2 }) }));
jest.mock('@/engine/storage-guard', () => ({
  currentSpace: () => ({ level: 'ok', free: mockPhone.free }),
  StorageFullError: class extends Error {},
}));
jest.mock('@/engine/notices', () => ({
  notices: {
    post: (n: { key: string; kind: string; text: string; actions?: { id: string }[] }, on?: Cb) => {
      mockPosted.push(n);
      if (on) mockOnAction.set(n.key, on);
      return true;
    },
  },
}));
jest.mock('@/engine/downloads', () => {
  class DownloadCancelled extends Error {}
  return {
    DownloadCancelled,
    WrongFileError: class extends Error {},
    allowMobileDataOnce: () => {
      mockPhone.mobileOk = true;
    },
    wifiOnlyDownloads: () => !mockPhone.mobileOk,
    connection: async () => ({
      online: mockPhone.online,
      wifi: mockPhone.wifi,
      charging: mockPhone.charging,
    }),
    isDownloaded: (f: { name: string }) => mockFiles.has(f.name),
    downloadAll: async (
      files: { name: string; bytes: number }[],
      onProgress: (p: { bytes: number; total: number; text: string }) => void,
      wifiOnly: boolean,
    ) => {
      mockPhone.downloads.push({ names: files.map((f) => f.name), wifiOnly });
      const total = files.reduce((n, f) => n + f.bytes, 0);
      onProgress({ bytes: total, total, text: '' });
      for (const f of files) mockFiles.add(f.name);
    },
  };
});

const fr = interpretLanguage('fr')!;
const row = (code: string) => packRows().find((r) => r.pack.code === code)!;
const put = (code: string) =>
  sttFilesFor(interpretLanguage(code)!).forEach((f) => mockFiles.add(f.name));
const france = { network: 'FR', zone: null, locale: 'en-GB', sim: 'GB' };
const T0 = 1_800_000_000_000;

beforeEach(() => {
  Platform.OS = 'android';
  resetPacks();
  mockKv.clear();
  updateSettings({ languagePackPrefetch: 'auto', interpreterLanguages: null });
  mockFiles.clear();
  mockPosted.length = 0;
  mockOnAction.clear();
  mockDeleted.length = 0;
  Object.assign(mockPhone, {
    online: true,
    wifi: true,
    unmetered: true,
    charging: true,
    level: 0.9,
    saver: false,
    free: 30e9,
    mobileOk: false,
    v3Wanted: false,
    downloads: [],
    cantHear: new Set(),
  });
});

describe('the list', () => {
  it('shows each language with its real download size and who shares the model', () => {
    expect(row('fr').size).toBe('154 MB, shared with Spanish, German');
    expect(row('ja').size).toBe('656 MB');
    expect(row('ar').size).toBe('250 MB');
    expect(row('ko').size).toMatch(/^375 MB, shared with Chinese/);
    expect(row('it').size).toMatch(/^487 MB/);
    expect(row('fr')).toMatchObject({ phase: 'idle', downloadable: true });
  });

  it('counts a model shared by three installed languages once', () => {
    put('fr');
    expect(['es', 'fr', 'de'].map((c) => row(c).phase)).toEqual([
      'installed',
      'installed',
      'installed',
    ]);
    expect(packsStorage()).toBe(207e6);
    put('ja');
    expect(packsStorage()).toBe(414e6);
  });

  it('on an iPhone nothing is downloaded: the row says what iOS hears', () => {
    Platform.OS = 'ios';
    resetPacks();
    mockPhone.cantHear.add('fr-FR');
    expect(row('fr')).toMatchObject({ builtIn: true, downloadable: false, phase: 'idle' });
    expect(row('fr').size).toBe('Built into iPhone');
    expect(row('de').phase).toBe('installed');
    expect(packsStorage()).toBe(0);
  });
});

describe('downloading', () => {
  it('fetches on Wi-Fi at once, keeps the language and says it is ready', async () => {
    const r = await requestPack('fr');
    expect(r.kind).toBe('started');
    await prefetchIfDue();
    expect(mockPhone.downloads).toHaveLength(1);
    expect(mockPhone.downloads[0].wifiOnly).toBe(true);
    expect(row('fr').phase).toBe('installed');
    expect(getSettings().interpreterLanguages).toContain('fr');
    expect(queuedPacks()).toBe(0);
    expect(mockPosted.some((n) => n.key === 'pack:fr' && /on your phone/.test(n.text))).toBe(true);
  });

  it('on mobile data it waits for Wi-Fi and asks; the tap lets it use data', async () => {
    mockPhone.wifi = false;
    mockPhone.unmetered = false;
    const r = await requestPack('fr');
    expect(r).toMatchObject({ kind: 'started', wifi: false });
    await prefetchIfDue();
    expect(mockPhone.downloads).toHaveLength(0);
    expect(row('fr')).toMatchObject({ phase: 'waiting', waitWhy: 'Waiting for Wi-Fi' });
    const card = mockPosted.find((n) => n.key === 'pack-data:fr')!;
    expect(card.actions?.map((a) => a.id)).toEqual(['data', 'wait']);
    mockOnAction.get('pack-data:fr')!('data');
    await prefetchIfDue();
    expect(mockPhone.downloads).toEqual([expect.objectContaining({ wifiOnly: false })]);
    expect(row('fr').phase).toBe('installed');
  });

  it('with the mobile-data setting on Allow, an asked-for pack goes over data', async () => {
    mockPhone.wifi = false;
    mockPhone.unmetered = false;
    mockPhone.mobileOk = true;
    await requestPack('fr');
    await prefetchIfDue();
    expect(mockPhone.downloads[0]?.wifiOnly).toBe(false);
  });

  it('an asked-for pack goes when the battery is low, but not into the phone’s reserve', async () => {
    mockPhone.charging = false;
    mockPhone.level = 0.1;
    await requestPack('fr');
    await prefetchIfDue();
    expect(row('fr').phase).toBe('installed');
    mockFiles.clear();
    mockPhone.downloads = [];
    mockPhone.free = 2.2e9; // 154 MB x 2.5 for unpacking leaves less than the 2 GB reserve
    await requestPack('fr');
    await prefetchIfDue();
    expect(mockPhone.downloads).toHaveLength(0);
    expect(row('fr').waitWhy).toBe('Not enough free space');
  });

  it('a pack already there is not fetched again; English is built in; a made-up language is unknown', async () => {
    put('fr');
    expect((await requestPack('fr')).kind).toBe('installed');
    expect((await requestPack('en')).kind).toBe('builtin');
    expect((await requestPack('xx')).kind).toBe('unknown');
    expect(mockPhone.downloads).toHaveLength(0);
  });

  it('on an iPhone a request says it comes from iOS and fetches nothing', async () => {
    Platform.OS = 'ios';
    resetPacks();
    expect((await requestPack('fr')).kind).toBe('iphone');
    expect(queuedPacks()).toBe(0);
  });
});

describe('the chat tool', () => {
  it('starts a pack by the language the model named', async () => {
    const said = await getPackByName('French');
    expect(said).toMatch(/^Getting French \(154 MB\)/);
    await prefetchIfDue();
    expect(row('fr').phase).toBe('installed');
    expect(await getPackByName('français')).toBe('French is already on your phone.');
  });

  it('says plainly what it can not do', async () => {
    expect(await getPackByName('Klingon')).toBe("I don't have an offline pack for Klingon.");
    expect(await getPackByName('English')).toBe('English is already built in.');
    mockPhone.wifi = false;
    mockPhone.unmetered = false;
    expect(await getPackByName('Japanese')).toMatch(/will download when you're on Wi-Fi/);
  });
});

describe('travelling', () => {
  it('suggests the local language once, after a stay, and gets it on Wi-Fi by itself', async () => {
    expect(checkTravel(T0, france)).toBeNull();
    const offer = checkTravel(T0 + STAY_MS, france);
    expect(offer).toMatchObject({ country: 'FR', code: 'fr' });
    const card = mockPosted.find((n) => n.key === 'pack-offer:fr')!;
    expect(card.kind).toBe('decision');
    expect(card.text).toMatch(/^You're in France\. Sidekick will get French/);
    expect(card.actions?.map((a) => a.id)).toEqual(['no']);
    expect(queuedPacks()).toBe(1);
    await prefetchIfDue();
    expect(row('fr').phase).toBe('installed');
    // Only once.
    expect(checkTravel(T0 + 2 * STAY_MS, france)).toBeNull();
    expect(mockPosted.filter((n) => n.key === 'pack-offer:fr')).toHaveLength(1);
  });

  it('by itself it waits for charging or half a battery, and never uses mobile data', async () => {
    mockPhone.charging = false;
    mockPhone.level = 0.3;
    checkTravel(T0, france);
    checkTravel(T0 + STAY_MS, france);
    await prefetchIfDue();
    expect(mockPhone.downloads).toHaveLength(0);
    expect(row('fr')).toMatchObject({
      phase: 'waiting',
      waitWhy: 'Waiting for charging or more battery',
    });
    mockPhone.level = 0.6;
    await prefetchIfDue();
    expect(row('fr').phase).toBe('installed');

    resetState();
    mockPhone.unmetered = false;
    mockPhone.wifi = false;
    checkTravel(T0, france);
    checkTravel(T0 + STAY_MS, france);
    await prefetchIfDue();
    expect(mockPhone.downloads).toHaveLength(0);
    expect(row('fr').waitWhy).toBe('Waiting for Wi-Fi');
  });

  it('"Not now" takes the fetch off the list', async () => {
    mockPhone.unmetered = false;
    checkTravel(T0, france);
    checkTravel(T0 + STAY_MS, france);
    expect(queuedPacks()).toBe(1);
    mockOnAction.get('pack-offer:fr')!('no');
    expect(queuedPacks()).toBe(0);
  });

  it('Ask me first: a card with a button, nothing fetched until it is tapped', async () => {
    updateSettings({ languagePackPrefetch: 'ask' });
    checkTravel(T0, france);
    checkTravel(T0 + STAY_MS, france);
    const card = mockPosted.find((n) => n.key === 'pack-offer:fr')!;
    expect(card.actions?.map((a) => a.id)).toEqual(['yes', 'no']);
    expect(queuedPacks()).toBe(0);
    expect(mockPhone.downloads).toHaveLength(0);
    mockOnAction.get('pack-offer:fr')!('yes');
    await prefetchIfDue();
    expect(row('fr').phase).toBe('installed');
    // Tapped: it was asked for, so it stays on Wi-Fi unless data is allowed.
    expect(mockPhone.downloads[0].wifiOnly).toBe(true);
  });

  it('Off: no suggestion and nothing fetched', () => {
    updateSettings({ languagePackPrefetch: 'off' });
    expect(checkTravel(T0, france)).toBeNull();
    expect(checkTravel(T0 + STAY_MS, france)).toBeNull();
    expect(mockPosted).toHaveLength(0);
  });

  it('says nothing at home, in the language the owner has, or with the pack there', () => {
    expect(checkTravel(T0, { ...france, network: 'GB' })).toBeNull();
    expect(checkTravel(T0 + STAY_MS, { ...france, network: 'GB' })).toBeNull();
    put('fr');
    checkTravel(T0, france);
    expect(checkTravel(T0 + STAY_MS, france)).toBeNull();
    expect(mockPosted).toHaveLength(0);
  });

  it('with no mobile network it uses the time zone', () => {
    const tz = { network: null, zone: 'Europe/Paris', locale: 'en-GB', sim: null };
    checkTravel(T0, tz);
    expect(checkTravel(T0 + STAY_MS, tz)).toMatchObject({ code: 'fr' });
  });

  it('suggests no more than two packs by itself', async () => {
    for (const [i, n] of ['FR', 'JP', 'KR'].entries()) {
      const where = { ...france, network: n };
      checkTravel(T0 + i * 10 * STAY_MS, where);
      checkTravel(T0 + i * 10 * STAY_MS + STAY_MS, where);
      await prefetchIfDue();
    }
    expect(['fr', 'ja'].map((c) => row(c).phase)).toEqual(['installed', 'installed']);
    // The third is still suggested, with a button instead of a fetch.
    expect(row('ko').phase).toBe('idle');
    expect(mockPosted.find((n) => n.key === 'pack-offer:ko')!.actions?.map((a) => a.id)).toEqual([
      'yes',
      'no',
    ]);
  });

  it('on an iPhone it points to iOS settings and fetches nothing', () => {
    Platform.OS = 'ios';
    resetPacks();
    mockPhone.cantHear.add('fr-FR');
    checkTravel(T0, { network: null, zone: 'Europe/Paris', locale: 'en-GB', sim: null });
    checkTravel(T0 + STAY_MS, { network: null, zone: 'Europe/Paris', locale: 'en-GB', sim: null });
    expect(mockPosted).toEqual([expect.objectContaining({ kind: 'info', key: 'pack-offer:fr' })]);
    expect(queuedPacks()).toBe(0);
  });
});

function resetState() {
  mockKv.clear();
  mockFiles.clear();
  mockPosted.length = 0;
  mockPhone.downloads = [];
}

describe('deleting', () => {
  it('a shared model goes for all its languages, and they leave the kept list', () => {
    put('fr');
    updateSettings({ interpreterLanguages: ['de', 'fr', 'ja'] });
    const plan = deletePlan('fr');
    expect(plan).toMatchObject({ ok: true, names: ['French', 'Spanish', 'German'], bytes: 207e6 });
    expect(removePack('fr')).toBe(true);
    expect(row('fr').phase).toBe('idle');
    expect(row('es').phase).toBe('idle');
    expect(getSettings().interpreterLanguages).toEqual(['ja']);
  });

  it('the multilingual model Listen uses stays while that is on', () => {
    put('it');
    mockPhone.v3Wanted = true;
    expect(deletePlan('it').ok).toBe(false);
    expect(removePack('it')).toBe(false);
    expect(row('it').inUse).toMatch(/Listen/);
    mockPhone.v3Wanted = false;
    expect(removePack('it')).toBe(true);
  });

  it('refuses what is not there', () => {
    expect(removePack('en')).toBe(false);
    expect(deletePlan('xx').ok).toBe(false);
  });
});

test('French is Canary and Spanish too', () => {
  expect(fr.stt).toBe('canary');
  expect(interpretLanguage('es')!.stt).toBe('canary');
});
