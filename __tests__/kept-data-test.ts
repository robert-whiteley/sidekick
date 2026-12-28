/**
 * Everything the app keeps is either in "Export everything" or on a short list with the reason it
 * is not (src/memory/kept-data.ts), and "Delete everything" empties all of it. The lists are held
 * against the code: every table, settings entry, keystore entry, Android preference and folder the
 * code names must be on one of them, so a new store fails here until someone decides.
 */
import * as fs from 'fs';
import * as path from 'path';

type Sqlite = {
  DatabaseSync: new (p: string) => {
    exec(sql: string): void;
    prepare(sql: string): {
      all(...p: unknown[]): Record<string, unknown>[];
      run(...p: unknown[]): unknown;
    };
  };
};
const { DatabaseSync } = (
  process as unknown as { getBuiltinModule(id: string): Sqlite }
).getBuiltinModule('node:sqlite');
const mockSqlite = new DatabaseSync(':memory:');
const mockKv = new Map<string, string>();
const mockDeleted: string[] = [];
const mockZip: import('../modules/sidekick-native').ExportZip[] = [];
/** memory.json as the app wrote it, and how many pieces it came in. */
let mockJson = '';
let mockPieces = 0;
let mockExportEnds: () => Promise<import('../modules/sidekick-native').SavedFile>;
const mockFolderCalls: string[] = [];
const mockStops: string[] = [];
/** What "Delete everything" ended, in order. */
const mockEnds: string[] = [];
/** Whether the system clears the app itself, and how long a busy model takes to stop. */
let mockWipes = false;
let mockModelStops: Promise<void> = Promise.resolve();
let mockPassphrase: string | null = 'kept';

jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: new Proxy(
    {
      getDeviceInfo: () => ({ filesDir: '/app/files', externalFilesDir: '/ext' }),
      kvGet: (k: string) => mockKv.get(k) ?? null,
      kvSet: (k: string, v: string | null) => (v === null ? mockKv.delete(k) : mockKv.set(k, v)),
      deleteFile: (p: string) => mockDeleted.push(p) > 0,
      exportZip: (o: import('../modules/sidekick-native').ExportZip) => {
        mockZip.push(o);
        return mockExportEnds();
      },
      fileJob: () => ({ done: 40, total: 100 }),
      fileJobStop: (job: string) => void mockStops.push(job),
      journalDrain: () => '[]',
      wipeAllData: () => mockWipes,
      llmUnload: () => mockModelStops,
      cameraStop: () =>
        void mockEnds.push(`camera, ${mockKv.has('recentView') ? 'view kept' : 'view gone'}`),
      endProcess: () => void mockEnds.push('process'),
    } as Record<string, unknown>,
    { get: (o, k: string) => o[k] ?? (() => Promise.resolve(null)) },
  ),
}));
jest.mock('@/memory/db', () => {
  const real = jest.requireActual<typeof import('@/memory/db')>('@/memory/db');
  const run = async (sql: string, params: unknown[] = []) => {
    const st = mockSqlite.prepare(sql);
    if (/^\s*(SELECT|PRAGMA|WITH)/i.test(sql)) return { rows: st.all(...params) };
    st.run(...params);
    return { rows: [] };
  };
  return {
    SCHEMA: real.SCHEMA,
    MIGRATIONS: real.MIGRATIONS,
    vecTableSql: real.vecTableSql,
    closeDb: () => {},
    getDb: async () => ({ execute: run }),
  };
});
const mockCacheGone: string[] = [];
const mockReload = jest.fn(async () => {});
jest.mock('expo-updates', () => ({ reloadAsync: () => mockReload() }));
jest.mock('expo-file-system', () => ({
  Directory: class {
    static pickDirectoryAsync: () => Promise<unknown> = async () => ({
      uri: 'content://picked/tree/a',
      // What the export must not do in a picked folder: each of these costs more the fuller it is.
      createDirectory: () => mockFolderCalls.push('createDirectory'),
      createFile: () => mockFolderCalls.push('createFile'),
      list: () => mockFolderCalls.push('list'),
    });
  },
  File: class {
    create() {
      mockJson = '';
      mockPieces = 0;
    }
    writeSync(text: string) {
      mockJson += text;
      mockPieces++;
    }
    copy() {
      mockFolderCalls.push('copy');
    }
  },
  Paths: {
    document: { uri: 'file:///phone/Documents/' },
    cache: {
      list: () =>
        ['shared', 'share-out'].map((name) => ({ delete: () => mockCacheGone.push(name) })),
    },
  },
}));
jest.mock('@op-engineering/op-sqlite', () => ({ open: jest.fn() }));
jest.mock('expo-secure-store', () => ({}));
jest.mock('expo-crypto', () => ({}));
jest.mock('@/memory/reclaim', () => ({ reclaimSpace: async () => {}, scheduleReclaim: () => {} }));
jest.mock('@/engine/assistant', () => ({ forgetConversation: () => {} }));
jest.mock('@/engine/activity', () => ({ record: () => {} }));
jest.mock('@/integrations/home-assistant', () => ({ forgetHomeAssistant: async () => {} }));
jest.mock('@/integrations/mail', () => ({ forgetMail: async () => {} }));
jest.mock('@/integrations/native', () => ({
  notificationApps: () => [
    { pkg: 'a', app: 'Bank', blocked: true },
    { pkg: 'b', app: 'Mail', blocked: false },
  ],
}));
jest.mock('@/backup/backup', () => ({
  setPassphrase: async (p: string | null) => {
    mockPassphrase = p;
  },
}));

// eslint-disable-next-line import/first
import { BackHandler, Platform } from 'react-native';
// eslint-disable-next-line import/first
import { KV_BACKED_UP, TABLES, TABLES_THIS_PHONE } from '@/backup/backup-logic';
// eslint-disable-next-line import/first
import {
  deleteAllData,
  driveZip,
  exportAllData,
  exportCutOff,
  exportedText,
  exportFailedText,
  exportProgress,
  stopExport,
} from '@/engine/data-export';
// eslint-disable-next-line import/first
import { setLanguageForTest } from '@/i18n';
// eslint-disable-next-line import/first
import { MIGRATIONS, SCHEMA } from '@/memory/db';
// eslint-disable-next-line import/first
import { deleteRange } from '@/memory/store';
// eslint-disable-next-line import/first
import { exportedPath, settingsToExport } from '@/memory/export-json';
// eslint-disable-next-line import/first
import {
  addressWithoutSecrets,
  EXPORTED_FOLDERS,
  EXPORTED_KV,
  EXPORTED_TABLES,
  FOLDERS_NOT_EXPORTED,
  IPHONE_FOLDERS_OUTSIDE,
  KV_NOT_EXPORTED,
  KV_PREFIXES_NOT_EXPORTED,
  NATIVE_PREFS_EXPORTED,
  NATIVE_PREFS_NOT_EXPORTED,
  SECRETS,
  TABLES_NOT_EXPORTED,
} from '@/memory/kept-data';

const ROOT = path.join(__dirname, '..');
const NATIVE = path.join(ROOT, 'modules/sidekick-native/android/src/main/java');

function sources(dir: string, ext: RegExp): { file: string; text: string }[] {
  return fs.readdirSync(dir).flatMap((f) => {
    const p = path.join(dir, f);
    if (fs.statSync(p).isDirectory()) return sources(p, ext);
    return ext.test(f) ? [{ file: path.relative(ROOT, p), text: fs.readFileSync(p, 'utf8') }] : [];
  });
}
// The benches write test files only when one is run on a development phone.
const TS = sources(path.join(ROOT, 'src'), /\.tsx?$/).filter((s) => !/bench\.tsx?$/.test(s.file));
const KT = sources(NATIVE, /\.kt$/);
const SWIFT = [
  ...sources(path.join(ROOT, 'modules/sidekick-native/ios'), /\.swift$/),
  ...sources(path.join(ROOT, 'targets'), /\.swift$/),
];

/**
 * Places the code names that "Delete everything" does not empty. The folder a system folder is
 * followed by (within the same statement) must be one it knows; a system folder it never touches is a miss.
 */
function notDeleted(lang: 'ts' | 'kt' | 'swift', text: string): string[] {
  const named = Object.entries(IPHONE_FOLDERS_OUTSIDE);
  const under = (base: 'support' | 'documents') =>
    named.filter(([, b]) => b === base).map(([k]) => k);
  const out: string[] = [];
  /** Each use of [base] must go straight on to one of the folders in [known]. */
  const only = (base: RegExp, known: string[]) => {
    for (const m of text.matchAll(base)) {
      const rest = text.slice(m.index + m[0].length, m.index + m[0].length + 260);
      const next = /appendingPathComponent\(\s*"([^"/]+)/.exec(rest)?.[1] ?? 'no folder named';
      if (!known.includes(next)) out.push(`${m[0]} ${next}`);
    }
  };
  const never = (re: RegExp) => out.push(...[...text.matchAll(re)].map((m) => m[0]));
  if (lang === 'swift') {
    only(/\.applicationSupportDirectory\b/g, ['sidekick', ...under('support')]);
    only(/\.documentDirectory\b/g, under('documents'));
    only(/containerURL\(/g, ['inbox']);
    // The caches and the temporary folder are emptied whole; the rest of the phone's folders never.
    never(
      /\.(?:library|downloads|movies|pictures|music|desktop|sharedPublic|user|item)[A-Za-z]*Directory\b/g,
    );
    never(/NSHomeDirectory\(|homeDirectoryForCurrentUser|UserDefaults\(suiteName/g);
  } else if (lang === 'kt') {
    // The system clears every folder of the app's own; what is outside them stays.
    never(/getExternalStorage[A-Za-z]*\(|externalMediaDirs|getExternalMediaDirs/g);
    never(/MediaStore\.(?!Downloads\b)[A-Za-z]+\.(?:Media\.)?[A-Z_]*EXTERNAL_CONTENT_URI/g);
  } else {
    for (const m of text.matchAll(/\bPaths\.(\w+)(?:,\s*'([^']+)')?/g))
      if (
        !/^cache$|DiskSpace$/.test(m[1]) &&
        !(m[1] === 'document' && under('documents').includes(m[2] ?? ''))
      )
        out.push(m[0]);
  }
  return out;
}

/** The names in [found] that neither list has, with where each was seen. */
const unlisted = (found: Map<string, string>, ...lists: Record<string, unknown>[]) =>
  [...found].filter(([k]) => !lists.some((l) => k in l)).map(([k, file]) => `${k} (${file})`);

const all = (sql: string) => mockSqlite.prepare(sql).all();
const count = (t: string) => all(`SELECT count(*) AS n FROM ${t}`)[0].n;
const VEC = ['moments_vec', 'photos_vec', 'gallery_vec'];
/** Tables that hold rows of their own (the search tables are made from them). */
const PLAIN = [...Object.keys(EXPORTED_TABLES), 'contacts', 'gallery', 'google_task_links'];

beforeAll(() => {
  jest.spyOn(console, 'log').mockImplementation(() => {});
  mockSqlite.exec('PRAGMA foreign_keys = ON');
  for (const sql of SCHEMA) if (!/USING vec0/.test(sql)) mockSqlite.exec(sql);
  for (const m of MIGRATIONS) mockSqlite.exec(m.ddl);
  for (const t of VEC) mockSqlite.exec(`CREATE TABLE ${t} (id INTEGER PRIMARY KEY, embedding)`);
});
afterAll(() => jest.restoreAllMocks());

function fill() {
  mockSqlite.exec(`
    INSERT INTO speakers (id, name, centroid, notes) VALUES (1, 'Wren', '[0.25,0.75]', 'Keeps bees');
    INSERT INTO moments (id, kind, at, text, speaker_id, photo_path, audio_path, lat, lon, place, source_key) VALUES
      (1, 'photo', 10, 'Seen: a blue kayak', 1, '/app/files/data/photos/1.jpg', NULL, 1.5, 2.5, 'Quay', NULL),
      (2, 'answer', 11, 'Q: what is it', NULL, '/app/files/data/photos/1.jpg', NULL, NULL, NULL, NULL, NULL),
      (3, 'speech', 12, 'Mind the step', 1, NULL, '/app/files/data/audio/2026-01-01-10/3.opus', NULL, NULL, NULL, NULL),
      (4, 'screen', 13, 'Screen words', NULL, NULL, NULL, NULL, NULL, NULL, NULL),
      (5, 'file', 14, 'A talk', NULL, NULL, NULL, NULL, NULL, NULL, 'video:abc');
    INSERT INTO moment_people (moment_id, speaker_id) VALUES (1, 1);
    INSERT INTO photo_descriptions (moment_id, at) VALUES (1, 20);
    INSERT INTO video_sources (id, kind, url, ingested_at) VALUES (1, 'link', 'u', 1);
    INSERT INTO scenes (id, start_at, end_at) VALUES (1, 1, 2);
    INSERT INTO frame_meta (moment_id, thumb_path) VALUES (1, '/app/files/camera/thumbs/h/1.jpg');
    INSERT INTO video_segments (moment_id, source_id, t_start_ms, t_end_ms) VALUES (5, 1, 0, 9);
    INSERT INTO facts (id, text, status, at) VALUES (1, 'Likes plums', 'saved', 1);
    INSERT INTO followups (id, kind, title, status, created_at, repeat) VALUES (1, 'reminder', 'Oil the gate', 'approved', 1, '{"every":"week"}');
    INSERT INTO activity (id, at, tool, kind, status) VALUES (1, 1, 'alarm', 'alarm', 'done');
    INSERT INTO named_places (id, name, lat, lon, radius_m, created_at) VALUES (1, 'Boathouse', 3.5, 4.5, 50, 1);
    INSERT INTO location_track (id, at, lat, lon) VALUES (1, 30, 5.5, 6.5);
    INSERT INTO outbox (id, draft, created_at) VALUES ('d1', '{"id":"d1","kind":"message","fields":{"text":"Running late"}}', 1);
    INSERT INTO contacts (id, name) VALUES ('c', 'Someone');
    INSERT INTO gallery (id, key, origin, at) VALUES (1, 'k', 'o', 1);
    INSERT INTO google_task_links (local_id, remote_id, local_hash, remote_updated) VALUES (1, 'r', 'h', 'u');
    INSERT INTO meta (key, value) VALUES ('conversationNotes.live', '{"title":"x"}'), ('embedder', 'e'), ('sync.notes', '5');
  `);
  for (const t of VEC) mockSqlite.exec(`INSERT INTO ${t} (id) VALUES (1)`);
  for (const k of [...Object.keys(EXPORTED_KV), ...Object.keys(KV_NOT_EXPORTED)])
    mockKv.set(k, JSON.stringify({ of: k }));
  mockKv.set('video-saved.abc', '1');
  mockKv.set(
    'settings.v1',
    JSON.stringify({
      wakePhrase: 'hello boat',
      searxngUrl: 'https://me:pw@search.example/q?key=abc',
      newsFeeds: ['https://news.example/feed.xml?token=abc'],
    }),
  );
}

describe('the lists name everything the code keeps', () => {
  test('every table', () => {
    const found = new Map<string, string>();
    for (const { file, text } of TS) {
      for (const m of text.matchAll(/CREATE (?:VIRTUAL )?TABLE (?:IF NOT EXISTS )?([a-z_0-9]+)/g))
        found.set(m[1], file);
      for (const m of text.matchAll(/vecTableSql\(\s*'([a-z_0-9]+)'/g)) found.set(m[1], file);
    }
    expect(found.size).toBeGreaterThan(20);
    expect(unlisted(found, EXPORTED_TABLES, TABLES_NOT_EXPORTED)).toEqual([]);
    // The database makes them all, so an export never asks for one that is not there.
    for (const t of Object.keys(EXPORTED_TABLES))
      expect(SCHEMA.some((s) => s.includes(`TABLE IF NOT EXISTS ${t} (`))).toBe(true);
  });

  test('every column left out of the export is one the table has', () => {
    for (const [t, { omit = {}, drive = [] }] of Object.entries(EXPORTED_TABLES)) {
      const cols = all(`PRAGMA table_info(${t})`).map((r) => r.name);
      expect(cols).toEqual(expect.arrayContaining([...Object.keys(omit), ...drive]));
    }
  });

  test('every entry of the settings store and the keystore', () => {
    const found = new Map<string, string>();
    const unread: string[] = [];
    for (const { file, text } of TS) {
      // Constants that name an entry, and lists of them.
      for (const m of text.matchAll(
        /const\s+[A-Z_0-9]*(?:KEY|KV)[A-Z_0-9]*\s*=\s*(\[[^\]]*\]|'[^']*'|`[^`$]*`)/g,
      ))
        for (const k of m[1].matchAll(/['`]([A-Za-z-]+(?:\.[A-Za-z0-9.-]+)?)['`]/g))
          // One word is an entry only when this file hands it to the store ("recentView").
          if (k[1].includes('.') || /kv[GS]et\(\s*KEY\b/.test(text)) found.set(k[1], file);
      for (const m of text.matchAll(/kv[GS]et\(\s*'([^']+)'/g)) found.set(m[1], file);
      // An entry whose name is made up as it goes must start with a listed prefix.
      for (const m of text.matchAll(/=> `([a-z-]+\.)[a-z]*\$\{/g))
        if (/kvSet\(/.test(text)) found.set(m[1], file);
      // Nothing is saved under a name this test can't read: a constant, a function or a parameter.
      for (const m of text.matchAll(/kvSet\(\s*([^,'\s]+)\s*,/g))
        if (
          !/^(?:[A-Z_0-9]*(?:KEY|KV)[A-Z_0-9]*|[a-zA-Z]*Key\([a-z.A-Z]*\)|k|key|kind)$/.test(m[1])
        )
          unread.push(`${file}: ${m[1]}`);
    }
    expect(unread).toEqual([]);
    expect(found.size).toBeGreaterThan(50);
    expect(
      unlisted(found, EXPORTED_KV, KV_NOT_EXPORTED, KV_PREFIXES_NOT_EXPORTED, SECRETS, {
        // Rows of the `meta` table.
        'conversationNotes.until': 1,
        'conversationNotes.live': 1,
      }),
    ).toEqual([]);
  });

  test('every Android preference', () => {
    const found = new Map<string, string>();
    for (const { file, text } of KT) {
      if (!/getSharedPreferences/.test(text)) continue;
      const named = new Map(
        [...text.matchAll(/const val ([A-Z_]+) *= *"([^"]+)"/g)].map((m) => [m[1], m[2]]),
      );
      for (const m of text.matchAll(
        /\.?put(?:String|Boolean|Int|Long|Float|StringSet)\(\s*("([^"]+)"|[A-Z_]+)/g,
      )) {
        const key = m[2] ?? named.get(m[1]);
        if (key && (m[2]?.includes('.') || named.has(m[1]) || /pref|edit\(\)/i.test(text)))
          found.set(key, file);
      }
    }
    expect(found.size).toBeGreaterThan(15);
    expect(unlisted(found, NATIVE_PREFS_EXPORTED, NATIVE_PREFS_NOT_EXPORTED)).toEqual([]);
  });

  test('every folder', () => {
    const found = new Map<string, string>();
    const add = (dir: string, file: string) => {
      if (!/^\.|\$/.test(dir)) found.set(dir.replace(/\/.*\$.*$/, ''), file);
    };
    for (const { file, text } of TS) {
      for (const m of text.matchAll(/dataDir\(\)\}\/([a-z-]+)/g)) add(`data/${m[1]}`, file);
      for (const m of text.matchAll(/filesDir(?:\(\))?\}\/([a-z-]+(?:\/[a-z-]+)?)[`/]/g))
        add(m[1], file);
      for (const m of text.matchAll(/Paths\.document, '([^']+)'/g)) add(m[1], file);
      for (const m of text.matchAll(/\$\{files\}\/([a-z/]+)/g)) add(m[1], file);
    }
    for (const { file, text } of KT) {
      for (const m of text.matchAll(/filesDir, *"([^"]+)"/g)) add(m[1], file);
      for (const m of text.matchAll(/File\(root\(ctx\), *"([^"]+)"/g)) add(`camera/${m[1]}`, file);
    }
    expect(found.size).toBeGreaterThan(12);
    expect(
      unlisted(
        found,
        Object.fromEntries(Object.values(EXPORTED_FOLDERS).map((d) => [d, 1])),
        FOLDERS_NOT_EXPORTED,
      ),
    ).toEqual([]);
  });

  test('every place outside the app’s own folder is one "Delete everything" empties', () => {
    const missed = [
      ...SWIFT.map((s) => ['swift', s] as const),
      ...KT.map((s) => ['kt', s] as const),
      // Where that folder is on this phone is worked out in data-export.ts itself.
      ...TS.filter((s) => !s.file.endsWith('data-export.ts')).map((s) => ['ts', s] as const),
    ].flatMap(([lang, { file, text }]) => notDeleted(lang, text).map((m) => `${m} (${file})`));
    expect(SWIFT.length).toBeGreaterThan(10);
    expect(missed).toEqual([]);
    // The inbox the Share sheet fills is outside the app: the native wipe has to ask for it.
    expect(SWIFT.find((s) => s.file.endsWith('ios/Files.swift'))!.text).toMatch(
      /func wipeAll\(\)[\s\S]*?ShareInbox\.clear\(\)[\s\S]*?return ok/,
    );
  });

  test('a new folder is caught', () => {
    const at = (dir: string, name: string) =>
      `FileManager.default.urls(for: ${dir}, in: .userDomainMask)[0]\n  .appendingPathComponent("${name}")`;
    expect(notDeleted('swift', at('.applicationSupportDirectory', 'camera'))).toEqual([]);
    expect(notDeleted('swift', at('.cachesDirectory', 'anything'))).toEqual([]);
    for (const [lang, code] of [
      ['swift', at('.applicationSupportDirectory', 'voices')],
      ['swift', at('.documentDirectory', 'scans')],
      ['swift', at('.libraryDirectory', 'camera')],
      [
        'swift',
        'fm.containerURL(forSecurityApplicationGroupIdentifier: g)?.appendingPathComponent("out")',
      ],
      ['kt', 'File(Environment.getExternalStorageDirectory(), "Sidekick")'],
      ['kt', 'resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values)'],
      ['ts', "new Directory(Paths.document, 'scans')"],
      ['ts', 'new File(Paths.document, name)'],
    ] as const)
      expect([code, notDeleted(lang, code).length]).toEqual([code, 1]);
  });

  test('nothing is on both lists, and every exception has its reason', () => {
    for (const [a, b] of [
      [EXPORTED_TABLES, TABLES_NOT_EXPORTED],
      [EXPORTED_KV, KV_NOT_EXPORTED],
    ])
      expect(Object.keys(a).filter((k) => k in b)).toEqual([]);
    for (const l of [
      TABLES_NOT_EXPORTED,
      KV_NOT_EXPORTED,
      KV_PREFIXES_NOT_EXPORTED,
      SECRETS,
      NATIVE_PREFS_NOT_EXPORTED,
      FOLDERS_NOT_EXPORTED,
    ])
      for (const why of Object.values(l)) expect(why.length).toBeGreaterThan(15);
  });

  test('a backup holds what an export holds, or says why not', () => {
    expect(
      Object.keys(EXPORTED_TABLES).filter(
        (t) => !(TABLES as readonly string[]).includes(t) && !(t in TABLES_THIS_PHONE),
      ),
    ).toEqual([]);
    for (const k of KV_BACKED_UP) expect(k in EXPORTED_KV).toBe(true);
  });
});

describe('what the export holds', () => {
  const read = async (forDrive = false) => {
    await (forDrive ? driveZip() : exportAllData());
    const zip = mockZip.pop()!;
    return { json: mockJson, zip, data: JSON.parse(mockJson) as Record<string, any> };
  };
  const phone = Platform.OS;
  afterEach(() => Object.defineProperty(Platform, 'OS', { value: phone, configurable: true }));
  beforeEach(() => {
    mockExportEnds = async () => ({ ok: true, name: 'All.zip', files: 7, missing: 0 });
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    for (const t of [...PLAIN].reverse()) mockSqlite.exec(`DELETE FROM ${t}`);
    for (const t of [...VEC, 'meta']) mockSqlite.exec(`DELETE FROM ${t}`);
    mockKv.clear();
    fill();
  });

  test('all of it, with files where the export puts them', async () => {
    const { data, zip, json } = await read();
    for (const { as } of Object.values(EXPORTED_TABLES)) expect(data[as].length).toBeGreaterThan(0);
    for (const as of Object.values(EXPORTED_KV)) expect(data[as]).toBeDefined();
    expect(data.namedPlaces[0]).toMatchObject({ name: 'Boathouse', lat: 3.5 });
    expect(data.locationTrack[0]).toMatchObject({ at: 30, lat: 5.5, lon: 6.5 });
    expect(data.waitingToSend[0].draft.fields.text).toBe('Running late');
    expect(data.moments[0]).toMatchObject({
      text: 'Seen: a blue kayak',
      place: 'Quay',
      photo_path: 'photos/1.jpg',
    });
    expect(data.moments[2].audio_path).toBe('audio/2026-01-01-10/3.opus');
    expect(data.frames[0].thumb_path).toBe('thumbs/h/1.jpg');
    expect(data.followups[0].repeat).toBe('{"every":"week"}');
    expect(data.settings).toMatchObject({ wakePhrase: 'hello boat' });
    expect(data.notificationAppsNotRead).toEqual(['Bank']);
    // A photo in memory twice is in the zip once (a second entry of one name fails the zip).
    expect([zip.names, zip.paths]).toEqual([
      ['memory.json', 'photos/1.jpg'],
      ['/app/files/backup-work/export/memory.json', '/app/files/data/photos/1.jpg'],
    ]);
    // Every folder on the list goes in whole.
    expect(zip.dirNames).toEqual(Object.keys(EXPORTED_FOLDERS));
    expect(zip.dirs.length).toBe(zip.dirNames.length);
    expect(zip).toMatchObject({
      folder: 'content://picked/tree/a',
      name: expect.stringMatching(/^Sidekick export .*\.zip$/),
    });
    // Never: screen text (off), voice patterns, passwords in an address, where the app's files are.
    for (const no of ['Screen words', '0.75', 'pw@', 'token=', 'key=', '/app/files'])
      expect(json).not.toContain(no);
  });

  test('the plain zip for Google Drive holds no positions, places, settings or waiting messages', async () => {
    const { data, json } = await read(true);
    expect(data.moments).toHaveLength(4);
    expect(Object.keys(data.moments[0])).toEqual([
      'id',
      'kind',
      'at',
      'text',
      'speaker_id',
      'photo_path',
    ]);
    for (const k of ['namedPlaces', 'locationTrack', 'waitingToSend', 'settings', 'routines'])
      expect(data[k]).toBeUndefined();
    for (const no of ['Boathouse', 'Running late', 'hello boat', 'Bank'])
      expect(json).not.toContain(no);
  });

  test('on an iPhone the camera’s folder and the sheets are found where they are there', async () => {
    Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true });
    const { zip } = await read();
    const at = Object.fromEntries(zip.dirNames.map((n, i) => [n, zip.dirs[i]]));
    expect(at).toMatchObject({
      thumbs: '/app/camera/thumbs',
      audio: '/app/files/data/audio',
      sheets: '/phone/Documents/sheets',
    });
  });

  test('a frame kept at full size goes with its smaller copy when its memory is deleted', async () => {
    mockSqlite.exec(
      "INSERT INTO moments (id, kind, at, text, photo_path) VALUES (8000, 'frame', 8000, 'A gate', '/app/files/camera/stills/h/8.jpg')",
    );
    mockDeleted.length = 0;
    await deleteRange(8000, 8001);
    expect(mockDeleted).toEqual(
      expect.arrayContaining([
        '/app/files/camera/stills/h/8.jpg',
        '/app/files/camera/frames/h/8.jpg',
      ]),
    );
    expect(count('moments')).toBeGreaterThan(0);
  });

  test('5,500 pictures go into one native call, and nothing is copied into the folder by itself', async () => {
    mockSqlite.exec(`
      WITH RECURSIVE n(i) AS (SELECT 1000 UNION ALL SELECT i + 1 FROM n WHERE i < 6499)
      INSERT INTO moments (id, kind, at, text, photo_path)
        SELECT i, 'photo', i, 'Picture', '/app/files/data/photos/p' || i || '.jpg' FROM n;
      INSERT INTO moments (id, kind, at, text, photo_path) VALUES
        (7000, 'photo', 1, 'Same name', '/app/files/data/pictures/p1000.jpg'),
        (7001, 'photo', 1, 'A still', '/app/files/camera/stills/h/5.jpg');
    `);
    mockFolderCalls.length = 0;
    const t0 = Date.now();
    const { data, zip } = await read();
    expect(Date.now() - t0).toBeLessThan(10_000);
    // Copying them one by one asked Android for the folder's whole list before each.
    expect(mockFolderCalls).toEqual([]);
    expect(zip.names).toHaveLength(2 + 5500 + 1); // memory.json, the photo there was, these
    // Two photos of one name are both there; a still is in its own folder, once.
    expect(new Set(zip.names).size).toBe(zip.names.length);
    const row = (id: number) =>
      (data.moments as { id: number; photo_path: string }[]).find((m) => m.id === id)!;
    expect(zip.paths[zip.names.indexOf(row(7000).photo_path)]).toBe(
      '/app/files/data/pictures/p1000.jpg',
    );
    expect(row(7001).photo_path).toBe('stills/h/5.jpg');
    // The words come in pieces, never as one text.
    expect(mockPieces).toBeGreaterThan(5500 / 500);
    expect(data.moments).toHaveLength(Number(count('moments')) - 1);
  });

  test('it shows how far it is, can be stopped, and says why there is none', async () => {
    jest.useFakeTimers();
    let end: (r: { ok: false; code: string }) => void = () => {};
    setLanguageForTest('en');
    mockExportEnds = () => new Promise((done) => (end = done));
    const said = exportAllData().then(
      () => 'done',
      (e: unknown) => exportFailedText(e),
    );
    await jest.advanceTimersByTimeAsync(600);
    expect(exportProgress()).toEqual({ done: 40, total: 100, stopping: false });
    expect(mockKv.get('export.running.v1')).toBe('1');
    // A second tap waits for the same one.
    void exportAllData().catch(() => {});
    await jest.advanceTimersByTimeAsync(10);
    expect(mockZip.splice(0)).toHaveLength(1);
    stopExport();
    expect(exportProgress()?.stopping).toBe(true);
    expect(mockStops).toContain('export');
    end({ ok: false, code: 'stopped' });
    expect(await said).toBe('Export stopped. Nothing was saved.');
    jest.useRealTimers();
    expect(exportProgress()).toBeNull();
    expect(exportCutOff()).toBe(false);
    expect(mockDeleted).toContain('/app/files/backup-work/export');

    for (const [code, words] of [
      ['no-space', /not enough free storage/],
      ['io', /could not be written/],
    ] as const) {
      mockExportEnds = async () => ({ ok: false, code });
      expect(await exportAllData().catch(exportFailedText)).toMatch(words);
    }
  });

  test('an export cut off by the app being closed is said once, and its words are removed', () => {
    mockKv.set('export.running.v1', '1');
    mockDeleted.length = 0;
    expect(exportCutOff()).toBe(true);
    expect(mockDeleted).toEqual(['/app/files/backup-work/export']);
    expect(exportCutOff()).toBe(false);
  });

  test('files that could not be read are said', () => {
    setLanguageForTest('en');
    expect(exportedText({ files: 9, folder: 'A.zip', missing: 2 })).toBe(
      'Exported 9 files to “A.zip”. 2 files could not be read and are not in it.',
    );
  });

  test('"Delete everything" leaves nothing of it', async () => {
    // The way that does not lean on the system's own wipe (it reports it could not).
    const os = Platform.OS;
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    const exit = jest.spyOn(BackHandler, 'exitApp').mockImplementation(() => {});
    mockSqlite.exec('CREATE TABLE IF NOT EXISTS frames_vec2 (id INTEGER PRIMARY KEY, embedding)');
    mockEnds.length = 0;
    const seen = '/app/files/data/recent-view/answer-1.jpg';
    mockKv.set('recentView', JSON.stringify([{ at: 1, path: seen, role: 'answer' }]));
    await deleteAllData();
    Object.defineProperty(Platform, 'OS', { value: os, configurable: true });
    for (const t of [...PLAIN, ...VEC]) expect(`${t}: ${count(t)}`).toBe(`${t}: 0`);
    expect(all("SELECT rowid FROM moments_fts WHERE moments_fts MATCH 'kayak'")).toEqual([]);
    expect(all('SELECT key FROM meta')).toEqual([{ key: 'embedder' }]);
    expect([...mockKv.keys()]).toEqual([]);
    expect(mockPassphrase).toBeNull();
    // Every folder is gone, or is inside one that is.
    const gone = mockDeleted.map((p) => p.replace('/app/files/', '').replace('/ext/', ''));
    const kept = [...Object.values(EXPORTED_FOLDERS), ...Object.keys(FOLDERS_NOT_EXPORTED)];
    expect(kept.filter((d) => !gone.some((g) => d === g || d.startsWith(`${g}/`)))).toEqual([]);
    expect(mockCacheGone).toEqual(['shared', 'share-out']);
    expect(exit).toHaveBeenCalled();
    // Filming ended before the last pictures were forgotten, so none came after. What is only in
    // memory goes with the process: exitApp by itself leaves it running.
    expect(mockEnds).toEqual(['camera, view kept', 'process']);
    expect(mockDeleted).toContain('/app/files/data/recent-view/answer-1.jpg');
  });

  test('"Delete everything" on an iPhone empties what is beside the app’s own folder too', async () => {
    const os = Platform.OS;
    Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true });
    mockDeleted.length = 0;
    mockCacheGone.length = 0;
    await deleteAllData();
    Object.defineProperty(Platform, 'OS', { value: os, configurable: true });
    expect(mockDeleted).toEqual(
      Object.entries(IPHONE_FOLDERS_OUTSIDE).map(([f, base]) =>
        base === 'documents' ? `/phone/Documents/${f}` : `/app/${f}`,
      ),
    );
    expect(mockCacheGone).toEqual(['shared', 'share-out']);
  });

  test('Android clears the app without waiting for a busy model to stop', async () => {
    mockWipes = true;
    mockModelStops = new Promise(() => {});
    try {
      await deleteAllData();
    } finally {
      mockWipes = false;
      mockModelStops = Promise.resolve();
    }
  }, 5000);

  test('an iPhone that cannot restart the app ends it, so nothing stays in memory', async () => {
    Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true });
    mockEnds.length = 0;
    mockReload.mockResolvedValueOnce(undefined);
    await deleteAllData();
    expect(mockEnds).toEqual([expect.stringMatching(/^camera/)]);
    mockEnds.length = 0;
    mockReload.mockRejectedValueOnce(new Error('no'));
    await deleteAllData();
    expect(mockEnds).toEqual([expect.stringMatching(/^camera/), 'process']);
  });

  test('addresses the person typed lose a password or key; paths stay readable', () => {
    expect(addressWithoutSecrets('https://a:b@x.example/feed?t=1#z')).toBe(
      'https://x.example/feed',
    );
    expect(addressWithoutSecrets('')).toBe('');
    expect(settingsToExport({ offTheRecord: true, fps: 2 })).toEqual({ fps: 2 });
    expect(exportedPath('/app/files/data/pictures/9.png', { audio: '/app/files/data/audio' })).toBe(
      'photos/9.png',
    );
  });
});
