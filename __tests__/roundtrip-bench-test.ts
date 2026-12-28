/**
 * The emulator check of export, backup, delete and restore (scripts/android-emu.sh flow
 * data_roundtrip) sees what it is there to see: the made-up data fits the app's own tables, its
 * fingerprint changes with every kind of loss, and the comparing script passes only what is the same.
 */
import { execFileSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

import {
  FIRST,
  fingerprint,
  fingerprints,
  makeEverything,
  PICTURES,
} from '@/engine/roundtrip-bench';
import { exportedPath, writeExport } from '@/memory/export-json';
import { EXPORTED_FOLDERS } from '@/memory/kept-data';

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
const mockDb = new DatabaseSync(':memory:');
const mockFiles = new Map<string, string>();
const mockSettings = { wakePhrase: 'hey sidekick' };

jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: {
    getDeviceInfo: () => ({ filesDir: '/app/files' }),
    readText: (p: string) => mockFiles.get(p) ?? null,
  },
}));
jest.mock('expo-file-system', () => ({
  File: class {
    path: string;
    exists = false;
    constructor(u: string) {
      this.path = decodeURI(u.replace('file://', ''));
    }
    create() {}
    writeSync(text: string) {
      mockFiles.set(this.path, text);
    }
  },
}));
jest.mock('@op-engineering/op-sqlite', () => ({ open: jest.fn() }));
jest.mock('@/engine/followup-notify', () => ({ syncFollowupNotifications: async () => {} }));
jest.mock('@/engine/settings', () => ({
  getSettings: () => mockSettings,
  updateSettings: (p: object) => Object.assign(mockSettings, p),
}));
jest.mock('@/memory/db', () => {
  const real = jest.requireActual<typeof import('@/memory/db')>('@/memory/db');
  const execute = async (sql: string, params: unknown[] = []) => {
    const st = mockDb.prepare(sql);
    if (/^\s*SELECT/i.test(sql)) return { rows: st.all(...params) };
    st.run(...params);
    return { rows: [] };
  };
  return {
    SCHEMA: real.SCHEMA,
    MIGRATIONS: real.MIGRATIONS,
    getDb: async () => ({
      execute,
      transaction: (work: (tx: { execute: typeof execute }) => Promise<void>) => work({ execute }),
    }),
  };
});

const { SCHEMA, MIGRATIONS } =
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@/memory/db') as typeof import('@/memory/db');

const ZIP = 'import shutil, sys; shutil.make_archive(sys.argv[2][:-4], "zip", sys.argv[1])';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'roundtrip-'));
const script = path.join(__dirname, '../scripts/emu-rows/roundtrip.py');

/** The prints as the flow keeps them, in a file. */
async function prints(name: string): Promise<string> {
  const lines: string[] = [];
  await fingerprints((table, print) =>
    lines.push(JSON.stringify({ step: 'print', table, ...print })),
  );
  const file = path.join(dir, name);
  fs.writeFileSync(file, `${lines.join('\n')}\n{"step":"prints","ok":true}\n`);
  return file;
}

function compare(a: string, b: string, how: 'all' | 'backup'): string {
  try {
    return execFileSync('python3', [script, 'same', a, b, how], { encoding: 'utf8' });
  } catch (e) {
    return `DIFFERENT ${(e as { stdout: string }).stdout}`;
  }
}

test('what is made is in every table, and only a loss changes its fingerprint', async () => {
  mockDb.exec('PRAGMA foreign_keys = ON');
  for (const s of SCHEMA) if (!/USING vec0|_fts|TRIGGER/.test(s)) mockDb.exec(s);
  for (const m of MIGRATIONS) mockDb.exec(m.ddl);
  await makeEverything();
  const before = await prints('before');
  const tables = fs
    .readFileSync(before, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l) as { table?: string; rows?: number });
  expect(tables.find((t) => t.table === 'moments')?.rows).toBe(PICTURES);
  for (const t of tables)
    if (t.table && !['settings', 'files'].includes(t.table)) expect(t.rows).toBeGreaterThan(0);
  expect(compare(before, await prints('again'), 'all')).not.toContain('DIFFERENT');

  // The export of it: whole, and with one picture missing.
  const out = path.join(dir, 'zip');
  const add = (name: string, text: string) => {
    fs.mkdirSync(path.dirname(path.join(out, name)), { recursive: true });
    fs.writeFileSync(path.join(out, name), text);
  };
  const folders = Object.fromEntries(
    Object.entries(EXPORTED_FOLDERS).map(([k, rel]) => [k, `/app/files/${rel}`]),
  );
  let json = '';
  const photos = await writeExport(
    {
      rows: async (sql, params) => mockDb.prepare(sql).all(...params),
      kv: () => null,
      settings: mockSettings,
      folders,
      withScreen: false,
    },
    (text) => (json += text),
  );
  add('memory.json', json);
  for (const p of photos) add(p.name, mockFiles.get(p.path)!);
  for (const [f, text] of mockFiles) {
    const at = exportedPath(f, folders);
    if (!at.startsWith('photos/')) add(at, text);
  }
  const zipped = () => {
    execFileSync('python3', ['-c', ZIP, out, path.join(dir, 'e.zip')]);
    try {
      return execFileSync('python3', [script, 'zip', path.join(dir, 'e.zip')], {
        encoding: 'utf8',
      });
    } catch (e) {
      return `BAD ${(e as { stdout: string }).stdout}`;
    }
  };
  expect(zipped()).not.toContain('BAD');
  fs.writeFileSync(path.join(out, 'thumbs/rt-3/1777.jpg'), 'RT 1.jpg');
  expect(zipped()).toContain('thumbs/rt-3/1777.jpg is another file');

  // As a restore leaves it: the message a draft, the places not back, the vectors to be made again.
  const { draft } = mockDb.prepare("SELECT draft FROM outbox WHERE id = 'rt-1'").all()[0];
  const held = { ...(JSON.parse(draft as string) as object), status: 'draft', held: true };
  mockDb.prepare('UPDATE outbox SET draft = ?').run(JSON.stringify(held));
  mockDb.exec(
    'UPDATE moments SET embedded = 1; DELETE FROM named_places; DELETE FROM location_track',
  );
  const after = await prints('after');
  expect(compare(before, after, 'backup')).not.toContain('DIFFERENT');
  expect(compare(before, after, 'all')).toContain('named_places.rows');

  // One picture of 5,500 that is another one, or gone.
  const thumb = `/app/files/camera/thumbs/rt-8/4321.jpg`;
  expect(mockFiles.get(thumb)).toBe('RT 4321.jpg');
  mockFiles.set(thumb, 'RT 1.jpg');
  expect(compare(before, await prints('other'), 'backup')).toContain('frame_meta.thumb_path');
  mockFiles.delete(thumb);
  expect(compare(before, await prints('gone'), 'backup')).toContain('frame_meta.thumb_path');
  mockFiles.set(thumb, 'RT 4321.jpg');
  mockDb.exec(`UPDATE moments SET text = 'x' WHERE id = ${FIRST + 7}`);
  expect(compare(before, await prints('text'), 'backup')).toContain('moments.text');
}, 60_000);

test('a fingerprint has a number a column, and counts the rows', () => {
  const a = fingerprint([{ id: 1, text: 'a', embedded: 0 }], () => null);
  expect(Object.keys(a)).toEqual(['rows', 'id', 'text']);
  expect(fingerprint([{ id: 1, text: 'b', embedded: 1 }], () => null)).toMatchObject({ id: a.id });
  expect(fingerprint([{ id: 1, text: 'b' }], () => null).text).not.toBe(a.text);
});
