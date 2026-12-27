/**
 * The phone's file picker opens only for a request that wants a file (find-wanted.ts,
 * phone-search.ts). The model's letter is given; the words of the requests are made up.
 */
import { WANTED_SYSTEM, parseWanted, searchGate } from '@/engine/find-wanted';
import { findOnPhone, findPhotoList, type FindRequest } from '@/engine/phone-search';

const mockSettings = {
  sourceGallery: false,
  sourceFolders: false,
  folderUris: [] as string[],
  fileUris: [] as string[],
};
let mockLetter = 'C';
const mockPick = jest.fn(async () => 0);
const mockAsked = jest.fn();
jest.mock('@/engine/settings', () => ({
  getSettings: () => ({ ...mockSettings }),
  updateSettings: (p: object) => Object.assign(mockSettings, p),
}));
jest.mock('@/engine/llm', () => ({
  askLlm: async (_p: string, _i: null, _t: unknown, o: { system: string }) => {
    mockAsked(o.system);
    return { text: mockLetter };
  },
}));
jest.mock('../modules/sidekick-native', () => ({ __esModule: true, default: {} }));
jest.mock('@/memory/db', () => ({ getDb: jest.fn(), vecParam: jest.fn() }));
jest.mock('@/memory/gallery', () => ({}));
jest.mock('@/memory/store', () => ({}));
jest.mock('@/engine/closer-look', () => ({}));
jest.mock('@/engine/file-actions', () => ({}));
jest.mock('@/memory/sources', () => ({
  PICK_START: { downloads: 'downloads' },
  pickFiles: () => mockPick(),
}));

const find = async (letter: string, type: FindRequest['type'], files = false) => {
  mockLetter = letter;
  Object.assign(mockSettings, {
    sourceGallery: false,
    sourceFolders: files,
    folderUris: [],
    fileUris: files ? ['content://f'] : [],
  });
  mockPick.mockClear();
  mockAsked.mockClear();
  const req: FindRequest = { what: 'x', type, newest: false };
  return findOnPhone(
    'x',
    req,
    () => {},
    () => {},
  );
};

test('photos wanted with photo search off: says so with its setting, and opens no picker', async () => {
  for (const [letter, type] of [
    ['B', 'any'],
    ['B', 'file'],
    ['A', 'photo'],
  ] as const) {
    const r = await find(letter, type);
    expect(r.text).toMatch(/^Photo search is off/);
    expect(r.link).toMatchObject({ href: '/settings/phone-search' });
    expect(mockPick).not.toHaveBeenCalled();
  }
  // The same when some files are allowed: they are not searched for a photo.
  expect((await find('B', 'any', true)).text).toMatch(/^Photo search is off/);
  expect((await findPhotoList({ what: 'x', type: 'photo', newest: false }, () => {})).text).toMatch(
    /^Photo search is off/,
  );
});

test('only a file opens the picker: not a thing, whatever the tool was filled with', async () => {
  for (const type of ['any', 'file'] as const)
    for (const letter of ['C', '', 'maybe', 'yes']) {
      const r = await find(letter, type);
      expect(r.text).toMatch(/^Phone search is off/);
      expect(mockPick).not.toHaveBeenCalled();
    }
  await find('A', 'any');
  expect(mockPick).toHaveBeenCalledTimes(1);
  expect(mockAsked).toHaveBeenCalledWith(WANTED_SYSTEM);
  // Nothing picked: the setting is as it was.
  expect(mockSettings.sourceFolders).toBe(false);
});

test('the gate', () => {
  const none = { photos: false, files: false };
  expect(searchGate('file', none)).toBe('pick');
  expect(searchGate('photo', none)).toBe('photos off');
  expect(searchGate('other', none)).toBe('off');
  expect(searchGate('photo', { photos: false, files: true })).toBe('photos off');
  expect(searchGate('file', { photos: true, files: false })).toBe('search');
  expect(searchGate('other', { photos: false, files: true })).toBe('search');
  expect(['A', '*B*', 'C.', 'Letter', ''].map(parseWanted)).toEqual([
    'file',
    'photo',
    'other',
    'other',
    'other',
  ]);
});
