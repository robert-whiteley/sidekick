/**
 * "Back up to Google Drive": uploads a backup to the user's Drive with the drive.file scope, so
 * Sidekick sees only files it created. Keeps the last two backups: each new one replaces the
 * older of the two (same file id) instead of piling up. Only the encrypted backup file (src/backup)
 * is ever uploaded, so a backup needs a passphrase. Until December 2026 a phone without one uploaded
 * a plain zip: those files are never replaced or deleted by a backup, only when the person asks.
 */
import { googleConfigured, googleFetch, googleToken } from './google';
import { type Fetch, USER_AGENT } from '@/web/net';
import { isOn } from './prefs';

// gitleaks:allow (storage key names, not secrets)
const SLOT_KEYS = ['driveBackup.fileId', 'driveBackup.fileId.1'] as const;
const NEXT_KEY = 'driveBackup.nextSlot';
const FILES = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';

export type Kv = { get(k: string): string | null; set(k: string, v: string): void };

function kv(): Kv {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const n = require('../../modules/sidekick-native').default;
  return { get: (k) => n.kvGet(k), set: (k, v) => n.kvSet(k, v) };
}

/** Resumable-upload session URL: PATCH the earlier backup if we have one, else create. */
export function sessionRequest(
  name: string,
  fileId: string | null,
  mime: string,
): { url: string; method: 'POST' | 'PATCH'; body: string } {
  return fileId
    ? {
        url: `${UPLOAD}/${fileId}?uploadType=resumable`,
        method: 'PATCH',
        body: JSON.stringify({ name }),
      }
    : {
        url: `${UPLOAD}?uploadType=resumable`,
        method: 'POST',
        body: JSON.stringify({ name, mimeType: mime }),
      };
}

/** Which of the two backup files the next one replaces (the older; slot 0 first). */
export function nextSlot(store: Kv): 0 | 1 {
  return store.get(NEXT_KEY) === '1' ? 1 : 0;
}

/**
 * Whether the next backup may take the place of the file it finds in its slot: only another
 * encrypted one. A plain zip from before stays where it is until the person deletes it.
 */
async function replaceable(id: string, ext: string, f: Fetch | undefined): Promise<boolean> {
  const res = await googleFetch('drive', `${FILES}/${id}?fields=name`, {}, f);
  if (res.status === 404) return false;
  if (!res.ok) throw new Error(`Google Drive error ${res.status}`);
  const { name } = (await res.json()) as { name?: unknown };
  return typeof name === 'string' && name.toLowerCase().endsWith(`.${ext}`);
}

/** Uploads an encrypted backup over the older of the two. Returns the Drive file id. */
export async function backupToDrive(
  file: { path: string; name: string; mime: string; ext: string },
  f: Fetch | undefined = undefined,
  store: Kv = kv(),
): Promise<string> {
  const { path: filePath, name, mime, ext } = file;
  if (!googleConfigured() || !isOn('driveBackup', 'backup'))
    throw new Error('Google Drive backup is off');
  if (!name.toLowerCase().endsWith(`.${ext}`)) throw new Error('Not an encrypted backup');
  const slot = nextSlot(store);
  let fileId = store.get(SLOT_KEYS[slot]);
  if (fileId && !(await replaceable(fileId, ext, f))) fileId = null;
  let req = sessionRequest(name, fileId, mime);
  let res = await googleFetch(
    'drive',
    req.url,
    {
      method: req.method,
      headers: { 'Content-Type': 'application/json; charset=UTF-8' },
      body: req.body,
    },
    f,
  );
  if (res.status === 404 && fileId) {
    // The earlier backup was deleted in Drive: start a new file.
    fileId = null;
    req = sessionRequest(name, null, mime);
    res = await googleFetch(
      'drive',
      req.url,
      {
        method: req.method,
        headers: { 'Content-Type': 'application/json; charset=UTF-8' },
        body: req.body,
      },
      f,
    );
  }
  if (!res.ok) throw new Error(`Google Drive error ${res.status}`);
  const session = res.headers.get('location');
  if (!session) throw new Error('Google Drive did not start the upload');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { File } = require('expo-file-system') as typeof import('expo-file-system');
  const up = await new File(filePath).upload(session, {
    httpMethod: 'PUT',
    // The app's own name instead of the phone's default (which names the app version and OS).
    headers: { 'Content-Type': mime, 'User-Agent': USER_AGENT },
  });
  if (up.status < 200 || up.status >= 300)
    throw new Error(`Google Drive upload failed (${up.status})`);
  const id = (JSON.parse(up.body) as { id: string }).id;
  store.set(SLOT_KEYS[slot], id);
  store.set(NEXT_KEY, slot === 0 ? '1' : '0');
  return id;
}

export const BACKUP_EVERY_MS = 7 * 86_400_000;
/** After a failed automatic backup, wait this long before trying again. */
export const RETRY_AFTER_MS = 6 * 3_600_000;

/** The weekly automatic backup: a week since the last one, on Wi-Fi and charging. */
export function backupDue(o: {
  lastAt: number | null;
  lastTryAt: number | null;
  now: number;
  wifi: boolean;
  charging: boolean;
}): boolean {
  if (!o.wifi || !o.charging) return false;
  if (o.lastTryAt != null && o.now - o.lastTryAt < RETRY_AFTER_MS) return false;
  return o.lastAt == null || o.now - o.lastAt >= BACKUP_EVERY_MS;
}

export type DriveBackup = { id: string; name: string; at: number; bytes: number };

/** The list request for the backups in Drive that the app can restore, newest first. */
export function listRequest(ext: string): string {
  const q = `name contains '.${ext}' and trashed = false`;
  return `${FILES}?q=${encodeURIComponent(q)}&orderBy=modifiedTime%20desc&pageSize=20&fields=${encodeURIComponent('files(id,name,modifiedTime,size)')}`;
}

/** Reads Drive's reply to listRequest; anything that is not a backup file by name is left out. */
export function parseList(body: unknown, ext: string): DriveBackup[] {
  const files = (body as { files?: unknown } | null)?.files;
  if (!Array.isArray(files)) return [];
  return files
    .map((x) => x as { id?: unknown; name?: unknown; modifiedTime?: unknown; size?: unknown })
    .filter(
      (x): x is { id: string; name: string; modifiedTime?: unknown; size?: unknown } =>
        typeof x.id === 'string' &&
        /^[A-Za-z0-9_-]+$/.test(x.id) &&
        typeof x.name === 'string' &&
        x.name.toLowerCase().endsWith(`.${ext}`),
    )
    .map((x) => ({
      id: x.id,
      name: x.name,
      at: Date.parse(String(x.modifiedTime ?? '')) || 0,
      bytes: Number(x.size) || 0,
    }))
    .sort((a, b) => b.at - a.at);
}

/** The encrypted backups Sidekick put in this Google account's Drive (also from another phone). */
export async function listDriveBackups(
  ext: string,
  f: Fetch | undefined = undefined,
): Promise<DriveBackup[]> {
  if (!googleConfigured()) throw new Error('Google Drive is not set up on this phone');
  const res = await googleFetch('drive', listRequest(ext), {}, f);
  if (!res.ok) throw new Error(`Google Drive error ${res.status}`);
  return parseList(await res.json(), ext);
}

/** Downloads one backup file from Drive to [destPath] (a file:// address) on the phone. */
export async function downloadDriveBackup(id: string, destUri: string): Promise<void> {
  if (!/^[A-Za-z0-9_-]+$/.test(id)) throw new Error('Not a Drive file');
  const token = await googleToken('drive');
  const { File } = await import('expo-file-system');
  await File.downloadFileAsync(`${FILES}/${id}?alt=media`, new File(destUri), {
    headers: { Authorization: `Bearer ${token}`, 'User-Agent': USER_AGENT },
    idempotent: true,
  });
}

const PLAIN_NAME = /^Sidekick backup \d{4}-\d{2}-\d{2}\.zip$/;

/** The backups that were uploaded without encryption, before a passphrase was needed. */
export async function plainDriveBackups(f: Fetch | undefined = undefined): Promise<DriveBackup[]> {
  if (!googleConfigured()) return [];
  const q = "name contains 'Sidekick backup' and trashed = false";
  const res = await googleFetch(
    'drive',
    `${FILES}?q=${encodeURIComponent(q)}&pageSize=100&fields=${encodeURIComponent('files(id,name,modifiedTime,size)')}`,
    {},
    f,
  );
  if (!res.ok) throw new Error(`Google Drive error ${res.status}`);
  return parseList(await res.json(), 'zip').filter((b) => PLAIN_NAME.test(b.name));
}

/** Deletes those files from Drive for good; how many went. Only when the person asked for it. */
export async function deletePlainDriveBackups(
  files: readonly DriveBackup[],
  f: Fetch | undefined = undefined,
): Promise<number> {
  let gone = 0;
  for (const b of files) {
    if (!PLAIN_NAME.test(b.name) || !/^[A-Za-z0-9_-]+$/.test(b.id)) continue;
    const res = await googleFetch('drive', `${FILES}/${b.id}`, { method: 'DELETE' }, f);
    if (res.ok || res.status === 404) gone++;
  }
  return gone;
}
