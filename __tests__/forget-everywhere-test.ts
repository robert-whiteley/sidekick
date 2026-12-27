/**
 * "Forget my bike lock code" must take it out of every place it was kept (h2h R14: the code was
 * still listed after it was forgotten): the line where it was said, the answers that gave it back,
 * conversation notes (summaries), text read from frames, the record of what Sidekick did, and the
 * running chat. Run on a real SQLite database (Node's own, in memory).
 */
import { deleteFact, forgetFactEverywhere, afterFactsForgotten, saveFact } from '@/memory/store';
import { containsExact, needlesOf, scrubChat, scrubSentences } from '@/memory/forget-scope-logic';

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

jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: { deleteFile: jest.fn() },
}));
jest.mock('@/engine/downloads', () => ({ isDownloaded: () => false, modelPath: () => '' }));
jest.mock('@/engine/settings', () => ({ getSettings: () => ({}) }));
jest.mock('@/engine/places', () => ({ here: () => null, placeName: () => null }));
jest.mock('@/engine/location-track', () => ({ noteFix: async () => false }));
jest.mock('@/memory/places-store', () => ({ momentIdsAtNamedPlace: async () => null }));
jest.mock('@op-engineering/op-sqlite', () => ({ open: jest.fn() }));
jest.mock('@/memory/timeline', () => ({
  beforeMomentsDeleted: async () => {},
  afterMomentsDeleted: async () => {},
  clearTimeline: async () => {},
}));
jest.mock('@/memory/reclaim', () => ({ scheduleReclaim: () => {}, reclaimSpace: async () => {} }));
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
    CREATE TABLE moments (id INTEGER PRIMARY KEY, kind TEXT NOT NULL, at INTEGER NOT NULL,
      text TEXT NOT NULL DEFAULT '', speaker_id INTEGER, photo_path TEXT, audio_path TEXT,
      embedded INTEGER NOT NULL DEFAULT 0, shown TEXT);
    CREATE TABLE moments_vec (id INTEGER PRIMARY KEY);
    CREATE TABLE photos_vec (id INTEGER PRIMARY KEY);
    CREATE TABLE facts (id INTEGER PRIMARY KEY, text TEXT NOT NULL, status TEXT NOT NULL,
      at INTEGER NOT NULL, speaker_id INTEGER);
    CREATE TABLE activity (id INTEGER PRIMARY KEY, at INTEGER, tool TEXT, kind TEXT,
      app TEXT NOT NULL DEFAULT '', item TEXT NOT NULL DEFAULT '', open TEXT, status TEXT,
      note TEXT NOT NULL DEFAULT '', by TEXT);
    CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE gallery (id INTEGER PRIMARY KEY, text TEXT NOT NULL DEFAULT '');
  `);
});

const moment = (kind: string, text: string) => {
  const id = Number(
    mockSqlite.prepare('INSERT INTO moments (kind, at, text) VALUES (?, 1, ?)').run(kind, text)
      .lastInsertRowid,
  );
  mockSqlite.prepare('INSERT INTO moments_vec (id) VALUES (?)').run(id);
  return id;
};
const count = (sql: string) => Number(mockSqlite.prepare(sql).all()[0].n);

beforeEach(() => {
  for (const t of ['moments', 'moments_vec', 'photos_vec', 'facts', 'activity', 'meta', 'gallery'])
    mockSqlite.exec(`DELETE FROM ${t}`);
  afterFactsForgotten.length = 0;
});

test('needles: the fact, and the codes in it, but never a year', () => {
  expect(needlesOf('my bike lock code is 3307')).toEqual(['my bike lock code is 3307', '3307']);
  expect(needlesOf('My appointment is on 12 March 2026.')).toEqual([
    'my appointment is on 12 march 2026',
  ]);
  expect(needlesOf('wifi code AB12CD')).toContain('ab12cd');
});

test('forgetting a fact removes every copy of it, with its embedding, and keeps the rest', async () => {
  await saveFact('my bike lock code is 3307');
  await saveFact('I am vegetarian');
  const said = moment('speech', 'Remember that my bike lock code is 3307');
  const answer = moment('answer', 'Q: What is my bike lock code?\nA: Your bike lock code is 3307.');
  const summary = moment('conversation_note', 'Talked about the bike. Lock code 3307 was said.');
  const frame = moment('frame_text', 'Sticker on the lock: 3307');
  const keep = moment('speech', 'I will cycle to work tomorrow');
  const keepVeg = moment('speech', 'I am vegetarian');
  mockSqlite
    .prepare(
      "INSERT INTO activity (at, tool, kind, item, note, status) VALUES (1, 'remember', 'note', 'Remember my bike lock code is 3307', '', 'done')",
    )
    .run();
  mockSqlite
    .prepare("INSERT INTO meta (key, value) VALUES ('conversationNotes.live', ?)")
    .run('{"text":"code 3307"}');
  mockSqlite.prepare("INSERT INTO gallery (text) VALUES ('lock 3307 photo')").run();
  const seen: string[][] = [];
  afterFactsForgotten.push((n) => void seen.push(n));

  const id = Number(mockSqlite.prepare("SELECT id FROM facts WHERE text LIKE '%3307'").all()[0].id);
  await deleteFact(id);

  const left = mockSqlite
    .prepare('SELECT id FROM moments ORDER BY id')
    .all()
    .map((r) => r.id);
  expect(left).toEqual([keep, keepVeg]);
  for (const gone of [said, answer, summary, frame])
    expect(count(`SELECT COUNT(*) n FROM moments_vec WHERE id = ${gone}`)).toBe(0);
  expect(count('SELECT COUNT(*) n FROM moments_vec')).toBe(2);
  expect(count("SELECT COUNT(*) n FROM facts WHERE text LIKE '%3307%'")).toBe(0);
  expect(count('SELECT COUNT(*) n FROM facts')).toBe(1);
  expect(count('SELECT COUNT(*) n FROM activity')).toBe(0);
  expect(count('SELECT COUNT(*) n FROM meta')).toBe(0);
  expect(count("SELECT COUNT(*) n FROM gallery WHERE text <> ''")).toBe(0);
  expect(seen).toHaveLength(1);
  expect(seen[0]).toContain('3307');
});

test('a code shared by very many memories is not used to wipe them', async () => {
  for (let i = 0; i < 30; i++) moment('speech', `item ${i} costs 12345`);
  await forgetFactEverywhere(['the safe code is 12345']);
  expect(count('SELECT COUNT(*) n FROM moments')).toBe(30);
});

test('the running chat loses the turns and summary sentences that carry it', () => {
  const state = {
    summary: 'We talked about bikes. The lock code is 3307. Then lunch.',
    earlier: 'Earlier: code 3307.',
    turns: [
      { q: 'hi', a: 'hello', at: 1 },
      { q: 'what is my bike lock code', a: 'It is 3307', at: 2 },
      { q: 'forget it', a: 'Forget “my bike lock code is 3307”?', at: 3, notes: '' },
    ],
  };
  const out = scrubChat(state, ['3307']);
  expect(out.turns.map((t) => t.q)).toEqual(['hi']);
  expect(out.summary).toBe('We talked about bikes. Then lunch.');
  expect(out.earlier).toBe('');
  expect(scrubSentences('nothing here', ['3307'])).toBe('nothing here');
});

test('near misses are never removed: only the exact fact or code goes', async () => {
  await saveFact('my bike lock code is 3307');
  const keep = [
    moment('speech', 'Order number 133071 is on its way'),
    moment('speech', 'The part is A3307B'),
    moment('speech', 'My bike lock code is 3308'),
    moment('speech', 'I paid 33.07 for the lock'),
    moment('speech', 'My bike lock is red'),
  ];
  const gone = moment('speech', 'the code is 3307, remember it');
  mockSqlite
    .prepare(
      "INSERT INTO activity (at, tool, kind, item, note, status) VALUES (1, 'x', 'note', 'Item 13307', '', 'done')",
    )
    .run();
  mockSqlite.prepare("INSERT INTO gallery (text) VALUES ('sticker 33071')").run();
  const id = Number(mockSqlite.prepare("SELECT id FROM facts WHERE text LIKE '%3307'").all()[0].id);
  await deleteFact(id);
  const left = mockSqlite
    .prepare('SELECT id FROM moments ORDER BY id')
    .all()
    .map((r) => r.id);
  expect(left).toEqual(keep);
  expect(left).not.toContain(gone);
  expect(count('SELECT COUNT(*) n FROM activity')).toBe(1);
  expect(count("SELECT COUNT(*) n FROM gallery WHERE text <> ''")).toBe(1);
});

test('containsExact respects word edges', () => {
  expect(containsExact('code 3307.', '3307')).toBe(true);
  expect(containsExact('code 13307', '3307')).toBe(false);
  expect(containsExact('x3307', '3307')).toBe(false);
});
