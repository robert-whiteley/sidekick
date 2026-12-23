/** Nothing goes to Google Drive unencrypted, and the older plain files are the person's to delete. */
/* eslint-disable import/first -- the mocks above must be set first */
const mockCalls: { url: string; method: string }[] = [];
let mockNames: Record<string, string> = {};
let mockPassphrase: string | null = null;
const mockKv = new Map<string, string>();
const mockUploads: string[] = [];
const mockMade = jest.fn(async () => ({
  path: '/x/b.sidekick',
  name: 'Sidekick backup 2026-12-23.sidekick',
}));

jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: {
    kvGet: (k: string) => mockKv.get(k) ?? null,
    kvSet: (k: string, v: string) => void mockKv.set(k, v),
    deleteFile: jest.fn(),
  },
}));
jest.mock('../src/integrations/google', () => ({
  googleConfigured: () => true,
  googleToken: async () => 't',
  OfflineError: class OfflineError extends Error {},
  googleFetch: async (_: string, url: string, init: { method?: string } = {}) => {
    const method = init.method ?? 'GET';
    mockCalls.push({ url, method });
    const id = /files\/([^?/]+)/.exec(url)?.[1];
    if (url.includes('?q='))
      return new Response(
        JSON.stringify({ files: Object.entries(mockNames).map(([i, name]) => ({ id: i, name })) }),
      );
    if (method === 'GET')
      return mockNames[id!]
        ? new Response(JSON.stringify({ name: mockNames[id!] }))
        : new Response('', { status: 404 });
    if (method === 'DELETE') {
      delete mockNames[id!];
      return new Response(null, { status: 204 });
    }
    return new Response('', { headers: { location: 'https://upload.example/s' } });
  },
}));
jest.mock('expo-file-system', () => ({
  File: class {
    mockPath: string;
    constructor(mockPath: string) {
      this.mockPath = mockPath;
    }
    upload = async () => {
      mockUploads.push(this.mockPath);
      return { status: 200, body: '{"id":"new1"}' };
    };
  },
}));
jest.mock('../src/integrations/prefs', () => ({ isOn: () => true }));
jest.mock('../src/backup/backup', () => ({
  BackupError: class BackupError extends Error {},
  hasPassphrase: async () => !!mockPassphrase,
  savedPassphrase: async () => mockPassphrase,
  makeBackup: (...a: []) => mockMade(...a),
}));
jest.mock('../src/engine/settings', () => ({
  getSettings: () => ({ lastDriveBackupAt: null }),
  updateSettings: jest.fn(),
}));
jest.mock('../src/engine/battery', () => ({ batteryState: async () => ({ charging: true }) }));
jest.mock('expo-network', () => ({
  NetworkStateType: { WIFI: 'WIFI' },
  getNetworkStateAsync: async () => ({ type: 'WIFI', isInternetReachable: true }),
}));

import { backupNow, driveBackupIfDue, NEEDS_PASSPHRASE } from '../src/engine/drive-backup-schedule';
import { notices } from '../src/engine/notices';
import {
  backupToDrive,
  deletePlainDriveBackups,
  plainDriveBackups,
} from '../src/integrations/drive-backup';

const note = () => notices.all.find((n) => n.key === 'drive-backup');

beforeEach(() => {
  mockCalls.length = 0;
  mockUploads.length = 0;
  mockKv.clear();
  mockNames = {};
  mockPassphrase = null;
  mockMade.mockClear();
  notices.dismiss('drive-backup');
});

test('without a passphrase nothing is made or uploaded, and a note says what to do', async () => {
  expect(await backupNow()).toBe(false);
  expect(note()).toMatchObject({ text: NEEDS_PASSPHRASE, href: '/settings/backup' });
  notices.dismiss('drive-backup');
  await driveBackupIfDue();
  expect(note()).toMatchObject({ text: NEEDS_PASSPHRASE });
  // Closed, it does not come back each time the app looks.
  notices.dismiss('drive-backup');
  await driveBackupIfDue();
  expect(note()).toBeUndefined();
  expect(mockMade).not.toHaveBeenCalled();
  expect(mockCalls).toEqual([]);
});

test('with a passphrase the encrypted file goes up', async () => {
  mockPassphrase = 'four made up words';
  expect(await backupNow()).toBe(true);
  expect(mockMade).toHaveBeenCalledWith('four made up words');
  expect(mockUploads).toEqual(['/x/b.sidekick']);
});

const FILE = {
  path: '/x/b',
  name: 'b.sidekick',
  mime: 'application/octet-stream',
  ext: 'sidekick',
};

test('a plain file from before is not replaced; an encrypted one is', async () => {
  mockKv.set('driveBackup.fileId', 'old');
  mockNames = { old: 'Sidekick backup 2026-12-01.zip' };
  await backupToDrive(FILE);
  expect(mockCalls.at(-1)!.method).toBe('POST');
  expect(mockNames.old).toBeTruthy();
  mockKv.set('driveBackup.nextSlot', '0');
  mockNames.new1 = 'Sidekick backup 2026-12-08.sidekick';
  await backupToDrive(FILE);
  expect(mockCalls.at(-1)).toMatchObject({
    method: 'PATCH',
    url: expect.stringContaining('/files/new1?'),
  });
});

test('a file that is not an encrypted backup is refused', async () => {
  await expect(backupToDrive({ ...FILE, name: 'export.zip' })).rejects.toThrow();
  expect(mockCalls).toEqual([]);
});

test('only the older plain backups are listed and deleted, on the person’s word', async () => {
  mockNames = {
    a: 'Sidekick backup 2026-12-01.zip',
    b: 'Sidekick backup 2026-12-08.sidekick',
    c: 'Holiday.zip',
  };
  const plain = await plainDriveBackups();
  expect(plain.map((x) => x.id)).toEqual(['a']);
  expect(
    await deletePlainDriveBackups([...plain, { ...plain[0], id: 'c', name: 'Holiday.zip' }]),
  ).toBe(1);
  expect(Object.keys(mockNames)).toEqual(['b', 'c']);
});
