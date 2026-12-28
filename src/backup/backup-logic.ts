/**
 * Backup and restore: what goes into a backup, how a backup made by another version of the app
 * is read, and the words for what can go wrong. Pure; the file work is backup.ts, the encrypted
 * file itself is the native module (BackupFile.kt, Backup.swift).
 *
 * Inside the encrypted file:
 *   manifest.json          what made it and what it holds (Manifest)
 *   kv.json                settings, the chat, routines and watches, by storage key
 *   meta.json              the few rows of the database's `meta` table that travel
 *   db/<table>.<n>.json    the rows of each table, ROWS_PER_PART to a part
 *   db/files.json          the path of each kept file, relative to the app's files folder
 *   f/<n>                  the n-th of those files (photos, speech audio, camera stills, edited
 *                          pictures, receipt sheets)
 * A message that was waiting to send comes back as a draft (restoredRow): only a tap sends it.
 * Not in it: the models (they download again), search vectors (made again on the phone, so a
 * different embedder is no problem), the phone's own contacts and photo index, video, sign-ins
 * and the smart-home token, and where the phone has been with the places named there (the privacy
 * policy says those points are kept on the phone; Settings, Backup says they are not in it).
 */

/** Raised when the layout above changes in a way an older app can't read. */
export const DATA_VERSION = 1;
export const BACKUP_EXT = 'sidekick';
export const BACKUP_MIME = 'application/octet-stream';
export const ROWS_PER_PART = 2000;
export const MIN_PASSPHRASE = 8;

export type Manifest = {
  app: 'sidekick';
  dataVersion: number;
  createdAt: number;
  appVersion: string;
  platform: string;
  /** How many parts each table has. */
  parts: Record<string, number>;
  rows: Record<string, number>;
  files: number;
};

/**
 * The tables a backup holds, parents first (a restore inserts in this order and empties in the
 * reverse). `contacts`, `gallery` and `meta` are about this phone and are rebuilt on it.
 */
export const TABLES = [
  'speakers',
  'moments',
  // The timeline (memory/timeline.ts): scenes and videos before the frames and text that point at them.
  'video_sources',
  'scenes',
  'frame_meta',
  'video_segments',
  'facts',
  'followups',
  'moment_people',
  'photo_descriptions',
  'activity',
  'outbox',
] as const;
/** Tables a backup leaves out though an export has them; the Backup page says so. */
export const TABLES_THIS_PHONE: Record<string, string> = {
  location_track: 'where the phone has been: the privacy policy says it is kept on the phone',
  named_places: 'places named on this phone, exact positions such as home: as location_track',
};
export type Table = (typeof TABLES)[number];

/** The column a table's parts are paged by. */
export const PAGE_BY: Record<Table, string> = {
  speakers: 'id',
  moments: 'id',
  video_sources: 'id',
  scenes: 'id',
  frame_meta: 'moment_id',
  video_segments: 'moment_id',
  facts: 'id',
  followups: 'id',
  moment_people: 'rowid',
  photo_descriptions: 'moment_id',
  activity: 'id',
  outbox: 'rowid',
};

/** Columns that hold the path of a file kept beside the row. */
export const FILE_COLUMNS: Partial<Record<Table, string[]>> = {
  moments: ['photo_path', 'audio_path'],
  frame_meta: ['thumb_path'],
};

/** Search vectors are not in a backup: restored rows are marked to get theirs made again. */
export const REDO_COLUMNS: Partial<Record<Table, Record<string, number>>> = {
  moments: { embedded: 0, image_embedded: 0 },
};

/**
 * The key-value entries a backup holds: the user's choices and their chat. Everything else in
 * that store is about this phone or this install (the measured chip, which model is active,
 * first-run notices already seen, Drive file ids) and stays out; __tests__/backup-test.ts fails
 * for a key in the code that is in neither list.
 */
export const KV_BACKED_UP = [
  'settings.v1',
  'chat.state.v1',
  'chat.start.v1',
  'routines.v1',
  'focus.watches.v1',
  'storage.stillsKeepDays.v1',
  'storage.thumbsKeepDays.v1',
  'captions.size',
  'captions.contrast',
] as const;

export const KV_THIS_PHONE: Record<string, string> = {
  'downloads.wrongFiles': 'model downloads that failed their checksum on this phone',
  'audio.input': 'a microphone of this phone',
  'audio.output': 'a speaker of this phone',
  'camera.source': 'a camera of this phone',
  'model.chat.v1': 'the model on this phone',
  'model.choice.v1': 'the model on this phone',
  'model.failed.v1': 'the model on this phone',
  'storage.samples.v1': 'this phone’s storage history',
  'storage.filmed.v1': 'the hours this phone filmed each day',
  'llm.backend.v1': 'the chip measured on this phone',
  'llm.backend.v2': 'the chip measured on this phone',
  'llm.checkPromptsRead': 'which check prompts this phone has read in',
  'currency.rates.v1': 'exchange rates downloaded on this phone, fetched again when needed',
  'routines.events.v1': 'calendar events read on this phone',
  'language.speechNoticed': 'a notice already shown',
  'packs.queue.v1': 'language packs waiting for Wi-Fi on this phone',
  'packs.offered.v1': 'the languages already suggested for a trip',
  'packs.sighting.v1': 'the country this phone was seen in a moment ago',
  'packs.auto.v1': 'the language packs this phone fetched by itself',
  'assist.last': 'the last assistant gesture',
  'catchup.last.v1': 'where "catch me up" ended last time on this phone',
  'tasks.v1': 'tasks of this phone: one running when it closed cannot be resumed elsewhere',
  'task-timings.v1': 'step times measured on this phone',
  'task-timings.v2': 'step times measured on this phone',
  'listen.intro.v1': 'a notice already shown',
  'voice.intro.v1': 'a notice already shown',
  'live.intro.v1': 'a notice already shown',
  'context.last.v1': 'which of hearing and seeing was last on',
  'listen.active': 'whether Listen is on now: a restored phone never starts listening by itself',
  'settings.privacyDefaults.v1': 'whether this install pinned its privacy defaults',
  'settings.helpHint.v1': 'a hint already shown',
  'onboarding.intro.v1': 'first-run state',
  'onboarding.speed.v1': 'speed measured on this phone',
  'onboarding.picker.v1': 'first-run choice of what Sidekick may use',
  'onboarding.assistantOffer.v1': 'first-run state',
  'whatsNew.lastSeenVersion': 'a notice already shown',
  'app.shown.v1': 'notes the app showed in the chat, on this phone only',
  'telephony.assistantCard.v1': 'a notice already shown',
  'integrations.v1': 'connections need their sign-in or permission again on a new phone',
  'steps.samples.v1': 'this phone’s step counter',
  'notifications.codes-cleaned':
    'whether sign-in codes were taken out of the notifications kept here; a restore clears it',
  'export.running.v1': 'whether an export was being made on this phone',
  'driveBackup.fileId': 'Drive file ids of this install',
  'driveBackup.fileId.1': 'Drive file ids of this install',
  'driveBackup.nextSlot': 'Drive file ids of this install',
  'weather.cache.v1': 'a cached answer',
  'place-naming.asked': 'place names already asked for',
  'online-queue.v1': 'requests waiting on this phone',
  'online-queue.net': 'this phone’s connection state',
  'shared-recordings.v1': 'jobs running on this phone',
  'app.memory.days': 'this phone’s memory readings',
  'ask.waiting.v1':
    'questions to Sidekick waiting on this phone, asked by themselves at the next open',
  'ask.draft.v1': 'words typed on this phone',
};

/**
 * Settings that point at this phone (picked folders are permissions of one install; the kept
 * interpreter models and measured speeds are this phone's): a restore keeps this phone's values.
 */
/** Rows of the database's own `meta` table a backup holds (meta.json); the rest is this phone's. */
export const META_BACKED_UP = [
  // Up to when conversation notes were written: without it the restored notes are written twice.
  'conversationNotes.until',
] as const;

export const SETTINGS_THIS_PHONE = [
  'folderUris',
  'fileUris',
  'photoFolderUris',
  'interpreterLanguages',
  'measuredTokPerSec',
  'measuredVoiceFirstSoundMs',
  'lastDriveBackupAt',
  // A lock the new phone may not be able to open (no fingerprint set up) would shut the user out.
  'appLock',
  // The yes to a disclosure is this install's, given on this phone's screen: a restore must not
  // carry it to another phone (Play: consent before the data is accessed, by an affirmative tap).
  'screenConsent',
  'screenMemoryConsent',
  'screenMemory',
] as const;

/**
 * The SQL that keeps screen memories out of a backup and an export unless the user chose them in
 * (Settings, Read the screen text): the rows of kind 'screen' are left behind.
 */
export const backupRowFilter = (table: Table, includeScreen: boolean): string =>
  table === 'moments' && !includeScreen ? " AND kind != 'screen'" : '';

/** The saved settings a restore writes: the backup's, except what is about this phone. */
export function restoredSettings(backup: string | null, current: string | null): string {
  const parse = (raw: string | null): Record<string, unknown> => {
    try {
      const v: unknown = JSON.parse(raw ?? '{}');
      return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  };
  const from = parse(backup);
  const here = parse(current);
  for (const k of SETTINGS_THIS_PHONE) {
    if (k in here) from[k] = here[k];
    else delete from[k];
  }
  return JSON.stringify(from);
}

/** A file's path relative to the app's files folder, or null when it is kept somewhere else. */
export function relativePath(path: string, filesDir: string): string | null {
  const root = filesDir.replace(/\/+$/, '');
  if (!path.startsWith(`${root}/`)) return null;
  const rel = path.slice(root.length + 1);
  return rel && !rel.split('/').some((p) => p === '..' || p === '.' || p === '') ? rel : null;
}

/** Where a backed-up file goes on this phone, or null for a path that would leave the folder. */
export function restoredPath(rel: unknown, filesDir: string): string | null {
  if (typeof rel !== 'string' || !rel || rel.startsWith('/') || rel.includes('\\')) return null;
  if (rel.split('/').some((p) => p === '..' || p === '.' || p === '')) return null;
  return `${filesDir.replace(/\/+$/, '')}/${rel}`;
}

const FILE_REF = 'files:';

/**
 * A row as it goes into a backup: file paths become "files:<n>" (the n-th kept file; `keep`
 * returns n, or null for a file that is not backed up, whose path is then dropped).
 */
export function rowForBackup(
  table: Table,
  row: Record<string, unknown>,
  keep: (path: string) => number | null,
): Record<string, unknown> {
  const cols = FILE_COLUMNS[table];
  if (!cols) return row;
  const out = { ...row };
  for (const c of cols) {
    const p = out[c];
    if (typeof p !== 'string' || !p) continue;
    const n = keep(p);
    out[c] = n === null ? null : `${FILE_REF}${n}`;
  }
  return out;
}

/** A draft still on its way out when the backup was made, as one that waits for a new yes. */
function asHeld(draft: unknown): Record<string, unknown> | null {
  if (!draft || typeof draft !== 'object' || Array.isArray(draft)) return null;
  const { sendAt: _, note: __, ...d } = draft as Record<string, unknown>;
  return { ...d, status: 'draft', held: true };
}

const parsedJson = (raw: unknown): unknown => {
  try {
    return typeof raw === 'string' ? (JSON.parse(raw) as unknown) : null;
  } catch {
    return null;
  }
};

/**
 * A backed-up row as it may come back. A message or email that was waiting (for its time, or for
 * the internet) is a draft again, held until the person taps Send on its card: a restore, perhaps
 * weeks later or on a second phone, never sends anything. Its card in the chat says the same.
 * Null: the row can't be read and is left out.
 */
export function restoredRow(table: Table, row: unknown): unknown {
  if (!row || typeof row !== 'object' || Array.isArray(row)) return row;
  const r = row as Record<string, unknown>;
  if (table === 'outbox') {
    const d = asHeld(parsedJson(r.draft));
    return d && { ...r, draft: JSON.stringify(d), tries: 0, last_error: null };
  }
  if (table === 'moments' && typeof r.shown === 'string') {
    const shown = parsedJson(r.shown) as { draft?: { status?: unknown } } | null;
    if (shown?.draft?.status !== 'queued') return row;
    return { ...r, shown: JSON.stringify({ ...shown, draft: asHeld(shown.draft) }) };
  }
  return row;
}

export type Insert = { sql: string; params: (string | number | null)[] };

/**
 * The insert for a backed-up row on this phone's version of the table. Columns this version
 * doesn't have (a backup from a newer app) are left out; columns the backup doesn't have (an
 * older app) get their defaults. Null when nothing of the row fits.
 */
export function insertFor(
  table: Table,
  row: unknown,
  columns: ReadonlySet<string>,
  filePath: (n: number) => string | null,
): Insert | null {
  if (!row || typeof row !== 'object' || Array.isArray(row)) return null;
  const own = row as Record<string, unknown>;
  // A row with nothing this app knows is not a row.
  if (!Object.keys(own).some((k) => columns.has(k))) return null;
  const src = { ...own, ...REDO_COLUMNS[table] };
  const fileCols = FILE_COLUMNS[table] ?? [];
  const names: string[] = [];
  const params: (string | number | null)[] = [];
  for (const [k, raw] of Object.entries(src)) {
    if (!columns.has(k) || !/^[a-z_][a-z0-9_]*$/i.test(k)) continue;
    let v: unknown = raw;
    if (fileCols.includes(k))
      v =
        typeof v === 'string' && v.startsWith(FILE_REF)
          ? filePath(Number(v.slice(FILE_REF.length)))
          : null;
    if (typeof v === 'boolean') v = v ? 1 : 0;
    if (v !== null && typeof v !== 'string' && typeof v !== 'number') continue;
    names.push(k);
    params.push(v);
  }
  if (!names.length) return null;
  return {
    sql: `INSERT OR REPLACE INTO ${table} (${names.join(', ')}) VALUES (${names.map(() => '?').join(', ')})`,
    params,
  };
}

export type ManifestCheck =
  { ok: true; manifest: Manifest } | { ok: false; code: 'newer' | 'damaged' };

/** Reads manifest.json. A newer layout is refused (update first); older ones are read. */
export function readManifest(raw: string | null): ManifestCheck {
  let v: Partial<Manifest>;
  try {
    v = JSON.parse(raw ?? '') as Partial<Manifest>;
  } catch {
    return { ok: false, code: 'damaged' };
  }
  if (!v || v.app !== 'sidekick' || typeof v.dataVersion !== 'number' || v.dataVersion < 1)
    return { ok: false, code: 'damaged' };
  if (v.dataVersion > DATA_VERSION) return { ok: false, code: 'newer' };
  const count = (o: unknown): Record<string, number> =>
    o && typeof o === 'object'
      ? Object.fromEntries(
          Object.entries(o as Record<string, unknown>).filter(
            (e): e is [string, number] =>
              typeof e[1] === 'number' && Number.isInteger(e[1]) && e[1] >= 0,
          ),
        )
      : {};
  return {
    ok: true,
    manifest: {
      app: 'sidekick',
      dataVersion: v.dataVersion,
      createdAt: typeof v.createdAt === 'number' ? v.createdAt : 0,
      appVersion: typeof v.appVersion === 'string' ? v.appVersion : '',
      platform: typeof v.platform === 'string' ? v.platform : '',
      parts: count(v.parts),
      rows: count(v.rows),
      files: typeof v.files === 'number' && v.files >= 0 ? Math.floor(v.files) : 0,
    },
  };
}

/** The same passphrase whatever keyboard typed it: one Unicode form, no spaces at the ends. */
export const normalisePassphrase = (p: string) => p.normalize('NFKC').trim();

export type PassphraseProblem = 'short' | 'different' | null;

export function passphraseProblem(p: string, again: string): PassphraseProblem {
  const a = normalisePassphrase(p);
  if ([...a].length < MIN_PASSPHRASE) return 'short';
  return a === normalisePassphrase(again) ? null : 'different';
}

/** "Sidekick backup 2026-12-05.sidekick" */
export function backupFileName(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `Sidekick backup ${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}.${BACKUP_EXT}`;
}

export const isBackupName = (name: string) => name.toLowerCase().endsWith(`.${BACKUP_EXT}`);

export type BackupFailure =
  | 'wrong-passphrase'
  | 'not-a-backup'
  | 'newer'
  | 'damaged'
  | 'no-space'
  | 'needs-update'
  | 'stopped'
  | 'io';

/** A code from the native module as one of the failures the app has words for. */
export function failureCode(code: string): BackupFailure {
  return code in FAILURE_TEXT ? (code as BackupFailure) : 'io';
}

/** Rough size of a backup before it is made: the kept files plus the text. */
export function sizeText(bytes: number): string {
  if (bytes >= 1e9) return `${(bytes / 1e9).toFixed(1)} GB`;
  if (bytes >= 1e6) return `${Math.round(bytes / 1e6)} MB`;
  return `${Math.max(1, Math.round(bytes / 1e3))} kB`;
}

/** What went wrong, in plain words, for the Backup page and the Drive notice. */
export const FAILURE_TEXT: Record<BackupFailure, string> = {
  'wrong-passphrase': 'That passphrase doesn’t open this backup. Check it and try again.',
  'not-a-backup': 'This file is not a Sidekick backup.',
  newer: 'This backup was made by a newer Sidekick. Update the app, then restore.',
  damaged: 'The backup file is damaged or incomplete. Nothing was changed.',
  'no-space': 'There is not enough free storage on the phone for this.',
  'needs-update': 'This version of the app can’t do backups yet. Update Sidekick from the store.',
  stopped: 'Stopped. Nothing was changed.',
  io: 'The phone couldn’t read or write the file. Nothing was changed.',
};

/** A made backup waits in the app's own folder for the share sheet's target to read it. */
export const KEEP_MADE_MS = 24 * 3_600_000;

/** The made backups to remove now: older than a day (the share that wanted them is long over). */
export function staleBackups(
  files: { name: string; modifiedAt: number | null }[],
  now: number,
): string[] {
  return files
    .filter((f) => isBackupName(f.name) && now - (f.modifiedAt ?? 0) > KEEP_MADE_MS)
    .map((f) => f.name);
}

/**
 * A file shared into Sidekick (or opened with it) that is a backup: it goes to the Backup page
 * to be restored, not into the chat as an attachment. Told by its name; whether it really is
 * one is checked when it is opened.
 */
export function isSharedBackup(item: { filePath?: string; fileName?: string }): boolean {
  return !!item.filePath && isBackupName(item.fileName ?? item.filePath);
}

/**
 * Whether [path] is a file inside [dir]. The Backup page takes a shared file's path from its
 * route, which a link from outside could also set: only a file in the app's own share folder is
 * accepted, so no other file can be opened (or removed after a failed restore) that way.
 */
export function insideDir(path: unknown, dir: string): path is string {
  if (typeof path !== 'string') return false;
  const root = dir.replace(/\/+$/, '');
  return (
    !!root &&
    path.startsWith(`${root}/`) &&
    !path
      .slice(root.length + 1)
      .split('/')
      .some((p) => p === '..' || p === '.' || p === '')
  );
}
