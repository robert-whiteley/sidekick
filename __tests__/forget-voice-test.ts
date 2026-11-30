/**
 * Settings → Forget my voice, on a real SQLite database (Node's own, in memory): the owner's
 * voiceprint goes (here and in the native listener), their lines stay theirs, and the voice is
 * learned again, into the same person, from their next question.
 */
import { forgetOwnerVoice, learnOwnerVoice, ownerVoice } from '@/memory/store';

type Sqlite = {
  DatabaseSync: new (path: string) => {
    exec(sql: string): void;
    prepare(sql: string): {
      all(...p: unknown[]): Record<string, unknown>[];
      run(...p: unknown[]): { changes: number | bigint; lastInsertRowid: number | bigint };
    };
  };
};
const { DatabaseSync } = (
  process as unknown as { getBuiltinModule(id: string): Sqlite }
).getBuiltinModule('node:sqlite');
const mockSqlite = new DatabaseSync(':memory:');
const mockSetOwner = jest.fn();

jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: { listenSetOwnerVoice: (c: number[] | null) => mockSetOwner(c) },
}));
jest.mock('@/engine/downloads', () => ({ isDownloaded: () => false, modelPath: () => '' }));
jest.mock('@/engine/settings', () => ({ getSettings: () => ({}) }));
jest.mock('@/engine/places', () => ({ here: () => null, placeName: () => null }));
jest.mock('@/engine/location-track', () => ({ noteFix: async () => false }));
jest.mock('@/memory/places-store', () => ({ momentIdsAtNamedPlace: async () => null }));
jest.mock('@op-engineering/op-sqlite', () => ({ open: jest.fn() }));
jest.mock('@/memory/db', () => ({
  ...jest.requireActual('@/memory/db'),
  getDb: async () => ({
    execute: async (sql: string, params: unknown[] = []) => {
      const st = mockSqlite.prepare(sql);
      if (/^\s*(SELECT|PRAGMA)/i.test(sql)) return { rows: st.all(...params) };
      const r = st.run(...params);
      return { rows: [], rowsAffected: Number(r.changes), insertId: Number(r.lastInsertRowid) };
    },
  }),
}));

beforeAll(() => {
  mockSqlite.exec(`
    CREATE TABLE speakers (id INTEGER PRIMARY KEY, name TEXT, is_owner INTEGER NOT NULL DEFAULT 0,
      centroid TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 1, consented_at INTEGER,
      label_no INTEGER);
    CREATE TABLE moments (id INTEGER PRIMARY KEY, kind TEXT NOT NULL, at INTEGER NOT NULL,
      text TEXT NOT NULL DEFAULT '', speaker_id INTEGER);
  `);
});

beforeEach(() => {
  mockSqlite.exec('DELETE FROM moments; DELETE FROM speakers');
  mockSetOwner.mockClear();
  jest.spyOn(console, 'log').mockImplementation(() => {});
});

afterEach(() => jest.restoreAllMocks());

const owners = () => mockSqlite.prepare('SELECT * FROM speakers WHERE is_owner = 1').all();

test('forgetting the voice deletes it and tells the listener; the owner’s lines stay theirs', async () => {
  mockSqlite.exec(`INSERT INTO speakers (id, is_owner, centroid, count) VALUES (1, 1, '[0.6,0.8]', 12);
    INSERT INTO moments (kind, at, text, speaker_id) VALUES ('question', 1, 'What time is it?', 1);`);
  expect(await ownerVoice()).toEqual([0.6, 0.8]);

  await forgetOwnerVoice();

  expect(await ownerVoice()).toBeNull();
  expect(mockSetOwner).toHaveBeenLastCalledWith(null);
  expect(owners()).toEqual([expect.objectContaining({ id: 1, centroid: '[]', count: 0 })]);
  expect(mockSqlite.prepare('SELECT speaker_id FROM moments').all()).toEqual([{ speaker_id: 1 }]);
});

test('the next question teaches the voice again, into the same person', async () => {
  mockSqlite.exec(
    `INSERT INTO speakers (id, is_owner, centroid, count) VALUES (1, 1, '[0.6,0.8]', 12)`,
  );
  await forgetOwnerVoice();

  await learnOwnerVoice([1, 0]);

  expect(await ownerVoice()).toEqual([1, 0]);
  expect(mockSetOwner).toHaveBeenLastCalledWith([1, 0]);
  expect(owners()).toEqual([expect.objectContaining({ id: 1, centroid: '[1,0]', count: 1 })]);
});
