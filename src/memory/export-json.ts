/**
 * The words half of "Export everything": every table and settings entry on the list of what
 * Sidekick keeps (kept-data.ts), as one object for memory.json, written a piece at a time. Pure: the
 * caller gives the database, the settings store and where the app's files are.
 */
import { addressWithoutSecrets, EXPORTED_KV, EXPORTED_TABLES } from './kept-data';

type Row = Record<string, unknown>;

export type ExportFrom = {
  rows: (sql: string, params: (string | number)[]) => Promise<Row[]>;
  kv: (key: string) => string | null | undefined;
  /** The settings in use, defaults included. */
  settings: Record<string, unknown>;
  /** Where each folder of EXPORTED_FOLDERS is on this phone, by its name in the export. */
  folders: Record<string, string>;
  /** The user chose to have screen text in exports. */
  withScreen: boolean;
  /** Apps whose notifications the user told Sidekick not to read. */
  appsNotRead?: string[];
  now?: number;
};

/** Rows read at a time: what is in memory while the export is made, however much there is. */
export const ROWS_AT_ONCE = 500;

/** Where a kept file is in the export: in the folder it is kept in, or under photos. */
export function exportedPath(path: string, folders: Record<string, string>): string {
  for (const [name, dir] of Object.entries(folders))
    if (path.startsWith(`${dir}/`)) return `${name}/${path.slice(dir.length + 1)}`;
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

const isPath = (p: unknown): p is string => typeof p === 'string' && !!p;

/** The place in the table a page starts after, when it is not one of the table's own columns. */
const PAGE = 'page_rowid';

/** A photo that goes into the zip by itself: its name there and where it is. */
export type ExportPhoto = { name: string; path: string };

/**
 * Writes memory.json with [write], a page of rows at a time, and returns the photos that go with it.
 * [forDrive]: the plain zip uploaded to Google Drive when no backup passphrase is set. It is not
 * encrypted, so it holds what it always held and nothing of where the phone was, the named places,
 * the settings or the messages waiting.
 */
export async function writeExport(
  from: ExportFrom,
  write: (text: string) => void,
  forDrive = false,
): Promise<ExportPhoto[]> {
  // A photo is often in memory twice (taken, then asked about) and goes in once; two photos of one
  // name both go in. One in a folder that is exported whole is there, not under photos too.
  const placed = new Map<string, string>();
  const taken = new Set<string>();
  const photos: ExportPhoto[] = [];
  const place = (path: string): string => {
    const had = placed.get(path);
    if (had) return had;
    const base = path.split('/').pop()!;
    let to = forDrive ? `photos/${base}` : exportedPath(path, from.folders);
    if (to.startsWith('photos/')) {
      for (let n = 2; taken.has(to); n++) to = `photos/${n}-${base}`;
      taken.add(to);
      photos.push({ name: to, path });
    }
    placed.set(path, to);
    return to;
  };
  write(`{\n"exportedAt": ${JSON.stringify(new Date(from.now ?? Date.now()).toISOString())}`);
  const entry = (name: string, value: unknown) =>
    write(`,\n${JSON.stringify(name)}: ${JSON.stringify(value)}`);
  for (const [table, how] of Object.entries(EXPORTED_TABLES)) {
    if (forDrive && !how.drive) continue;
    const omit = { ...how.omit, [PAGE]: '' };
    const screen = table === 'moments' && !from.withScreen ? " AND kind != 'screen'" : '';
    write(`,\n${JSON.stringify(how.as)}: [`);
    let after = -1;
    for (let first = true; ; first = false) {
      const rows = await from.rows(
        `SELECT rowid AS ${PAGE}, ${forDrive ? how.drive!.join(', ') : '*'} FROM ${table} WHERE rowid > ?${screen} ORDER BY rowid LIMIT ?`,
        [after, ROWS_AT_ONCE],
      );
      if (!rows.length) break;
      after = Number(rows[rows.length - 1][PAGE]);
      const text = rows.map((r) => {
        const out = Object.fromEntries(Object.entries(r).filter(([k]) => !(k in omit)));
        if (isPath(out.photo_path)) out.photo_path = place(out.photo_path);
        for (const c of ['audio_path', 'thumb_path'])
          if (isPath(out[c])) out[c] = exportedPath(out[c], from.folders);
        if (table === 'outbox' && typeof out.draft === 'string') out.draft = parsed(out.draft);
        return JSON.stringify(out);
      });
      write(`${first ? '\n' : ',\n'}${text.join(',\n')}`);
      if (rows.length < ROWS_AT_ONCE) break;
    }
    write('\n]');
  }
  if (!forDrive) {
    for (const [key, name] of Object.entries(EXPORTED_KV)) {
      const raw = from.kv(key);
      if (key !== 'settings.v1' && raw != null) entry(name, parsed(raw));
    }
    entry('settings', settingsToExport(from.settings));
    if (from.appsNotRead?.length) entry('notificationAppsNotRead', from.appsNotRead);
  }
  write('\n}\n');
  return photos;
}
