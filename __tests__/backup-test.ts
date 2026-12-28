/**
 * Backup and restore, end to end on a real SQLite database (Node's own) and real files in a
 * temporary folder, with the encrypted file written and opened by the Node reference of the
 * format. A backup made on one "phone" is restored onto another whose app has a different
 * version of the tables.
 */
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

import { openBackup, sealBackup } from '../scripts/backup-file-reference';

type Db = {
  exec(sql: string): void;
  prepare(sql: string): {
    all(...p: unknown[]): Record<string, unknown>[];
    run(...p: unknown[]): { changes: number | bigint; lastInsertRowid: number | bigint };
  };
};
const { DatabaseSync } = (
  process as unknown as { getBuiltinModule(id: string): { DatabaseSync: new (p: string) => Db } }
).getBuiltinModule('node:sqlite');

const mockStop: string[] = [];
const mockMoves: number[] = [];
const mockState: { db: Db; root: string; kv: Map<string, string>; free: number } = {
  db: new DatabaseSync(':memory:'),
  root: '',
  kv: new Map(),
  free: 1e12,
};

jest.mock('expo-application', () => ({ nativeApplicationVersion: '1.1.0' }));
jest.mock('expo-secure-store', () => ({}));
jest.mock('expo-file-system', () => {
  const nodeFs = jest.requireActual<typeof import('fs')>('fs');
  const nodePath = jest.requireActual<typeof import('path')>('path');
  const local = (u: string) => decodeURI(u.replace(/^file:\/\//, ''));
  class Directory {
    uri: string;
    constructor(u: string | { uri: string }, name?: string) {
      const base = typeof u === 'string' ? u : u.uri;
      this.uri = name ? `${base.replace(/\/$/, '')}/${name}` : base;
    }
    create() {
      nodeFs.mkdirSync(local(this.uri), { recursive: true });
    }
    get exists() {
      return nodeFs.existsSync(local(this.uri));
    }
    list(): (Directory | File)[] {
      return nodeFs.readdirSync(local(this.uri), { withFileTypes: true }).map((e) => {
        const at = `file://${encodeURI(nodePath.join(local(this.uri), e.name))}`;
        return e.isDirectory() ? new Directory(at) : new File(at);
      });
    }
  }
  class File {
    uri: string;
    constructor(u: string) {
      this.uri = u;
    }
    get exists() {
      return nodeFs.existsSync(local(this.uri));
    }
    get size() {
      return nodeFs.statSync(local(this.uri)).size;
    }
    get parentDirectory() {
      return new Directory(`file://${encodeURI(nodePath.dirname(local(this.uri)))}`);
    }
    create() {
      nodeFs.mkdirSync(nodePath.dirname(local(this.uri)), { recursive: true });
      nodeFs.writeFileSync(local(this.uri), '');
    }
    delete() {
      nodeFs.rmSync(local(this.uri));
    }
    writeSync(data: string | Uint8Array) {
      nodeFs.writeFileSync(local(this.uri), data);
    }
  }
  return {
    File,
    Directory,
    Paths: {
      get document() {
        return { uri: `file://${encodeURI(`${mockState.root}/Documents`)}/` };
      },
      get availableDiskSpace() {
        return mockState.free;
      },
    },
  };
});
jest.mock('../modules/sidekick-native', () => {
  const nodeFs = jest.requireActual<typeof import('fs')>('fs');
  const nodePath = jest.requireActual<typeof import('path')>('path');
  const ref = jest.requireActual<typeof import('../scripts/backup-file-reference')>(
    '../scripts/backup-file-reference',
  );
  return {
    __esModule: true,
    default: {
      getDeviceInfo: () => ({ filesDir: mockState.root }),
      kvGet: (k: string) => mockState.kv.get(k) ?? null,
      kvSet: (k: string, v: string | null) =>
        v === null ? mockState.kv.delete(k) : mockState.kv.set(k, v),
      fileExists: (p: string) => nodeFs.existsSync(p) && nodeFs.statSync(p).isFile(),
      readText: (p: string) => (nodeFs.existsSync(p) ? nodeFs.readFileSync(p, 'utf8') : null),
      deleteFile: (p: string) => {
        nodeFs.rmSync(p, { recursive: true, force: true });
        return true;
      },
      listenStop: () => {},
      fileJob: () => null,
      fileJobStop: (job: string) => void mockStop.push(job),
      moveFiles: async (from: string[], to: string[]) => {
        mockMoves.push(from.length);
        return from.map((f, i) => {
          if (!nodeFs.existsSync(f)) return false;
          nodeFs.mkdirSync(nodePath.dirname(to[i]), { recursive: true });
          nodeFs.renameSync(f, to[i]);
          return true;
        });
      },
      backupWrite: async (dest: string, pass: string, names: string[], paths: string[]) => {
        if (mockStop.length) return { ok: false, code: 'stopped' };
        const entries = names
          .map((name, i) => ({ name, p: paths[i] }))
          .filter((e) => nodeFs.existsSync(e.p))
          .map((e) => ({ name: e.name, data: nodeFs.readFileSync(e.p) }));
        nodeFs.mkdirSync(nodePath.dirname(dest), { recursive: true });
        nodeFs.writeFileSync(
          dest,
          ref.sealBackup(pass, entries, {
            iterations: 10,
            chunk: 4096,
            salt: Buffer.alloc(16, 7),
            prefix: Buffer.alloc(7, 9),
          }),
        );
        return { ok: true, files: entries.length };
      },
      backupRead: async (src: string, pass: string, destDir: string) => {
        try {
          const entries = ref.openBackup(pass, nodeFs.readFileSync(src));
          for (const e of entries) {
            const to = nodePath.join(destDir, e.name);
            nodeFs.mkdirSync(nodePath.dirname(to), { recursive: true });
            nodeFs.writeFileSync(to, e.data);
          }
          return { ok: true, files: entries.length };
        } catch (e) {
          return { ok: false, code: (e as Error).message };
        }
      },
    },
  };
});
jest.mock('@/memory/db', () => {
  const run = async (sql: string, params: unknown[] = []) => {
    const st = mockState.db.prepare(sql);
    if (/^\s*(SELECT|PRAGMA)/i.test(sql)) return { rows: st.all(...params) };
    st.run(...params);
    return { rows: [] };
  };
  return {
    getDb: async () => ({
      execute: run,
      transaction: async (work: (tx: { execute: typeof run }) => Promise<void>) => {
        mockState.db.exec('BEGIN');
        try {
          await work({ execute: run });
          mockState.db.exec('COMMIT');
        } catch (e) {
          mockState.db.exec('ROLLBACK');
          throw e;
        }
      },
    }),
  };
});
jest.mock('@/backup/self-check', () => ({ formatWorks: async () => true }));

// eslint-disable-next-line import/first
import { BackupError, makeBackup, restoreBackup, stopBackup } from '@/backup/backup';
// eslint-disable-next-line import/first
import {
  backupFileName,
  DATA_VERSION,
  insertFor,
  insideDir,
  isSharedBackup,
  KEEP_MADE_MS,
  KV_BACKED_UP,
  KV_THIS_PHONE,
  passphraseProblem,
  normalisePassphrase,
  readManifest,
  relativePath,
  restoredPath,
  restoredSettings,
  ROWS_PER_PART,
  staleBackups,
  TABLES,
} from '@/backup/backup-logic';
// eslint-disable-next-line import/first
import { listRequest, parseList, sessionRequest } from '@/integrations/drive-backup';

const SCHEMA = (extra = '') => `
  CREATE TABLE speakers (id INTEGER PRIMARY KEY, name TEXT, is_owner INTEGER NOT NULL DEFAULT 0,
    centroid TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 1, notes TEXT NOT NULL DEFAULT '');
  CREATE TABLE moments (id INTEGER PRIMARY KEY, kind TEXT NOT NULL, at INTEGER NOT NULL,
    text TEXT NOT NULL DEFAULT '', speaker_id INTEGER REFERENCES speakers(id) ON DELETE SET NULL,
    photo_path TEXT, audio_path TEXT, embedded INTEGER NOT NULL DEFAULT 0,
    image_embedded INTEGER NOT NULL DEFAULT 0, shown TEXT ${extra});
  CREATE TABLE outbox (id TEXT PRIMARY KEY, draft TEXT NOT NULL, tries INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL, last_error TEXT);
  CREATE TABLE named_places (id INTEGER PRIMARY KEY, name TEXT NOT NULL);
  CREATE TABLE location_track (id INTEGER PRIMARY KEY, at INTEGER NOT NULL);
  CREATE TABLE moments_vec (id INTEGER PRIMARY KEY, embedding BLOB);
  CREATE TABLE photos_vec (id INTEGER PRIMARY KEY, embedding BLOB);
  CREATE TABLE facts (id INTEGER PRIMARY KEY, text TEXT NOT NULL, status TEXT NOT NULL,
    at INTEGER NOT NULL, speaker_id INTEGER REFERENCES speakers(id) ON DELETE CASCADE);
  CREATE TABLE followups (id INTEGER PRIMARY KEY, kind TEXT NOT NULL, title TEXT NOT NULL,
    due_at INTEGER, status TEXT NOT NULL, created_at INTEGER NOT NULL, repeat TEXT);
  CREATE TABLE moment_people (moment_id INTEGER NOT NULL REFERENCES moments(id) ON DELETE CASCADE,
    speaker_id INTEGER NOT NULL REFERENCES speakers(id) ON DELETE CASCADE,
    PRIMARY KEY (moment_id, speaker_id));
  CREATE TABLE photo_descriptions (moment_id INTEGER PRIMARY KEY, at INTEGER NOT NULL);
  CREATE TABLE activity (id INTEGER PRIMARY KEY, at INTEGER NOT NULL, tool TEXT NOT NULL,
    kind TEXT NOT NULL, status TEXT NOT NULL);
  CREATE TABLE video_sources (id INTEGER PRIMARY KEY, kind TEXT NOT NULL, url TEXT, title TEXT,
    ingested_at INTEGER NOT NULL);
  CREATE TABLE scenes (id INTEGER PRIMARY KEY, start_at INTEGER NOT NULL, end_at INTEGER NOT NULL,
    place TEXT, key_moment_id INTEGER REFERENCES moments(id) ON DELETE SET NULL);
  CREATE TABLE frame_meta (moment_id INTEGER PRIMARY KEY REFERENCES moments(id) ON DELETE CASCADE,
    src TEXT NOT NULL DEFAULT 'phone', thumb_path TEXT, ocr_text TEXT,
    scene_id INTEGER REFERENCES scenes(id) ON DELETE SET NULL);
  CREATE TABLE video_segments (moment_id INTEGER PRIMARY KEY REFERENCES moments(id) ON DELETE CASCADE,
    source_id INTEGER NOT NULL REFERENCES video_sources(id) ON DELETE CASCADE,
    t_start_ms INTEGER NOT NULL, t_end_ms INTEGER NOT NULL);
  CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
`;

function phone(extraColumn = ''): typeof mockState {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  db.exec(SCHEMA(extraColumn));
  return {
    db,
    root: fs.mkdtempSync(path.join(os.tmpdir(), 'sk phone ')),
    kv: new Map(),
    free: 1e12,
  };
}
const use = (p: typeof mockState) => Object.assign(mockState, p);
const all = (p: typeof mockState, sql: string) => p.db.prepare(sql).all();

/** A message scheduled on the old phone, with its card in the chat. */
const WAITING = {
  id: 'd1',
  kind: 'message',
  title: 'Message to Wren',
  fields: { name: 'Wren', to: '+15555550100', text: 'Running late', app: 'sms' },
  integration: 'messages',
  status: 'queued',
  note: 'Sends at 18:00',
  at: 1,
  scheduledAt: 2_000,
};

function fillOld(p: typeof mockState) {
  fs.mkdirSync(`${p.root}/data/photos`, { recursive: true });
  fs.mkdirSync(`${p.root}/data/audio`, { recursive: true });
  fs.writeFileSync(`${p.root}/data/photos/100.jpg`, Buffer.alloc(9000, 3));
  fs.writeFileSync(`${p.root}/data/audio/200.opus`, 'opus-bytes');
  p.db.exec(`
    INSERT INTO speakers (id, name, is_owner, centroid, count) VALUES (1, NULL, 1, '[0.6,0.8]', 12),
      (2, 'Sam', 0, '[0.1,0.9]', 4);
    INSERT INTO moments (id, kind, at, text, speaker_id, photo_path, audio_path, embedded, image_embedded) VALUES
      (10, 'question', 1000, 'When is the dentist?', 1, NULL, NULL, 1, 0),
      (11, 'photo', 2000, 'A parking sign', NULL, '${p.root}/data/photos/100.jpg', NULL, 1, 1),
      (12, 'speech', 3000, 'See you Friday', 2, NULL, '${p.root}/data/audio/200.opus', 1, 0),
      (13, 'photo', 4000, 'Gone photo', NULL, '${p.root}/data/photos/missing.jpg', NULL, 0, 0),
      (14, 'photo', 5000, 'Kept elsewhere', NULL, '/sdcard/Pictures/x.jpg', NULL, 0, 0),
      (15, 'frame', 6000, 'Read: "EXIT"', NULL, NULL, NULL, 1, 1),
      (16, 'video_text', 7000, 'Mix the flour', NULL, NULL, NULL, 1, 0);
    INSERT INTO video_sources (id, kind, url, title, ingested_at) VALUES (1, 'youtube', 'u', 'Bread', 7000);
    INSERT INTO scenes (id, start_at, end_at, place, key_moment_id) VALUES (1, 5900, 6100, 'Hall', 15);
    INSERT INTO frame_meta (moment_id, src, ocr_text, scene_id) VALUES (15, 'phone', 'EXIT', 1);
    INSERT INTO video_segments (moment_id, source_id, t_start_ms, t_end_ms) VALUES (16, 1, 0, 30000);
    INSERT INTO moments_vec (id, embedding) VALUES (10, x'00');
    INSERT INTO facts (id, text, status, at, speaker_id) VALUES (1, 'My dentist is Dr Wu', 'saved', 1, NULL),
      (2, 'Lives in Leeds', 'suggested', 2, 2);
    INSERT INTO followups (id, kind, title, due_at, status, created_at, repeat) VALUES
      (1, 'reminder', 'Call the bank', 9000, 'approved', 1, NULL);
    INSERT INTO moment_people (moment_id, speaker_id) VALUES (11, 2);
    INSERT INTO photo_descriptions (moment_id, at) VALUES (11, 2500);
    INSERT INTO outbox (id, draft, tries, created_at, last_error) VALUES
      ('d1', '${JSON.stringify(WAITING)}', 2, 100, 'offline');
    INSERT INTO named_places (id, name) VALUES (1, 'Old boathouse');
    INSERT INTO location_track (id, at) VALUES (1, 7);
    INSERT INTO activity (id, at, tool, kind, status) VALUES (1, 5, 'alarm', 'alarm', 'done');
    INSERT INTO meta (key, value) VALUES ('conversationNotes.until', '2900'), ('embedder', 'old.bin');
  `);
  p.kv.set(
    'settings.v1',
    JSON.stringify({
      wakePhrase: 'hey computer',
      speakAnswers: false,
      folderUris: ['content://old-phone/tree'],
      appLock: true,
      measuredTokPerSec: 5,
    }),
  );
  p.kv.set('chat.state.v1', JSON.stringify({ summary: 'Talked about the dentist', turns: [] }));
  p.kv.set('routines.v1', '[{"id":"r1"}]');
  p.kv.set('llm.backend.v1', 'cpu');
}

beforeEach(() => jest.spyOn(console, 'log').mockImplementation(() => {}));
afterEach(() => jest.restoreAllMocks());

describe('a backup with thousands of files', () => {
  test('5,500 come back in one native call, in a few seconds', async () => {
    const old = phone();
    fs.mkdirSync(`${old.root}/data/photos`, { recursive: true });
    const add = old.db.prepare(
      "INSERT INTO moments (id, kind, at, photo_path) VALUES (?, 'photo', ?, ?)",
    );
    for (let n = 1; n <= 5500; n++) {
      fs.writeFileSync(`${old.root}/data/photos/${n}.jpg`, `photo ${n}`);
      add.run(n, n, `${old.root}/data/photos/${n}.jpg`);
    }
    use(old);
    const made = await makeBackup('horse battery');
    expect(made.files).toBe(5500);
    const fresh = phone();
    const copy = `${fresh.root}/in.sidekick`;
    fs.copyFileSync(made.path, copy);
    use(fresh);
    mockMoves.length = 0;
    const t0 = Date.now();
    fresh.kv.set('notifications.codes-cleaned', '1');
    const back = await restoreBackup(copy, 'horse battery');
    expect(back.files).toBe(5500);
    // Sign-in codes an older backup may bring back are cleaned out again at the next start.
    expect(fresh.kv.has('notifications.codes-cleaned')).toBe(false);
    // One call for each file took as long as the pictures were many, with the memories already replaced.
    expect(mockMoves).toEqual([5500]);
    expect(Date.now() - t0).toBeLessThan(20_000);
    expect(fs.readFileSync(`${fresh.root}/data/photos/4321.jpg`, 'utf8')).toBe('photo 4321');
  });

  test('edited pictures and receipt sheets come back too, though no memory points at them', async () => {
    const old = phone();
    fillOld(old);
    fs.mkdirSync(`${old.root}/edits/more`, { recursive: true });
    fs.mkdirSync(`${old.root}/Documents/sheets`, { recursive: true });
    fs.writeFileSync(`${old.root}/edits/edit 1.jpg`, 'cropped');
    fs.writeFileSync(`${old.root}/edits/more/2.png`, 'turned');
    // Where an iPhone keeps them: beside the app's files, and there they must land again.
    fs.writeFileSync(`${old.root}/Documents/sheets/Expenses 2026.xlsx`, 'rows');
    use(old);
    const made = await makeBackup('horse battery');
    expect(made.files).toBe(5);
    const fresh = phone();
    const copy = `${fresh.root}/in.sidekick`;
    fs.copyFileSync(made.path, copy);
    use(fresh);
    expect((await restoreBackup(copy, 'horse battery')).files).toBe(5);
    const read = (p: string) => fs.readFileSync(`${fresh.root}/${p}`, 'utf8');
    expect(read('edits/edit 1.jpg')).toBe('cropped');
    expect(read('edits/more/2.png')).toBe('turned');
    expect(read('Documents/sheets/Expenses 2026.xlsx')).toBe('rows');
  });

  test('Stop ends it and says so; the next one runs', async () => {
    const old = phone();
    fillOld(old);
    use(old);
    const steps: string[] = [];
    const p = makeBackup('horse battery', (step) => {
      steps.push(step);
      stopBackup();
    });
    await expect(p).rejects.toMatchObject({ code: 'stopped' });
    expect(steps).toEqual(['reading']);
    expect(fs.existsSync(`${old.root}/backup-work/make`)).toBe(false);
    mockStop.length = 0;
    expect((await makeBackup('horse battery')).files).toBe(2);
  });
});

describe('a backup restored on another phone', () => {
  test('brings back the chat, memories, people, facts, reminders, settings and files', async () => {
    const old = phone();
    fillOld(old);
    use(old);
    const made = await makeBackup(' horse battery ');
    expect(made.name).toMatch(/^Sidekick backup \d{4}-\d\d-\d\d\.sidekick$/);
    expect(made.rows).toBe(20);
    expect(made.files).toBe(2);
    const bytes = fs.readFileSync(made.path);
    // Nothing readable in the file.
    expect(bytes.includes(Buffer.from('dentist'))).toBe(false);
    expect(bytes.includes(Buffer.from('Call me Rob'))).toBe(false);
    // The work folder is gone.
    expect(fs.existsSync(`${old.root}/backup-work/make`)).toBe(false);

    // The new phone: a newer app (one more column), some data of its own, another files folder.
    const fresh = phone(', lang TEXT');
    fs.mkdirSync(`${fresh.root}/data/photos`, { recursive: true });
    fs.writeFileSync(`${fresh.root}/data/photos/1.jpg`, 'old photo of the new phone');
    fresh.db.exec(`
      INSERT INTO moments (id, kind, at, text, photo_path) VALUES (10, 'question', 1, 'Hello', NULL),
        (99, 'photo', 2, 'Old', '${fresh.root}/data/photos/1.jpg');
      INSERT INTO moments_vec (id, embedding) VALUES (99, x'01');
      INSERT INTO meta (key, value) VALUES ('embedder', 'new.bin');`);
    fresh.kv.set('settings.v1', JSON.stringify({ folderUris: ['content://new-phone/tree'] }));
    fresh.kv.set('llm.backend.v1', 'gpu');
    fresh.kv.set('chat.start.v1', '777');
    const copy = `${fresh.root}/in.sidekick`;
    fs.writeFileSync(copy, bytes);
    use(fresh);
    const steps: string[] = [];
    const r = await restoreBackup(copy, 'horse battery', (s) => steps.push(s));
    expect(r).toMatchObject({ rows: 20, files: 2, platform: 'ios' });
    expect(steps[0]).toBe('opening');
    expect(steps).toContain('restoring');

    expect(all(fresh, 'SELECT id, text, speaker_id, lang FROM moments ORDER BY id')).toEqual([
      { id: 10, text: 'When is the dentist?', speaker_id: 1, lang: null },
      { id: 11, text: 'A parking sign', speaker_id: null, lang: null },
      { id: 12, text: 'See you Friday', speaker_id: 2, lang: null },
      { id: 13, text: 'Gone photo', speaker_id: null, lang: null },
      { id: 14, text: 'Kept elsewhere', speaker_id: null, lang: null },
      { id: 15, text: 'Read: "EXIT"', speaker_id: null, lang: null },
      { id: 16, text: 'Mix the flour', speaker_id: null, lang: null },
    ]);
    // The timeline comes back joined up: the frame in its scene, the text in its video.
    expect(
      all(
        fresh,
        'SELECT f.moment_id, s.place FROM frame_meta f JOIN scenes s ON s.id = f.scene_id',
      ),
    ).toEqual([{ moment_id: 15, place: 'Hall' }]);
    expect(
      all(
        fresh,
        'SELECT v.title, g.t_end_ms FROM video_segments g JOIN video_sources v ON v.id = g.source_id',
      ),
    ).toEqual([{ title: 'Bread', t_end_ms: 30000 }]);
    // Files are where this phone keeps them, and the rows point there.
    const m = all(fresh, 'SELECT id, photo_path, audio_path FROM moments ORDER BY id');
    expect(m[1].photo_path).toBe(`${fresh.root}/data/photos/100.jpg`);
    expect(fs.readFileSync(m[1].photo_path as string).equals(Buffer.alloc(9000, 3))).toBe(true);
    expect(fs.readFileSync(m[2].audio_path as string, 'utf8')).toBe('opus-bytes');
    // A file that was already gone, or kept outside the app, comes back without a path.
    expect(m[3].photo_path).toBeNull();
    expect(m[4].photo_path).toBeNull();
    // What the phone had before is gone, with its file.
    expect(fs.existsSync(`${fresh.root}/data/photos/1.jpg`)).toBe(false);
    // Voiceprints, people, facts, reminders, links between them.
    expect(all(fresh, 'SELECT id, name, is_owner, centroid, count FROM speakers')).toEqual([
      { id: 1, name: null, is_owner: 1, centroid: '[0.6,0.8]', count: 12 },
      { id: 2, name: 'Sam', is_owner: 0, centroid: '[0.1,0.9]', count: 4 },
    ]);
    expect(all(fresh, 'SELECT text, speaker_id FROM facts ORDER BY id')).toEqual([
      { text: 'My dentist is Dr Wu', speaker_id: null },
      { text: 'Lives in Leeds', speaker_id: 2 },
    ]);
    expect(all(fresh, 'SELECT title, due_at FROM followups')).toEqual([
      { title: 'Call the bank', due_at: 9000 },
    ]);
    expect(all(fresh, 'SELECT * FROM moment_people')).toEqual([{ moment_id: 11, speaker_id: 2 }]);
    expect(all(fresh, 'SELECT count(*) AS n FROM activity')[0].n).toBe(1);
    // Search vectors are made again on this phone, with this phone's embedder.
    expect(all(fresh, 'SELECT count(*) AS n FROM moments_vec')[0].n).toBe(0);
    expect(all(fresh, 'SELECT DISTINCT embedded, image_embedded FROM moments')).toEqual([
      { embedded: 0, image_embedded: 0 },
    ]);
    expect(all(fresh, 'SELECT key, value FROM meta ORDER BY key')).toEqual([
      { key: 'conversationNotes.until', value: '2900' },
      { key: 'embedder', value: 'new.bin' },
    ]);
    // Settings and the chat come back; what belongs to this phone stays this phone's.
    expect(JSON.parse(fresh.kv.get('settings.v1')!)).toEqual({
      wakePhrase: 'hey computer',
      speakAnswers: false,
      folderUris: ['content://new-phone/tree'],
    });
    expect(JSON.parse(fresh.kv.get('chat.state.v1')!).summary).toBe('Talked about the dentist');
    expect(fresh.kv.get('routines.v1')).toBe('[{"id":"r1"}]');
    expect(fresh.kv.get('llm.backend.v1')).toBe('gpu');
    // The backup had no "chat started at": the new phone's own is not kept.
    expect(fresh.kv.has('chat.start.v1')).toBe(false);
    expect(fs.existsSync(`${fresh.root}/backup-work/restore`)).toBe(false);
  });

  test('a message that was waiting to send comes back as a draft held for a new yes', async () => {
    const old = phone();
    fillOld(old);
    const shown = JSON.stringify({ draft: WAITING, links: [] });
    old.db.prepare('UPDATE moments SET shown = ? WHERE id = 10').run(shown);
    old.db
      .prepare('UPDATE moments SET shown = ? WHERE id = 12')
      .run(JSON.stringify({ draft: { ...WAITING, id: 'd0', status: 'sent' } }));
    old.db.exec("INSERT INTO outbox (id, draft, created_at) VALUES ('bad', 'not json', 1)");
    use(old);
    const made = await makeBackup('passphrase one');
    const fresh = phone();
    // Something waiting on the phone that is replaced goes with the rest of what it held.
    fresh.db.exec("INSERT INTO outbox (id, draft, created_at) VALUES ('mine', '{}', 1)");
    fs.copyFileSync(made.path, `${fresh.root}/in.sidekick`);
    use(fresh);
    await restoreBackup(`${fresh.root}/in.sidekick`, 'passphrase one');
    const rows = all(fresh, 'SELECT * FROM outbox');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id: 'd1', tries: 0, last_error: null });
    const { note: _, ...rest } = WAITING;
    const held = { ...rest, status: 'draft', held: true };
    expect(JSON.parse(rows[0].draft as string)).toEqual(held);
    // Its card in the chat no longer says it goes by itself; one that was sent stays as it ended.
    const cards = all(fresh, 'SELECT shown FROM moments WHERE shown IS NOT NULL ORDER BY id').map(
      (r) => JSON.parse(r.shown as string).draft,
    );
    expect(cards[0]).toEqual(held);
    expect(cards[1].status).toBe('sent');
    // Where the phone has been and the places named there are not in a backup (the page says so).
    expect(all(fresh, 'SELECT * FROM named_places')).toEqual([]);
    expect(all(fresh, 'SELECT * FROM location_track')).toEqual([]);
  });

  test('a table without a number of its own is backed up past its first page', async () => {
    const old = phone();
    old.db.exec("INSERT INTO speakers (id, centroid) VALUES (1, '[]')");
    const n = 2 * ROWS_PER_PART + 7;
    old.db.exec(`WITH RECURSIVE c(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM c WHERE i < ${n})
      INSERT INTO moments (id, kind, at) SELECT i, 'photo', i FROM c;
      INSERT INTO moment_people (moment_id, speaker_id) SELECT id, 1 FROM moments;`);
    use(old);
    const made = await makeBackup('passphrase one');
    const fresh = phone();
    fs.copyFileSync(made.path, `${fresh.root}/in.sidekick`);
    use(fresh);
    await restoreBackup(`${fresh.root}/in.sidekick`, 'passphrase one');
    expect(all(fresh, 'SELECT count(*) AS n FROM moment_people')[0].n).toBe(n);
  });

  test('a backup from a newer app with a column this app lacks still restores', async () => {
    const newer = phone(', mood TEXT');
    newer.db.exec(`INSERT INTO speakers (id, centroid) VALUES (1, '[]');
      INSERT INTO moments (id, kind, at, text, mood) VALUES (1, 'note', 1, 'Buy milk', 'calm')`);
    use(newer);
    const made = await makeBackup('passphrase one');
    const older = phone();
    fs.copyFileSync(made.path, `${older.root}/in.sidekick`);
    use(older);
    await restoreBackup(`${older.root}/in.sidekick`, 'passphrase one');
    expect(all(older, 'SELECT text FROM moments')).toEqual([{ text: 'Buy milk' }]);
  });

  test('a wrong passphrase, a damaged file or another file changes nothing', async () => {
    const old = phone();
    fillOld(old);
    use(old);
    const made = await makeBackup('right passphrase');
    const bytes = fs.readFileSync(made.path);
    const fresh = phone();
    fresh.db.exec(`INSERT INTO moments (id, kind, at, text) VALUES (5, 'note', 1, 'Mine')`);
    fresh.kv.set('settings.v1', '{"speakAnswers":false}');
    use(fresh);
    const tryWith = async (data: Buffer, pass: string) => {
      const p = `${fresh.root}/in.sidekick`;
      fs.writeFileSync(p, data);
      return restoreBackup(p, pass).then(
        () => 'restored',
        (e: unknown) => (e instanceof BackupError ? e.code : 'threw'),
      );
    };
    expect(await tryWith(bytes, 'wrong passphrase')).toBe('wrong-passphrase');
    const flipped = Buffer.from(bytes);
    flipped[bytes.length - 20] ^= 1;
    expect(await tryWith(flipped, 'right passphrase')).toBe('damaged');
    expect(await tryWith(bytes.subarray(0, bytes.length - 4096 - 16), 'right passphrase')).toBe(
      'damaged',
    );
    expect(await tryWith(Buffer.from('%PDF-1.7 a letter'), 'right passphrase')).toBe(
      'not-a-backup',
    );
    expect(all(fresh, 'SELECT id, text FROM moments')).toEqual([{ id: 5, text: 'Mine' }]);
    expect(fresh.kv.get('settings.v1')).toBe('{"speakAnswers":false}');
    expect(fs.existsSync(`${fresh.root}/backup-work/restore`)).toBe(false);
  });

  test('a backup whose layout is newer than this app is refused before anything changes', async () => {
    const fresh = phone();
    fresh.db.exec(`INSERT INTO moments (id, kind, at, text) VALUES (5, 'note', 1, 'Mine')`);
    use(fresh);
    const file = sealBackup(
      'right passphrase',
      [
        {
          name: 'manifest.json',
          data: Buffer.from(JSON.stringify({ app: 'sidekick', dataVersion: DATA_VERSION + 1 })),
        },
      ],
      { iterations: 10, chunk: 64, salt: Buffer.alloc(16), prefix: Buffer.alloc(7) },
    );
    fs.writeFileSync(`${fresh.root}/in.sidekick`, file);
    await expect(restoreBackup(`${fresh.root}/in.sidekick`, 'right passphrase')).rejects.toThrow(
      'newer',
    );
    expect(all(fresh, 'SELECT text FROM moments')).toEqual([{ text: 'Mine' }]);
  });

  test('a row that fails half-way rolls everything back', async () => {
    const fresh = phone();
    fresh.db.exec(`INSERT INTO moments (id, kind, at, text) VALUES (5, 'note', 1, 'Mine')`);
    use(fresh);
    const entry = (name: string, v: unknown) => ({ name, data: Buffer.from(JSON.stringify(v)) });
    const file = sealBackup(
      'right passphrase',
      [
        entry('manifest.json', {
          app: 'sidekick',
          dataVersion: 1,
          parts: { moments: 2 },
          rows: {},
        }),
        entry('db/moments.0.json', [{ id: 1, kind: 'note', at: 1, text: 'One' }]),
        // The second part is missing: the file is not complete.
      ],
      { iterations: 10, chunk: 64, salt: Buffer.alloc(16), prefix: Buffer.alloc(7) },
    );
    fs.writeFileSync(`${fresh.root}/in.sidekick`, file);
    await expect(restoreBackup(`${fresh.root}/in.sidekick`, 'right passphrase')).rejects.toThrow(
      'damaged',
    );
    expect(all(fresh, 'SELECT text FROM moments')).toEqual([{ text: 'Mine' }]);
  });

  test('no room on the phone: nothing is started', async () => {
    const old = phone();
    fillOld(old);
    use({ ...old, free: 1000 });
    await expect(makeBackup('right passphrase')).rejects.toThrow('no-space');
    expect(fs.existsSync(`${old.root}/exports`)).toBe(false);
  });

  test('the file opens with the reference reader and lists what a backup holds', async () => {
    const old = phone();
    fillOld(old);
    use(old);
    const made = await makeBackup('right passphrase');
    const names = openBackup('right passphrase', fs.readFileSync(made.path)).map((e) => e.name);
    expect(names[0]).toBe('manifest.json');
    expect(names).toEqual(
      expect.arrayContaining([
        'kv.json',
        'meta.json',
        'db/files.json',
        'db/moments.0.json',
        'f/0',
        'f/1',
      ]),
    );
    for (const t of TABLES) expect(names).toContain(`db/${t}.0.json`);
  });
});

describe('the rules of a backup', () => {
  test('every storage key in the code is either backed up or listed as this phone’s', () => {
    const root = path.join(__dirname, '..', 'src');
    const found = new Set<string>();
    const walk = (dir: string) => {
      for (const f of fs.readdirSync(dir)) {
        const p = path.join(dir, f);
        if (fs.statSync(p).isDirectory()) walk(p);
        else if (/\.tsx?$/.test(f) && !p.includes(`${path.sep}backup${path.sep}`)) {
          const src = fs.readFileSync(p, 'utf8');
          // Constants that name a key ("const CHAT_STATE_KEY = 'chat.state.v1'"), and key lists.
          for (const m of src.matchAll(
            /const\s+[A-Z_]*(?:KEY|KV)[A-Z_]*\s*=\s*(\[[^\]]*\]|'[^']*')/g,
          ))
            for (const k of m[1].matchAll(/'([A-Za-z-]+\.[A-Za-z0-9.-]+)'/g)) found.add(k[1]);
        }
      }
    };
    walk(root);
    // Not in the key-value store: the keystore's own names, and rows of the `meta` table.
    const elsewhere = new Set([
      'sidekick.db.key',
      'sidekick.home-assistant',
      'sidekick.mail',
      'sidekick.backup.passphrase',
      'conversationNotes.until',
      'conversationNotes.live',
    ]);
    const known = new Set<string>([...KV_BACKED_UP, ...Object.keys(KV_THIS_PHONE)]);
    expect([...found].filter((k) => !known.has(k) && !elsewhere.has(k)).sort()).toEqual([]);
    expect(found.size).toBeGreaterThan(20);
    for (const k of KV_BACKED_UP) expect(KV_THIS_PHONE[k]).toBeUndefined();
    for (const k of KV_BACKED_UP) expect(found.has(k)).toBe(true);
  });

  test('settings of this phone are kept, the rest comes from the backup', () => {
    expect(
      JSON.parse(
        restoredSettings(
          '{"speakAnswers":false,"folderUris":["a"],"appLock":true,"interpreterLanguages":["de"]}',
          '{"speakAnswers":true,"interpreterLanguages":["fr"]}',
        ),
      ),
    ).toEqual({ speakAnswers: false, interpreterLanguages: ['fr'] });
    expect(restoredSettings('not json', null)).toBe('{}');
    expect(restoredSettings('[1]', '"x"')).toBe('{}');
  });

  test('paths stay inside the app’s folder', () => {
    expect(relativePath('/data/app/files/data/photos/1.jpg', '/data/app/files')).toBe(
      'data/photos/1.jpg',
    );
    expect(relativePath('/data/app/files/data/photos/1.jpg', '/data/app/files/')).toBe(
      'data/photos/1.jpg',
    );
    expect(relativePath('/sdcard/x.jpg', '/data/app/files')).toBeNull();
    expect(relativePath('/data/app/files/../x', '/data/app/files')).toBeNull();
    expect(relativePath('/data/app/filesX/1.jpg', '/data/app/files')).toBeNull();
    expect(restoredPath('data/photos/1.jpg', '/new/files')).toBe('/new/files/data/photos/1.jpg');
    for (const bad of ['../x', '/etc/passwd', 'a/../../b', 'a\\b', '', 'a//b', 7, null])
      expect(restoredPath(bad, '/new/files')).toBeNull();
  });

  test('an insert takes only columns this app has, and never a made-up column name', () => {
    const cols = new Set(['id', 'kind', 'at', 'text', 'photo_path', 'embedded']);
    const ins = insertFor(
      'moments',
      { id: 1, kind: 'photo', at: 5, text: 'x', photo_path: 'files:0', embedded: 1, mood: 'calm' },
      cols,
      (n) => (n === 0 ? '/new/files/p.jpg' : null),
    );
    expect(ins).toEqual({
      sql: 'INSERT OR REPLACE INTO moments (id, kind, at, text, photo_path, embedded) VALUES (?, ?, ?, ?, ?, ?)',
      params: [1, 'photo', 5, 'x', '/new/files/p.jpg', 0],
    });
    // A path that is not one of the backup's own files is never written as a path.
    expect(
      insertFor('moments', { id: 1, photo_path: '/etc/passwd' }, cols, () => '/x')?.params,
    ).toEqual([1, null, 0]);
    const odd = 'id) VALUES (1); --';
    expect(insertFor('moments', { [odd]: 1, id: 2 }, new Set([odd, 'id']), () => null)?.sql).toBe(
      'INSERT OR REPLACE INTO moments (id) VALUES (?)',
    );
    expect(insertFor('moments', 'text', cols, () => null)).toBeNull();
    expect(insertFor('facts', { nothing: 1 }, cols, () => null)).toBeNull();
  });

  test('the manifest: newer layouts are refused, older and odd ones are read safely', () => {
    expect(readManifest('{"app":"sidekick","dataVersion":1,"parts":{"moments":2,"x":-1}}')).toEqual(
      {
        ok: true,
        manifest: expect.objectContaining({ dataVersion: 1, parts: { moments: 2 }, files: 0 }),
      },
    );
    expect(readManifest(`{"app":"sidekick","dataVersion":${DATA_VERSION + 1}}`)).toEqual({
      ok: false,
      code: 'newer',
    });
    for (const bad of [null, '', '{', '{"app":"other","dataVersion":1}', '{"app":"sidekick"}', '7'])
      expect(readManifest(bad)).toEqual({ ok: false, code: 'damaged' });
  });

  test('the passphrase: long enough, typed twice, the same from any keyboard', () => {
    expect(passphraseProblem('short', 'short')).toBe('short');
    expect(passphraseProblem('long enough', 'long enouhg')).toBe('different');
    expect(passphraseProblem('long enough ', ' long enough')).toBeNull();
    // A composed and a decomposed "é" are one passphrase.
    expect(normalisePassphrase('café au lait')).toBe(normalisePassphrase('café au lait'));
    expect(backupFileName(new Date(2026, 11, 5))).toBe('Sidekick backup 2026-12-05.sidekick');
  });
});

describe('moving to a new phone', () => {
  test('a backup shared into Sidekick goes to the Backup page; other files stay attachments', () => {
    expect(
      isSharedBackup({
        filePath: '/cache/shared/1.bin',
        fileName: 'Sidekick backup 2026-12-05.sidekick',
      }),
    ).toBe(true);
    expect(isSharedBackup({ filePath: '/cache/shared/Backup.SIDEKICK' })).toBe(true);
    expect(isSharedBackup({ filePath: '/cache/shared/1.pdf', fileName: 'Letter.pdf' })).toBe(false);
    expect(isSharedBackup({ fileName: 'x.sidekick' })).toBe(false);
  });

  test('only a file in the app’s share folder is taken from the page’s address', () => {
    const dir = '/data/user/0/app/cache/shared/';
    expect(insideDir('/data/user/0/app/cache/shared/17/backup.sidekick', dir)).toBe(true);
    for (const bad of [
      '/data/user/0/app/files/data/photos/1.jpg',
      '/data/user/0/app/cache/shared/../../databases/memory.db',
      '/data/user/0/app/cache/sharedX/a',
      '/data/user/0/app/cache/shared/',
      'cache/shared/a',
      undefined,
      ['a'],
    ])
      expect(insideDir(bad, dir)).toBe(false);
    expect(insideDir('/a', '')).toBe(false);
  });

  test('a made backup waits a day for the receiving app, then goes', () => {
    const now = 10 * KEEP_MADE_MS;
    expect(
      staleBackups(
        [
          { name: 'Sidekick backup 2026-12-03.sidekick', modifiedAt: now - KEEP_MADE_MS - 1 },
          { name: 'Sidekick backup 2026-12-05.sidekick', modifiedAt: now - 60_000 },
          { name: 'sidekick-export-1.zip', modifiedAt: 0 },
          { name: 'old.sidekick', modifiedAt: null },
        ],
        now,
      ),
    ).toEqual(['Sidekick backup 2026-12-03.sidekick', 'old.sidekick']);
  });
});

describe('backups in Google Drive', () => {
  test('the upload names its kind; the list asks only for backup files', () => {
    expect(JSON.parse(sessionRequest('b.sidekick', null, 'application/octet-stream').body)).toEqual(
      {
        name: 'b.sidekick',
        mimeType: 'application/octet-stream',
      },
    );
    expect(JSON.parse(sessionRequest('b.zip', null).body).mimeType).toBe('application/zip');
    const url = listRequest('sidekick');
    expect(url.startsWith('https://www.googleapis.com/drive/v3/files?q=')).toBe(true);
    expect(decodeURIComponent(url)).toContain("name contains '.sidekick' and trashed = false");
  });

  test('the list keeps restorable backups, newest first', () => {
    expect(
      parseList(
        {
          files: [
            {
              id: 'a1',
              name: 'Sidekick backup 2026-11-20.sidekick',
              modifiedTime: '2026-11-20T10:00:00Z',
              size: '1200',
            },
            {
              id: 'b2',
              name: 'Sidekick backup 2026-12-01.sidekick',
              modifiedTime: '2026-12-01T10:00:00Z',
              size: '3400',
            },
            {
              id: 'c3',
              name: 'Sidekick backup 2026-11-25.zip',
              modifiedTime: '2026-11-25T10:00:00Z',
            },
            { id: '../x', name: 'evil.sidekick' },
            { name: 'no id.sidekick' },
          ],
        },
        'sidekick',
      ),
    ).toEqual([
      {
        id: 'b2',
        name: 'Sidekick backup 2026-12-01.sidekick',
        at: Date.parse('2026-12-01T10:00:00Z'),
        bytes: 3400,
      },
      {
        id: 'a1',
        name: 'Sidekick backup 2026-11-20.sidekick',
        at: Date.parse('2026-11-20T10:00:00Z'),
        bytes: 1200,
      },
    ]);
    expect(parseList(null, 'sidekick')).toEqual([]);
    expect(parseList({ files: 'x' }, 'sidekick')).toEqual([]);
  });
});
