import {
  addMemorySample,
  androidPermissions,
  bytesText,
  dayKey,
  parseMemoryDays,
  permissionLines,
  resourceLines,
  spanText,
  statusPart,
  versionLines,
  type QuickFixState,
} from '@/engine/app-status-logic';
import { appStoreState, appStoreVersion } from '@/engine/store-update';
import { toolByName, validateCall } from '@/engine/tools-logic';

jest.mock('expo-application', () => ({ applicationId: 'x', nativeApplicationVersion: '1.0.5' }));
jest.mock('../modules/sidekick-native', () => ({ __esModule: true, default: {} }));

const at = (iso: string) => new Date(iso).getTime();
const fixes: QuickFixState = {
  enabled: true,
  wanted: true,
  embedded: true,
  fixAt: null,
  waiting: false,
  lastCheckAt: null,
};
const entry = { version: '1.0.5', date: '2026-12-04', items: ['Say "Stop".', 'Many fixes.'] };

describe('the memory record', () => {
  it('keeps one row a day, its highest value', () => {
    let days = addMemorySample([], at('2026-12-01T10:00'), 1e9);
    days = addMemorySample(days, at('2026-12-01T11:00'), 2e9);
    days = addMemorySample(days, at('2026-12-01T12:00'), 1.5e9);
    days = addMemorySample(days, at('2026-12-02T09:00'), 1.2e9);
    expect(days).toEqual([
      { day: '2026-12-01', peak: 2e9 },
      { day: '2026-12-02', peak: 1.2e9 },
    ]);
  });

  it('gives the same array back when nothing rose, so nothing is written', () => {
    const days = [{ day: dayKey(at('2026-12-01T10:00')), peak: 2e9 }];
    expect(addMemorySample(days, at('2026-12-01T11:00'), 2.01e9)).toBe(days);
    expect(addMemorySample(days, at('2026-12-01T11:00'), -1)).toBe(days);
  });

  it('keeps the last days only', () => {
    let days: { day: string; peak: number }[] = [];
    for (let d = 1; d <= 9; d++)
      days = addMemorySample(days, at(`2026-12-0${d}T10:00`), d * 1e8, 3);
    expect(days.map((d) => d.day)).toEqual(['2026-12-07', '2026-12-08', '2026-12-09']);
  });

  it('reads a damaged record as empty', () => {
    expect(parseMemoryDays('{')).toEqual([]);
    expect(parseMemoryDays('[{"day":"2026-12-01","peak":5},{"day":1}]')).toEqual([
      { day: '2026-12-01', peak: 5 },
    ]);
    expect(parseMemoryDays(null)).toEqual([]);
  });
});

describe('the lines the model answers from', () => {
  it('says the version, the store and the fixes', () => {
    const lines = versionLines(
      {
        os: 'android',
        version: '1.0.5',
        build: '22',
        store: { state: 'newer' },
        fixes: { ...fixes, waiting: true, lastCheckAt: at('2026-12-05T10:00') },
        changelog: entry,
      },
      at('2026-12-05T12:00'),
    );
    expect(lines[0]).toBe('Version: Sidekick 1.0.5 (build 22) on Android');
    expect(lines[1]).toBe('Up to date: no. A newer version is in Google Play; update there');
    expect(lines[2]).toContain('a downloaded fix applies the next time Sidekick starts');
    expect(lines[2]).toContain('last checked 2 hours ago');
    expect(lines[3]).toBe('New in 1.0.5 (2026-12-04): Say "Stop"; Many fixes');
  });

  it('says plainly when the store could not be asked', () => {
    const lines = versionLines(
      {
        os: 'ios',
        version: '1.0.5',
        build: '7',
        store: { state: 'unknown', why: 'no internet connection' },
        fixes: { ...fixes, enabled: false },
        changelog: null,
      },
      0,
    );
    expect(lines[1]).toBe(
      'Up to date: unknown. the App Store could not be asked (no internet connection)',
    );
    expect(lines[2]).toContain('not in this build');
    expect(lines).toHaveLength(3);
  });

  it('says the App Store version when newer, and yes when it is the same', () => {
    expect(appStoreState('1.1.0', '1.0.5')).toEqual({ state: 'newer', version: '1.1.0' });
    expect(appStoreState('1.0.5', '1.0.5')).toEqual({ state: 'current' });
    // A build ahead of the store (TestFlight) is not behind.
    expect(appStoreState('1.0.4', '1.0.5')).toEqual({ state: 'current' });
    expect(appStoreState(null, '1.0.5').state).toBe('unknown');
    expect(appStoreVersion({ resultCount: 1, results: [{ version: '1.2.0' }] })).toBe('1.2.0');
    expect(appStoreVersion({ resultCount: 0, results: [] })).toBeNull();
    expect(appStoreVersion({ results: [{ version: '<b>' }] })).toBeNull();
    expect(appStoreVersion('nonsense')).toBeNull();
  });

  it('says models, storage, memory and processor use', () => {
    const lines = resourceLines({
      models: [
        { label: 'Gemma 4 E2B', bytes: 2.6e9, installed: true, loaded: true },
        { label: 'memory search model', bytes: 388e6, installed: true },
        { label: 'picture making', bytes: 692e6, installed: false },
      ],
      storage: [
        { label: 'Photos', bytes: 2e8 },
        { label: 'AI models', bytes: 3e9 },
        { label: 'Video', bytes: 0 },
      ],
      disk: { free: 40e9, total: 128e9 },
      memoryNow: 1.2e9,
      memoryPeak: 3.1e9,
      memoryDays: [
        { day: '2026-12-03', peak: 3.4e9 },
        { day: '2026-12-04', peak: 3.1e9 },
      ],
      phoneRam: 12e9,
      cpuMs: 6 * 60_000,
      upMs: 2 * 3_600_000,
    }).join('\n');
    expect(lines).toContain(
      'Models installed (3.0 GB together): Gemma 4 E2B 2.6 GB (loaded in memory now); memory search model 388 MB',
    );
    expect(lines).toContain('Models not installed: picture making 692 MB');
    expect(lines).toContain('Storage used by Sidekick: 3.2 GB: AI models 3.0 GB, Photos 200 MB');
    expect(lines).toContain('Phone storage: 40.0 GB free of 128.0 GB');
    expect(lines).toContain(
      'Memory (RAM) used by Sidekick: 1.2 GB now; highest since Sidekick started 3.1 GB; highest in the last 2 days recorded 3.4 GB (on 2026-12-03); the phone has 12.0 GB of memory',
    );
    expect(lines).toContain('used 6 minutes of processor time, 5% of one core on average');
    expect(lines).toContain('Battery used by Sidekick: phones do not tell an app its own share');
  });

  it('says memory could not be read rather than a made-up number', () => {
    const lines = resourceLines({
      models: [],
      storage: [],
      disk: { free: 0, total: 0 },
      memoryNow: -1,
      memoryPeak: -1,
      memoryDays: [],
      phoneRam: null,
      cpuMs: null,
      upMs: null,
    });
    expect(lines).toContain('Memory (RAM) used by Sidekick: could not be read on this phone');
    expect(lines.join(' ')).not.toMatch(/Processor/);
  });

  it('lists permissions and switches both ways', () => {
    const permissions = androidPermissions([
      { name: 'android.permission.RECORD_AUDIO', granted: true },
      { name: 'android.permission.CAMERA', granted: false },
      { name: 'android.permission.WAKE_LOCK', granted: true },
    ]);
    expect(permissions).toEqual([
      { name: 'microphone', allowed: true },
      { name: 'camera', allowed: false },
    ]);
    expect(
      permissionLines({ permissions, features: [{ name: 'online lookup', on: false }] }),
    ).toEqual([
      'Permissions allowed: microphone',
      'Permissions not allowed: camera',
      'Switched on: none',
      'Switched off: online lookup',
    ]);
  });

  it('tells the model to answer from the lines only', () => {
    const part = statusPart('version', ['Version: Sidekick 1.0.5']);
    expect(part).toMatch(/^Sidekick’s version and updates, read from the app just now:\n- Version/);
    expect(part).toContain('Answer the question from these lines only');
    expect(part.endsWith('\n')).toBe(true);
  });

  it('writes sizes and spans in plain words', () => {
    expect(bytesText(2.588e9)).toBe('2.6 GB');
    expect(bytesText(482e6)).toBe('482 MB');
    expect(spanText(30_000)).toBe('under a minute');
    expect(spanText(90 * 60_000)).toBe('1 hour 30 min');
    expect(spanText(72 * 3_600_000)).toBe('3 days');
  });
});

describe('the help tool', () => {
  const spec = toolByName('help')!;
  it('reads the part written as the key', () => {
    expect(validateCall({ tool: 'help', args: { permissions: 'permissions' } })).toEqual({
      ok: true,
      args: { about: 'permissions' },
    });
    expect(validateCall({ tool: 'help', args: { version: true } })).toEqual({
      ok: true,
      args: { about: 'version' },
    });
  });
  it('takes the three status parts as what the question is about', () => {
    for (const about of ['version', 'resources', 'permissions']) {
      expect(spec.args.about.values).toContain(about);
      expect(validateCall({ tool: 'help', args: { about } })).toEqual({
        ok: true,
        args: { about },
      });
    }
  });
});

describe('the resources part reads the inventory when it has one', () => {
  const readings = {
    models: [{ label: 'old model row', bytes: 1e9, installed: true }],
    storage: [{ label: 'Video', bytes: 2e9 }],
    disk: { free: 5e9, total: 64e9 },
    memoryNow: null,
    memoryPeak: null,
    memoryDays: [],
    phoneRam: null,
    cpuMs: null,
    upMs: null,
  };
  it('puts the inventory lines in place of the model and storage lines', () => {
    const lines = resourceLines({
      ...readings,
      inventory: [
        'Downloaded (1 item, about 2.6 GB on the phone): the chat model',
        'Phone storage: 5.0 GB free of 64.0 GB',
      ],
    });
    expect(lines[0]).toContain('Downloaded (1 item');
    expect(lines.join('\n')).not.toContain('old model row');
    expect(lines.join('\n')).not.toContain('Models installed');
  });
  it('keeps the older lines when the inventory could not be read', () => {
    const lines = resourceLines({ ...readings, inventory: undefined });
    expect(lines[0]).toContain('Models installed');
  });
});
