/**
 * The paperclip copies the picked file into the cache (shared-doc.ts pickAttachment). In
 * expo-file-system 58, File.copy() is asynchronous: the copy only exists once its promise settles.
 * Not waiting for it handed the readers a path that wasn't there yet, and every picked file failed
 * with ENOENT (phone test, build vc16, 1 Dec). The stand-in below copies like the real one: later.
 */
import { pickAttachment } from '@/engine/shared-doc';

const mockFiles = new Map<string, number>();

jest.mock('expo-file-system', () => {
  const join = (...parts: (string | { uri: string })[]) =>
    parts.map((p) => (typeof p === 'string' ? p : p.uri).replace(/\/+$/, '')).join('/');
  class File {
    uri: string;
    constructor(...parts: (string | { uri: string })[]) {
      this.uri = join(...parts);
    }
    get exists() {
      return mockFiles.has(this.uri);
    }
    get modificationTime() {
      return mockFiles.get(this.uri) ?? null;
    }
    delete() {
      mockFiles.delete(this.uri);
    }
    // Like the native module: the bytes land after the call returns.
    copy(to: File) {
      return new Promise<void>((done) =>
        setTimeout(() => {
          mockFiles.set(to.uri, Date.now());
          done();
        }, 5),
      );
    }
    static pickFileAsync = jest.fn(async () => ({
      canceled: false,
      result: Object.assign(new File('content://picker/doc/42'), {
        name: 'sales-normal.xlsx',
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        size: 12_000,
      }),
    }));
  }
  class Directory {
    uri: string;
    exists = true;
    constructor(...parts: (string | { uri: string })[]) {
      this.uri = join(...parts);
    }
    create() {}
    list() {
      const prefix = `${this.uri}/`;
      return [...mockFiles.keys()]
        .filter((u) => u.startsWith(prefix) && !u.slice(prefix.length).includes('/'))
        .map((u) => new File(u));
    }
  }
  return { File, Directory, Paths: { cache: { uri: 'file:///data/user/0/app/cache/' } } };
});
jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: { displayName: () => 'sales-normal.xlsx' },
}));
jest.mock('@/engine/llm', () => ({}));
jest.mock('@/integrations/native', () => ({ integrationsNative: () => null }));
jest.mock('@/memory/store', () => ({}));
jest.mock('@/memory/sources', () => ({}));
jest.mock('@/memory/photo-text', () => ({}));
jest.mock('@/files/device', () => ({}));
jest.mock('@/web/lookup', () => ({}));
jest.mock('@/web/page', () => ({}));
jest.mock('./../src/engine/online-queue', () => ({}));
jest.mock('expo-sharing', () => ({}));

beforeEach(() => mockFiles.clear());

it('a picked file is already in the cache when its path is handed on', async () => {
  const r = await pickAttachment();
  expect(r && 'filePath' in r).toBe(true);
  const { filePath, fileName } = r as { filePath: string; fileName: string };
  expect(fileName).toBe('sales-normal.xlsx');
  expect(filePath).toMatch(/^\/data\/user\/0\/app\/cache\/attached\/\d+\.xlsx$/);
  // The readers open this path straight away.
  expect(mockFiles.has(`file://${filePath}`)).toBe(true);
});

it('a copy from today stays; one from three days ago goes', async () => {
  const dir = 'file:///data/user/0/app/cache/attached';
  mockFiles.set(`${dir}/fresh.png`, Date.now() - 60_000);
  mockFiles.set(`${dir}/old.png`, Date.now() - 3 * 86_400_000);
  await pickAttachment();
  expect(mockFiles.has(`${dir}/fresh.png`)).toBe(true);
  expect(mockFiles.has(`${dir}/old.png`)).toBe(false);
});
