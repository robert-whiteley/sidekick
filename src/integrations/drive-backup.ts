/**
 * "Back up to Google Drive": uploads a backup to the user's Drive with the drive.file scope, so
 * Sidekick sees only files it created. Keeps the last two backups: each new one replaces the
 * older of the two (same file id) instead of piling up. With a backup passphrase set it is the
 * encrypted backup file (src/backup), which the app can restore from here; without one it is
 * the plain export zip as before, which can be read by hand but not restored.
 */
import { googleConfigured, googleFetch, googleToken } from './google';
import { type Fetch, USER_AGENT } from '@/web/net';
import { isOn } from './prefs';

// gitleaks:allow (storage key names, not secrets)
const SLOT_KEYS = ['driveBackup.fileId', 'driveBackup.fileId.1'] as const;
const NEXT_KEY = 'driveBackup.nextSlot';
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
  mime = 'application/zip',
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

/** "Sidekick backup 2026-11-25.zip" */
export function backupName(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `Sidekick backup ${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}.zip`;
}

/** Uploads [filePath] over the older of the two backups. Returns the Drive file id. */
export async function backupToDrive(
  filePath: string,
  name = backupName(),
  f: Fetch | undefined = undefined,
  store: Kv = kv(),
  mime = 'application/zip',
): Promise<string> {
  if (!googleConfigured() || !isOn('driveBackup', 'backup'))
    throw new Error('Google Drive backup is off');
  const slot = nextSlot(store);
  let fileId = store.get(SLOT_KEYS[slot]);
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
  const { File } = await import('expo-file-system');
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

const FILES = 'https://www.googleapis.com/drive/v3/files';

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
