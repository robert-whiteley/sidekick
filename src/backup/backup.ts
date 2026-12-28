/**
 * Makes and restores the encrypted backup file (backup-logic.ts says what is in it). Used by
 * Settings → Backup, the Google Drive backup and the move to a new phone.
 *
 * A restore replaces what is on the phone. It opens and verifies the whole file into a work
 * folder first; only then is the database changed, in one transaction, so a wrong passphrase, a
 * damaged file or a failure half-way leaves the phone as it was.
 */
import * as Application from 'expo-application';
import { Directory, File, Paths } from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import SidekickNative from '../../modules/sidekick-native';
import { errorLabel } from '@/engine/log';
import { holdWhile } from '@/engine/tasks-hold';
import { getDb } from '@/memory/db';
import { framesVec2Shape } from '@/memory/timeline';
import {
  type BackupFailure,
  backupFileName,
  DATA_VERSION,
  failureCode,
  FILE_COLUMNS,
  insertFor,
  KV_BACKED_UP,
  type Manifest,
  META_BACKED_UP,
  normalisePassphrase,
  PAGE_BY,
  backupRowFilter,
  readManifest,
  relativePath,
  restoredPath,
  restoredRow,
  restoredSettings,
  rowForBackup,
  ROWS_PER_PART,
  type Table,
  TABLES,
} from './backup-logic';
import { formatWorks } from './self-check';

const PASS_KEY = 'sidekick.backup.passphrase';
/** Kept free beyond the backup itself, so the database can still write. */
const SPARE_BYTES = 200_000_000;

export class BackupError extends Error {
  constructor(public code: BackupFailure) {
    super(code);
  }
}

export type Progress = (
  step: 'reading' | 'sealing' | 'saving' | 'opening' | 'restoring',
  done?: number,
  /** Of how many, where that is known. */
  total?: number,
) => void;

/** The person tapped Stop. Read only until a restore starts to replace what is on the phone. */
let stopping = false;

/** Ends the backup being made, or the restore still opening its file; nothing is changed. */
export function stopBackup() {
  stopping = true;
  for (const job of ['backup', 'restore', 'save'] as const) SidekickNative.fileJobStop(job);
}

const checkStop = () => {
  if (stopping) throw new BackupError('stopped');
};

/** Runs [work], one long native step, and tells how far it is. */
export async function watched<T>(
  job: 'backup' | 'restore' | 'save',
  onStep: (done: number, total: number) => void,
  work: () => Promise<T>,
): Promise<T> {
  const poll = setInterval(() => {
    if (stopping) return SidekickNative.fileJobStop(job);
    const p = SidekickNative.fileJob(job);
    if (p?.done) onStep(p.done, p.total);
  }, 500);
  try {
    return await work();
  } finally {
    clearInterval(poll);
  }
}

const filesDir = () => SidekickNative.getDeviceInfo().filesDir.replace(/\/+$/, '');
/** Where receipt sheets are: on an iPhone not in the app's files folder (engine/receipts.ts). */
const sheetsDir = () =>
  decodeURI(new Directory(Paths.document, 'sheets').uri)
    .replace(/^file:\/\//, '')
    .replace(/\/+$/, '');
/** Files no row of the database points at: pictures the person edited, and the receipt sheets. */
const LOOSE_FOLDERS = ['edits', 'sheets'] as const;
const looseFolder = (name: string) => (name === 'sheets' ? sheetsDir() : `${filesDir()}/${name}`);
const uri = (path: string) => `file://${encodeURI(path)}`;
const workDir = () => `${filesDir()}/backup-work`;

/** Whether this build of the app can make and open backup files (the native part is in it). */
export const backupAvailable = () =>
  typeof SidekickNative.backupWrite === 'function' &&
  typeof SidekickNative.backupRead === 'function';

// --- The passphrase kept on this phone (for the automatic Drive backup and one-tap file backups) ---

export async function savedPassphrase(): Promise<string | null> {
  try {
    return (await SecureStore.getItemAsync(PASS_KEY)) || null;
  } catch {
    return null;
  }
}

export async function hasPassphrase(): Promise<boolean> {
  return (await savedPassphrase()) !== null;
}

/** Keeps the passphrase in the phone's secure keystore; null forgets it. */
export async function setPassphrase(passphrase: string | null): Promise<void> {
  if (passphrase === null) await SecureStore.deleteItemAsync(PASS_KEY);
  else
    await SecureStore.setItemAsync(PASS_KEY, normalisePassphrase(passphrase), {
      keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
    });
}

// --- Making a backup ---

function writeText(path: string, text: string) {
  const f = new File(uri(path));
  if (f.exists) f.delete();
  f.create({ intermediates: true });
  f.writeSync(text);
}

function freshDir(path: string) {
  SidekickNative.deleteFile(path);
  new Directory(uri(path)).create({ intermediates: true });
}

function fileSize(path: string): number {
  try {
    const f = new File(uri(path));
    return f.exists ? (f.size ?? 0) : 0;
  } catch {
    return 0;
  }
}

function freeBytes(): number {
  try {
    return Paths.availableDiskSpace;
  } catch {
    return Number.MAX_SAFE_INTEGER;
  }
}

/**
 * Whether the user chose to include screen memories. Read from the saved settings directly: the
 * settings module's start-up pinning must not run (and write) in the middle of a backup.
 */
function screenInBackup(): boolean {
  try {
    return JSON.parse(SidekickNative.kvGet('settings.v1') ?? '{}').screenInBackup === true;
  } catch {
    return false;
  }
}

/** The column that carries the place in the table, when that is not one of its own (rowid). */
const PAGE = 'page_rowid';

async function pageOf(table: Table, after: number) {
  const db = await getDb();
  const by = PAGE_BY[table];
  return (
    await db.execute(
      `SELECT ${by === 'rowid' ? `rowid AS ${PAGE}, ` : ''}* FROM ${table} WHERE ${by} > ?${backupRowFilter(table, screenInBackup())} ORDER BY ${by} LIMIT ?`,
      [after, ROWS_PER_PART],
    )
  ).rows as Record<string, unknown>[];
}

export type MadeBackup = { path: string; name: string; bytes: number; files: number; rows: number };

/**
 * Writes everything into one encrypted file in the app's own folder and returns where it is.
 * The caller hands it on (a folder the user picks, the share sheet, Google Drive) and deletes it.
 */
export function makeBackup(
  passphrase: string,
  onStep: Progress = () => {},
  now = new Date(),
): Promise<MadeBackup> {
  stopping = false;
  return holdWhile(() => writeBackup(passphrase, onStep, now));
}

async function writeBackup(passphrase: string, onStep: Progress, now: Date): Promise<MadeBackup> {
  if (!backupAvailable() || !(await formatWorks())) throw new BackupError('needs-update');
  const work = `${workDir()}/make`;
  freshDir(work);
  try {
    onStep('reading');
    const root = filesDir();
    const kept: string[] = [];
    const keptAt: string[] = [];
    const index = new Map<string, number>();
    let fileBytes = 0;
    const keep = (path: string, rel = relativePath(path, root)): number | null => {
      if (rel === null) return null;
      const had = index.get(rel);
      if (had !== undefined) return had;
      const size = fileSize(path);
      if (!SidekickNative.fileExists(path)) return null;
      fileBytes += size;
      index.set(rel, kept.length);
      kept.push(rel);
      keptAt.push(path);
      return kept.length - 1;
    };
    const names: string[] = [];
    const paths: string[] = [];
    const add = (name: string, text: string) => {
      const p = `${work}/${name.replace(/\//g, '_')}`;
      writeText(p, text);
      names.push(name);
      paths.push(p);
    };
    const parts: Record<string, number> = {};
    const rows: Record<string, number> = {};
    let textBytes = 0;
    for (const table of TABLES) {
      let after = -1;
      let part = 0;
      let count = 0;
      for (;;) {
        checkStop();
        const page = await pageOf(table, after);
        if (!page.length) break;
        const by = PAGE_BY[table];
        after = Number(page[page.length - 1][by === 'rowid' ? PAGE : by]);
        count += page.length;
        const text = JSON.stringify(
          page.map(({ [PAGE]: _, ...r }) => rowForBackup(table, r, keep)),
        );
        textBytes += text.length;
        add(`db/${table}.${part++}.json`, text);
        onStep('reading', count);
        if (page.length < ROWS_PER_PART) break;
      }
      parts[table] = part;
      rows[table] = count;
    }
    for (const name of LOOSE_FOLDERS) {
      const walk = (dir: Directory, rel: string) => {
        if (!dir.exists) return;
        for (const e of dir.list()) {
          const at = `${rel}/${decodeURI(e.uri).replace(/\/+$/, '').split('/').pop()}`;
          if (e instanceof Directory) walk(e, at);
          else keep(`${looseFolder(name)}${at.slice(name.length)}`, at);
        }
      };
      walk(new Directory(uri(looseFolder(name))), name);
    }
    if (freeBytes() < fileBytes + textBytes * 2 + SPARE_BYTES) throw new BackupError('no-space');
    const kv: Record<string, string> = {};
    for (const k of KV_BACKED_UP) {
      const v = SidekickNative.kvGet(k);
      if (v !== null && v !== undefined) kv[k] = v;
    }
    const manifest: Manifest = {
      app: 'sidekick',
      dataVersion: DATA_VERSION,
      createdAt: now.getTime(),
      appVersion: Application.nativeApplicationVersion ?? '',
      platform: Platform.OS,
      parts,
      rows,
      files: kept.length,
    };
    // The manifest goes first: a restore reads it before anything else.
    names.unshift('manifest.json');
    paths.unshift(`${work}/manifest.json`);
    writeText(paths[0], JSON.stringify(manifest));
    add('kv.json', JSON.stringify(kv));
    const meta: Record<string, string> = {};
    const db = await getDb();
    for (const k of META_BACKED_UP) {
      const v = (await db.execute('SELECT value FROM meta WHERE key = ?', [k])).rows[0]?.value;
      if (typeof v === 'string') meta[k] = v;
    }
    add('meta.json', JSON.stringify(meta));
    add('db/files.json', JSON.stringify(kept));
    kept.forEach((_, n) => {
      names.push(`f/${n}`);
      paths.push(keptAt[n]);
    });
    onStep('sealing');
    const name = backupFileName(now);
    const dest = `${root}/exports/${name}`;
    const t0 = Date.now();
    const r = await watched(
      'backup',
      (done, total) => onStep('sealing', done, total),
      () => SidekickNative.backupWrite!(dest, normalisePassphrase(passphrase), names, paths),
    );
    if (!r.ok) throw new BackupError(failureCode(r.code));
    const total = Object.values(rows).reduce((a, b) => a + b, 0);
    const bytes = fileSize(dest);
    console.log(
      `[backup] made: ${total} rows, ${kept.length} files, ${Math.round(bytes / 1e6)} MB, ${Date.now() - t0} ms sealing`,
    );
    return { path: dest, name, bytes, files: kept.length, rows: total };
  } finally {
    SidekickNative.deleteFile(work);
  }
}

// --- Restoring ---

export type Restored = { rows: number; files: number; createdAt: number; platform: string };

function readJson(path: string): unknown {
  try {
    return JSON.parse(SidekickNative.readText(path) ?? 'null');
  } catch {
    return null;
  }
}

/**
 * Replaces what is on this phone with the backup at [path]. Throws BackupError (nothing changed)
 * for a wrong passphrase, another kind of file, a damaged file, or one from a newer app. After
 * it returns the app must restart (restartAfterRestore): what is in memory is the old data.
 */
export function restoreBackup(
  path: string,
  passphrase: string,
  onStep: Progress = () => {},
): Promise<Restored> {
  stopping = false;
  return holdWhile(() => restoreFile(path, passphrase, onStep));
}

async function restoreFile(path: string, passphrase: string, onStep: Progress): Promise<Restored> {
  if (!backupAvailable()) throw new BackupError('needs-update');
  // The work folder takes the whole backup once; its files are then moved, not copied.
  if (freeBytes() < fileSize(path) + SPARE_BYTES) throw new BackupError('no-space');
  const work = `${workDir()}/restore`;
  SidekickNative.deleteFile(work);
  try {
    onStep('opening');
    const t0 = Date.now();
    const opened = await watched(
      'restore',
      (done) => onStep('opening', done),
      () => SidekickNative.backupRead!(path, normalisePassphrase(passphrase), work),
    );
    if (!opened.ok) throw new BackupError(failureCode(opened.code));
    const check = readManifest(SidekickNative.readText(`${work}/manifest.json`));
    if (!check.ok) throw new BackupError(check.code);
    const manifest = check.manifest;
    const keptRaw = readJson(`${work}/db/files.json`);
    const kept: unknown[] = Array.isArray(keptRaw) ? keptRaw : [];
    const root = filesDir();
    const target = (n: number) => {
      const rel = Number.isInteger(n) && n >= 0 && n < kept.length ? kept[n] : null;
      return typeof rel === 'string' && rel.startsWith('sheets/')
        ? restoredPath(rel.slice('sheets/'.length), sheetsDir())
        : restoredPath(rel, root);
    };
    console.log(
      `[backup] opened: ${opened.files} entries in ${Date.now() - t0} ms, data version ${manifest.dataVersion}`,
    );

    // From here on the phone's data is replaced: it goes through to its end, whatever is tapped.
    checkStop();
    onStep('restoring');
    try {
      SidekickNative.listenStop();
    } catch {
      // Not listening.
    }
    const db = await getDb();
    // Files of the memories being replaced, removed once the new rows are in.
    const oldFiles = new Set<string>();
    for (const [table, cols] of Object.entries(FILE_COLUMNS))
      for (const c of cols ?? [])
        for (const r of (await db.execute(`SELECT ${c} AS p FROM ${table} WHERE ${c} IS NOT NULL`))
          .rows)
          if (typeof r.p === 'string') oldFiles.add(r.p);
    const metaRaw = readJson(`${work}/meta.json`);
    const meta = metaRaw && typeof metaRaw === 'object' ? (metaRaw as Record<string, unknown>) : {};
    let rows = 0;
    await db.transaction(async (tx) => {
      for (const k of META_BACKED_UP) {
        await tx.execute('DELETE FROM meta WHERE key = ?', [k]);
        if (typeof meta[k] === 'string')
          await tx.execute('INSERT INTO meta (key, value) VALUES (?, ?)', [k, meta[k] as string]);
      }
      for (const table of [...TABLES].reverse()) await tx.execute(`DELETE FROM ${table}`);
      // Search vectors are made again from the restored text and photos.
      await tx.execute('DELETE FROM moments_vec');
      await tx.execute('DELETE FROM photos_vec');
      // The fast frame vectors too (their table exists once that model is set up).
      if (await framesVec2Shape(tx)) await tx.execute('DELETE FROM frames_vec2');
      for (const table of TABLES) {
        const columns = new Set(
          (await tx.execute(`PRAGMA table_info(${table})`)).rows.map((r) => String(r.name)),
        );
        for (let part = 0; part < (manifest.parts[table] ?? 0); part++) {
          const page = readJson(`${work}/db/${table}.${part}.json`);
          if (!Array.isArray(page)) throw new BackupError('damaged');
          for (const row of page) {
            const ins = insertFor(table, restoredRow(table, row), columns, target);
            if (!ins) continue;
            await tx.execute(ins.sql, ins.params);
            rows++;
          }
          onStep('restoring', rows);
        }
      }
    });

    // In one native call: a call for each of thousands of files would leave a long moment in which
    // the memories are the backup's and their pictures are not there yet.
    const from: string[] = [];
    const to: string[] = [];
    for (let n = 0; n < kept.length; n++) {
      const place = target(n);
      if (!place) continue;
      from.push(`${work}/f/${n}`);
      to.push(place);
    }
    const moved = await SidekickNative.moveFiles(from, to);
    const restoredFiles = new Set(to.filter((_, i) => moved[i]));
    const files = restoredFiles.size;
    const lost = to.length - files;
    if (lost) console.log(`[backup] files not restored: ${lost}`);
    for (const p of oldFiles) if (!restoredFiles.has(p)) SidekickNative.deleteFile(p);

    const kvRaw = readJson(`${work}/kv.json`);
    const kv = kvRaw && typeof kvRaw === 'object' ? (kvRaw as Record<string, unknown>) : {};
    for (const k of KV_BACKED_UP) {
      const v = typeof kv[k] === 'string' ? (kv[k] as string) : null;
      if (k === 'settings.v1')
        SidekickNative.kvSet(k, restoredSettings(v, SidekickNative.kvGet(k)));
      else SidekickNative.kvSet(k, v);
    }
    // The notifications of an older backup can hold sign-in codes: they are looked through again.
    SidekickNative.kvSet('notifications.codes-cleaned', null);
    console.log(`[backup] restored: ${rows} rows, ${files} files, ${Date.now() - t0} ms`);
    return { rows, files, createdAt: manifest.createdAt, platform: manifest.platform };
  } catch (e) {
    if (e instanceof BackupError) throw e;
    console.log(`[backup] restore failed: ${errorLabel(e)}`);
    throw new BackupError('io');
  } finally {
    SidekickNative.deleteFile(work);
  }
}

/** Starts the app again on the restored data; false if the phone would not (the user reopens it). */
export async function restartAfterRestore(): Promise<boolean> {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    await (require('expo-updates') as typeof import('expo-updates')).reloadAsync();
    return true;
  } catch (e) {
    console.log(`[backup] restart failed: ${errorLabel(e)}`);
    return false;
  }
}
