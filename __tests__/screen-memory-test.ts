/**
 * Screen memory on the one timeline: kept as moments of kind 'screen' in the encrypted database,
 * 7 days by default, excluded apps and secrets left out, switch off drops everything waiting,
 * recency is a ranking signal, and it stays out of backups and exports unless chosen. Run on a real
 * SQLite database (Node's own, in memory).
 */
import { backupRowFilter } from '@/backup/backup-logic';
import {
  DEFAULT_RETENTION_DAYS,
  keepInBackup,
  MIN_CHARS,
  planKeep,
  rankWithRecency,
  retentionCutoff,
  retentionOf,
  SAME_SCREEN_MS,
  screenKey,
  withScreenRecency,
} from '@/memory/screen-memory-logic';
import {
  DEFAULT_EXCLUDED,
  DISCLOSURE_VERSION,
  screenForMemory,
} from '@/engine/screen-service-logic';

import {
  countScreenMemories,
  deleteScreenMemories,
  ingestScreen,
  pruneScreen,
} from '@/memory/screen-memory';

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

const mockState = {
  lines: [] as string[],
  settings: {} as Record<string, unknown>,
};

jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: {
    deleteFile: jest.fn(),
    screenDrain: () => {
      const l = mockState.lines;
      mockState.lines = [];
      return l;
    },
    screenClearPending: () => {
      mockState.lines = [];
    },
  },
}));
jest.mock('@/engine/downloads', () => ({ isDownloaded: () => false, modelPath: () => '' }));
jest.mock('@/engine/settings', () => ({ getSettings: () => mockState.settings }));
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

const DAY = 86_400_000;
const NOW = 1_800_000_000_000;
const CONSENT = { at: 1, version: DISCLOSURE_VERSION };
const PAGE =
  'Welcome to the example news site\nThe council has approved the new library plan\nOpening is planned for spring';

const snap = (over: Record<string, unknown> = {}) =>
  JSON.stringify({
    at: NOW - 1000,
    pkg: 'com.example.news',
    app: 'Example News',
    text: PAGE,
    ...over,
  });

beforeAll(() => {
  mockSqlite.exec(`
    CREATE TABLE moments (id INTEGER PRIMARY KEY, kind TEXT NOT NULL, at INTEGER NOT NULL,
      text TEXT NOT NULL DEFAULT '', speaker_id INTEGER, photo_path TEXT, audio_path TEXT,
      embedded INTEGER NOT NULL DEFAULT 0, source_key TEXT, source_ver TEXT, shown TEXT);
    CREATE TABLE moments_vec (id INTEGER PRIMARY KEY);
    CREATE TABLE photos_vec (id INTEGER PRIMARY KEY);
    CREATE TABLE facts (id INTEGER PRIMARY KEY, text TEXT NOT NULL, status TEXT NOT NULL,
      at INTEGER NOT NULL, speaker_id INTEGER);
    CREATE TABLE activity (id INTEGER PRIMARY KEY, at INTEGER, tool TEXT, kind TEXT,
      app TEXT NOT NULL DEFAULT '', item TEXT NOT NULL DEFAULT '', open TEXT, status TEXT,
      note TEXT NOT NULL DEFAULT '', by TEXT);
    CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  `);
});

beforeEach(() => {
  for (const t of ['moments', 'moments_vec', 'photos_vec', 'facts', 'activity', 'meta'])
    mockSqlite.exec(`DELETE FROM ${t}`);
  mockState.lines = [];
  mockState.settings = {
    screenMemory: true,
    screenConsent: CONSENT,
    screenMemoryConsent: CONSENT,
    screenExcluded: [...DEFAULT_EXCLUDED],
    screenRetentionDays: 7,
    screenInBackup: false,
  };
  jest.spyOn(Date, 'now').mockReturnValue(NOW);
});
afterEach(() => jest.restoreAllMocks());

describe('what is kept', () => {
  it('keeps a page as a screen moment with its app and a stable key', () => {
    const k = planKeep(
      { at: NOW, pkg: 'com.example.news', app: 'Example News', text: PAGE },
      [],
      7,
      NOW,
    )!;
    expect(k.text).toMatch(/^Seen on screen in Example News:\n/);
    expect(k.key).toBe(screenKey('com.example.news', screenForMemory(PAGE)));
    expect(k.key).toMatch(/^screen:com\.example\.news:/);
  });

  it('leaves out excluded apps, short screens, secrets-only screens and old snapshots', () => {
    const base = { at: NOW, app: 'x', text: PAGE };
    expect(planKeep({ ...base, pkg: 'com.monzo.android' }, DEFAULT_EXCLUDED, 7, NOW)).toBeNull();
    expect(planKeep({ ...base, pkg: 'app.ondevice.sidekick' }, [], 7, NOW)).toBeNull();
    expect(
      planKeep({ ...base, pkg: 'a.b', text: 'x'.repeat(MIN_CHARS - 1) }, [], 7, NOW),
    ).toBeNull();
    expect(
      planKeep(
        { ...base, pkg: 'a.b', text: 'Your code is 123456\n4111 1111 1111 1111' },
        [],
        7,
        NOW,
      ),
    ).toBeNull();
    expect(planKeep({ ...base, pkg: 'a.b', at: NOW - 8 * DAY }, [], 7, NOW)).toBeNull();
    expect(planKeep({ ...base, pkg: 'a.b', at: NOW + 10 * 60_000 }, [], 7, NOW)).toBeNull();
  });

  it('strips code and card lines but keeps the rest of the screen', () => {
    const k = planKeep(
      {
        at: NOW,
        pkg: 'a.b',
        text: `${PAGE}\nYour verification code is 482913\n4111 1111 1111 1111`,
      },
      [],
      7,
      NOW,
    )!;
    expect(k.text).toContain('library plan');
    expect(k.text).not.toContain('482913');
    expect(k.text).not.toContain('4111');
  });

  it('retention is 7 days by default and never zero or forever', () => {
    expect(DEFAULT_RETENTION_DAYS).toBe(7);
    expect(retentionOf(undefined)).toBe(7);
    expect(retentionOf(0)).toBe(7);
    expect(retentionOf(-3)).toBe(7);
    expect(retentionOf(3)).toBe(3);
    expect(retentionCutoff(undefined, NOW)).toBe(NOW - 7 * DAY);
  });
});

describe('the database', () => {
  it('saves snapshots as screen moments, once each', async () => {
    mockState.lines = [snap(), snap(), snap({ pkg: 'com.monzo.android' })];
    expect(await ingestScreen(NOW)).toBe(1);
    const rows = mockSqlite.prepare('SELECT kind, text, source_key FROM moments').all();
    expect(rows).toHaveLength(1);
    expect(rows[0].kind).toBe('screen');
    expect(String(rows[0].text)).toContain('library plan');
    expect(await countScreenMemories()).toBe(1);
  });

  it('seen again later: the same memory moves to the later time (recency), not a copy', async () => {
    mockState.lines = [snap({ at: NOW - 3 * DAY })];
    await ingestScreen(NOW);
    mockState.lines = [snap({ at: NOW - 1000 })];
    expect(await ingestScreen(NOW)).toBe(0);
    const rows = mockSqlite.prepare('SELECT at FROM moments').all();
    expect(rows).toHaveLength(1);
    expect(rows[0].at).toBe(NOW - 1000);
    // Only a little later: left alone.
    mockState.lines = [snap({ at: NOW - 1000 + SAME_SCREEN_MS / 2 })];
    await ingestScreen(NOW);
    expect(mockSqlite.prepare('SELECT at FROM moments').all()[0].at).toBe(NOW - 1000);
  });

  it('keeps nothing while the second switch is off, or either yes is missing, and drops what waited', async () => {
    for (const patch of [
      { screenMemory: false },
      { screenMemoryConsent: null },
      { screenConsent: null },
      { screenConsent: { at: 1, version: DISCLOSURE_VERSION - 1 } },
    ]) {
      mockState.settings = { ...mockState.settings, ...patch };
      mockState.lines = [snap()];
      expect(await ingestScreen(NOW)).toBe(0);
      expect(mockState.lines).toEqual([]);
    }
    expect(await countScreenMemories()).toBe(0);
  });

  it('deletes screen memories older than the retention, and only those', async () => {
    const ins = mockSqlite.prepare('INSERT INTO moments (kind, at, text) VALUES (?, ?, ?)');
    ins.run('screen', NOW - 8 * DAY, 'old screen');
    ins.run('screen', NOW - 1 * DAY, 'new screen');
    ins.run('speech', NOW - 30 * DAY, 'something said long ago');
    await pruneScreen(NOW);
    const left = mockSqlite
      .prepare('SELECT text FROM moments ORDER BY id')
      .all()
      .map((r) => r.text);
    expect(left).toEqual(['new screen', 'something said long ago']);
  });

  it('a chosen retention applies', async () => {
    mockState.settings = { ...mockState.settings, screenRetentionDays: 1 };
    mockSqlite
      .prepare('INSERT INTO moments (kind, at, text) VALUES (?, ?, ?)')
      .run('screen', NOW - 2 * DAY, 'two days old');
    await pruneScreen(NOW);
    expect(await countScreenMemories()).toBe(0);
  });

  it('delete all removes every screen memory and nothing else', async () => {
    const ins = mockSqlite.prepare('INSERT INTO moments (kind, at, text) VALUES (?, ?, ?)');
    ins.run('screen', NOW, 'a');
    ins.run('screen', NOW, 'b');
    ins.run('note', NOW, 'my note');
    mockState.lines = [snap()];
    await deleteScreenMemories();
    expect(
      mockSqlite
        .prepare('SELECT text FROM moments')
        .all()
        .map((r) => r.text),
    ).toEqual(['my note']);
    expect(mockState.lines).toEqual([]);
  });
});

describe('recency as a ranking signal on the one timeline', () => {
  const meta = new Map([
    [1, { kind: 'speech', at: NOW - 1000 }],
    [2, { kind: 'screen', at: NOW - 3_600_000 }],
    [3, { kind: 'screen', at: NOW - 6 * DAY }],
    [4, { kind: 'note', at: NOW }],
  ]);

  it('a recent screen memory moves up a little; an old one does not; other kinds keep their order', () => {
    // Fused order 1,3,2,4: the screen seen an hour ago passes the one from six days ago and the speech.
    expect(rankWithRecency([1, 3, 2, 4], meta, NOW)).toEqual([2, 1, 3, 4]);
    // With no screen memories among them, nothing moves.
    expect(rankWithRecency([4, 1], meta, NOW)).toEqual([4, 1]);
  });

  it('recency lifts a result only a few places, never to the top over a better match', () => {
    const many = new Map<number, { kind: string; at: number }>();
    const ids = Array.from({ length: 12 }, (_, i) => i + 1);
    for (const id of ids) many.set(id, { kind: id === 12 ? 'screen' : 'note', at: NOW });
    const at = rankWithRecency(ids, many, NOW).indexOf(12);
    expect(at).toBeGreaterThan(0);
    expect(at).toBeLessThan(11);
  });

  it('is applied to search results from the database', async () => {
    const ins = mockSqlite.prepare('INSERT INTO moments (kind, at, text) VALUES (?, ?, ?)');
    const a = Number(ins.run('speech', NOW - 5000, 'a').lastInsertRowid);
    const b = Number(ins.run('screen', NOW - 6 * DAY, 'b').lastInsertRowid);
    const c = Number(ins.run('screen', NOW - 60_000, 'c').lastInsertRowid);
    const db = {
      execute: async (sql: string, p: unknown[] = []) => ({
        rows: mockSqlite.prepare(sql).all(...p),
      }),
    };
    expect(await withScreenRecency(db, [a, b, c], NOW)).toEqual([c, a, b]);
    expect(await withScreenRecency(db, [a], NOW)).toEqual([a]);
  });
});

describe('backups and exports', () => {
  it('leave screen memories out unless the user chose them in', () => {
    expect(backupRowFilter('moments', false)).toBe(" AND kind != 'screen'");
    expect(backupRowFilter('moments', true)).toBe('');
    expect(backupRowFilter('facts', false)).toBe('');
    expect(keepInBackup('screen', false)).toBe(false);
    expect(keepInBackup('screen', true)).toBe(true);
    expect(keepInBackup('speech', false)).toBe(true);
  });

  it('the filter selects the right rows from a real table', () => {
    const ins = mockSqlite.prepare('INSERT INTO moments (kind, at, text) VALUES (?, ?, ?)');
    ins.run('screen', 1, 's');
    ins.run('speech', 2, 'x');
    const q = (inc: boolean) =>
      mockSqlite
        .prepare(
          `SELECT kind FROM moments WHERE id > ?${backupRowFilter('moments', inc)} ORDER BY id`,
        )
        .all(0)
        .map((r) => r.kind);
    expect(q(false)).toEqual(['speech']);
    expect(q(true)).toEqual(['screen', 'speech']);
  });
});
