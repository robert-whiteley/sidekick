/**
 * Vectors made while the app is idle give way to a question: after a restore, thousands of notes and
 * photos wait for theirs, and one native call held the memory-search model for 64 of them (about
 * 20 s on a Pixel 5, 27 Dec) while the question waited. On a real SQLite database.
 */
import { embedPending, searchMemory } from '@/memory/store';
import { MIGRATIONS } from '@/memory/db';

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

/** Native calls, each held until it is let go when [mockHeld] is on. */
const mockCalls: { kind: 'text' | 'photo'; n: number }[] = [];
let mockAfter: () => void = () => {};
let mockPhoto: Promise<void> | null = null;
jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: {
    fileExists: () => true,
    embed: async (_m: string, texts: string[]) => {
      mockCalls.push({ kind: 'text', n: texts.length });
      mockAfter();
      return texts.map(() => [1, 0]);
    },
    embedImages: async () => {
      mockCalls.push({ kind: 'photo', n: 1 });
      await mockPhoto;
      mockAfter();
      return [[1, 0]];
    },
  },
}));
jest.mock('@/engine/downloads', () => ({ isDownloaded: () => true, modelPath: () => 'm' }));
jest.mock('@/engine/storage-guard', () => ({ mayGrowMemory: () => true, guardWrite: () => {} }));
jest.mock('@/engine/photo-ocr', () => ({ ocrReady: () => false }));
jest.mock('@/engine/settings', () => ({ getSettings: () => ({}) }));
jest.mock('@/engine/places', () => ({ here: () => null, placeName: () => null }));
jest.mock('@/engine/location-track', () => ({ noteFix: async () => false }));
jest.mock('@/memory/places-store', () => ({ momentIdsAtNamedPlace: async () => null }));
const mockDb = {
  execute: async (sql: string, params: unknown[] = []) => {
    const st = mockSqlite.prepare(sql);
    if (/^\s*(SELECT|PRAGMA)/i.test(sql)) return { rows: st.all(...params) };
    const r = st.run(...params);
    return { rows: [], rowsAffected: Number(r.changes), insertId: Number(r.lastInsertRowid) };
  },
  transaction: async (f: (tx: unknown) => Promise<void>) => f(mockDb),
};
jest.mock('@op-engineering/op-sqlite', () => ({ open: jest.fn() }));
jest.mock('@/memory/db', () => ({
  ...jest.requireActual('@/memory/db'),
  getDb: async () => mockDb,
}));

beforeAll(() => {
  // The app's tables these paths touch, as db.ts makes them (first release + every migration).
  mockSqlite.exec(`
    CREATE TABLE speakers (id INTEGER PRIMARY KEY, name TEXT, is_owner INTEGER NOT NULL DEFAULT 0,
      centroid TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 1, consented_at INTEGER);
    CREATE TABLE moments (id INTEGER PRIMARY KEY, kind TEXT NOT NULL, at INTEGER NOT NULL,
      text TEXT NOT NULL DEFAULT '', speaker_id INTEGER REFERENCES speakers(id) ON DELETE SET NULL,
      photo_path TEXT, embedded INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE moments_vec (id INTEGER PRIMARY KEY, embedding TEXT);
    CREATE TABLE photos_vec (id INTEGER PRIMARY KEY, embedding TEXT);
    CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT);
    CREATE TABLE facts (id INTEGER PRIMARY KEY, text TEXT NOT NULL, status TEXT NOT NULL, at INTEGER NOT NULL);
    CREATE TABLE followups (id INTEGER PRIMARY KEY, kind TEXT NOT NULL, title TEXT NOT NULL,
      due_at INTEGER, all_day INTEGER NOT NULL DEFAULT 0, when_text TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL, created_at INTEGER NOT NULL,
      source_moment_id INTEGER REFERENCES moments(id) ON DELETE SET NULL);
  `);
  const have = (t: string) =>
    mockSqlite
      .prepare(`PRAGMA table_info(${t})`)
      .all()
      .map((r) => r.name);
  for (const m of MIGRATIONS)
    if (have(m.table).length && !have(m.table).includes(m.column)) mockSqlite.exec(m.ddl);
});

beforeEach(() => {
  mockCalls.length = 0;
  mockAfter = () => {};
  mockPhoto = null;
  for (const t of ['followups', 'facts', 'moments', 'speakers', 'moments_vec', 'photos_vec'])
    mockSqlite.exec(`DELETE FROM ${t}`);
});

const notes = (n: number) => {
  for (let i = 0; i < n; i++)
    mockSqlite
      .prepare("INSERT INTO moments (kind, at, text) VALUES ('note', ?, ?)")
      .run(i, `n${i}`);
};
const photos = (n: number) => {
  for (let i = 0; i < n; i++)
    mockSqlite
      .prepare("INSERT INTO moments (kind, at, text, photo_path) VALUES ('photo', ?, '', 'p.jpg')")
      .run(i);
};
const done = () =>
  mockSqlite
    .prepare('SELECT text FROM moments WHERE embedded = 1 ORDER BY id DESC')
    .all()
    .map((r) => r.text);

test('a question stops the notes within a few, and nothing more starts until it is over', async () => {
  notes(64);
  let asked = false;
  mockAfter = () => (asked = true);
  await embedPending(64, { photos: false, isBusy: () => asked });
  expect(mockCalls).toEqual([{ kind: 'text', n: 4 }]);
  expect(done()).toEqual(['n63', 'n62', 'n61', 'n60']);
  await embedPending(64, { photos: true, isBusy: () => asked });
  expect(mockCalls).toHaveLength(1);
});

test('with nobody asking, the whole batch is done, a few at a time', async () => {
  notes(10);
  expect(await embedPending(64, { photos: false })).toBe(10);
  expect(mockCalls.map((c) => c.n)).toEqual([4, 4, 2]);
});

test('a question met by a photo in hand searches by words and does not wait for the photo', async () => {
  photos(3);
  let letGo = () => {};
  mockPhoto = new Promise((r) => (letGo = r));
  let asked = false;
  const idle = embedPending(64, { photos: true, isBusy: () => asked });
  await new Promise((r) => setTimeout(r, 5));
  expect(mockCalls).toEqual([{ kind: 'photo', n: 1 }]);
  asked = true;
  const found = searchMemory('where are my keys').then(
    () => 'answered',
    () => 'answered',
  );
  expect(await Promise.race([found, new Promise((r) => setTimeout(() => r('waits'), 200))])).toBe(
    'answered',
  );
  letGo();
  await idle;
  // The photo in hand was finished; the two after it were not begun.
  expect(mockCalls).toEqual([{ kind: 'photo', n: 1 }]);
});

test('a question gives only the newest few notes their vector first', async () => {
  notes(30);
  await searchMemory('where are my keys').catch(() => []);
  expect(mockCalls[0]).toEqual({ kind: 'text', n: 4 });
  // Then its own words.
  expect(mockCalls.slice(1)).toEqual([{ kind: 'text', n: 1 }]);
  // One that needs no note, and takes along only what surely matches, waits for none.
  mockCalls.length = 0;
  await searchMemory('who was the first king', 2, new Date(), { sure: true }).catch(() => []);
  expect(mockCalls).toEqual([{ kind: 'text', n: 1 }]);
});
