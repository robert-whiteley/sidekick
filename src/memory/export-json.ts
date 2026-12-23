/**
 * The words half of "Export everything": every table and settings entry on the list of what
 * Sidekick keeps (kept-data.ts), as one object for memory.json. Pure: the caller gives the
 * database, the settings store and where the app's files are.
 */
import { addressWithoutSecrets, EXPORTED_FOLDERS, EXPORTED_KV, EXPORTED_TABLES } from './kept-data';

type Row = Record<string, unknown>;

export type ExportFrom = {
  rows: (sql: string) => Promise<Row[]>;
  kv: (key: string) => string | null | undefined;
  /** The settings in use, defaults included. */
  settings: Record<string, unknown>;
  /** The app's files folder. */
  filesDir: string;
  /** The user chose to have screen text in exports. */
  withScreen: boolean;
  /** Apps whose notifications the user told Sidekick not to read. */
  appsNotRead?: string[];
  now?: number;
};

/** Where a kept file is in the export: under photos in the zip, or in a folder beside it. */
export function exportedPath(path: string, filesDir: string): string {
  const root = `${filesDir.replace(/\/+$/, '')}/`;
  if (path.startsWith(root)) {
    const rel = path.slice(root.length);
    for (const [name, dir] of Object.entries(EXPORTED_FOLDERS))
      if (rel.startsWith(`${dir}/`)) return `${name}/${rel.slice(dir.length + 1)}`;
  }
  return `photos/${path.split('/').pop()}`;
}

function parsed(raw: string): unknown {
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return raw;
  }
}

/** The settings, with no name, password or key left in an address the person typed. */
export function settingsToExport(s: Record<string, unknown>): Record<string, unknown> {
  const { offTheRecord: _, ...out } = s;
  if (typeof out.searxngUrl === 'string') out.searxngUrl = addressWithoutSecrets(out.searxngUrl);
  if (Array.isArray(out.newsFeeds))
    out.newsFeeds = out.newsFeeds.map((f) =>
      typeof f === 'string' ? addressWithoutSecrets(f) : f,
    );
  return out;
}

/** The rows of a table for the export, without the columns that are left out. */
function without(rows: Row[], omit: Record<string, string> | undefined): Row[] {
  if (!omit) return rows;
  return rows.map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => !(k in omit))));
}

const isPhoto = (p: unknown): p is string => typeof p === 'string' && !!p;

/**
 * memory.json and the photos that go with it. [forDrive]: the plain zip uploaded to Google Drive
 * when no backup passphrase is set. It is not encrypted, so it holds what it always held and
 * nothing of where the phone was, the named places, the settings or the messages waiting.
 */
export async function collectExport(
  from: ExportFrom,
  forDrive = false,
): Promise<{ data: Record<string, unknown>; photos: string[] }> {
  const data: Record<string, unknown> = {
    exportedAt: new Date(from.now ?? Date.now()).toISOString(),
  };
  // The zip takes each name once; a photo is often in memory twice (taken, then asked about).
  const photos = new Map<string, string>();
  for (const [table, how] of Object.entries(EXPORTED_TABLES)) {
    if (forDrive && !how.drive) continue;
    const where = table === 'moments' && !from.withScreen ? " WHERE kind != 'screen'" : '';
    const rows = await from.rows(
      `SELECT ${forDrive ? how.drive!.join(', ') : '*'} FROM ${table}${where} ORDER BY ${how.orderBy}`,
    );
    data[how.as] = without(rows, how.omit).map((r) => {
      const out = { ...r };
      if (isPhoto(out.photo_path)) {
        const name = out.photo_path.split('/').pop()!;
        if (!photos.has(name)) photos.set(name, out.photo_path);
        out.photo_path = `photos/${name}`;
      }
      for (const c of ['audio_path', 'thumb_path'])
        if (isPhoto(out[c])) out[c] = exportedPath(out[c] as string, from.filesDir);
      if (table === 'outbox' && typeof out.draft === 'string') out.draft = parsed(out.draft);
      return out;
    });
  }
  if (!forDrive) {
    for (const [key, name] of Object.entries(EXPORTED_KV)) {
      const raw = from.kv(key);
      if (key !== 'settings.v1' && raw != null) data[name] = parsed(raw);
    }
    data.settings = settingsToExport(from.settings);
    if (from.appsNotRead?.length) data.notificationAppsNotRead = from.appsNotRead;
  }
  return { data, photos: [...photos.values()] };
}
