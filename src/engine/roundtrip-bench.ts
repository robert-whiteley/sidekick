/**
 * Dev-only, on made-up data (scripts/android-emu.sh flow data_roundtrip): something of every kind the
 * app keeps, with 5,500 small pictures, and a fingerprint of it. The flow exports, backs up, deletes
 * and restores with the real screens, and holds the fingerprint after against the one before.
 */
import { File } from 'expo-file-system';

import SidekickNative from '../../modules/sidekick-native';
import { TABLES } from '@/backup/backup-logic';
import { getDb } from '@/memory/db';
import { syncFollowupNotifications } from './followup-notify';
import { getSettings, updateSettings } from './settings';

/** My rows: from here, so many of each. What the app adds by itself meanwhile comes after them. */
export const FIRST = 900_001;
export const PICTURES = 5_500;
const FEW = 3;

const root = () => SidekickNative.getDeviceInfo().filesDir.replace(/\/+$/, '');

/** Each file says which it is, so a file in another's place is noticed. */
function put(rel: string): string {
  const path = `${root()}/${rel}`;
  const f = new File(`file://${encodeURI(path)}`);
  if (f.exists) f.delete();
  f.create({ intermediates: true });
  f.writeSync(`RT ${rel.split('/').pop()}`);
  return path;
}

/** Changed by the app's own idle work, or by a restore on purpose (search vectors are made again). */
const NOT_COMPARED = new Set([
  'embedded',
  'image_embedded',
  'facts_scanned',
  'followups_scanned',
  'photo_ocr',
  'tries',
  'last_error',
]);

/** FNV-1a, enough to tell two texts apart. */
export function hash(text: string, from = 0x811c9dc5): number {
  let h = from;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

type Row = Record<string, unknown>;

/**
 * One table's fingerprint, a number a column. A path counts as what the file there says, and a
 * message waiting to send as its words: it comes back as a draft.
 */
export function fingerprint(
  rows: Row[],
  read: (path: string) => string | null,
): Record<string, number> {
  const out: Record<string, number> = { rows: rows.length };
  for (const r of rows)
    for (const [k, v] of Object.entries(r)) {
      if (NOT_COMPARED.has(k)) continue;
      let text = v === null ? 'null' : String(v);
      if (v !== null && k.endsWith('_path')) text = read(text) ?? 'no file';
      if (k === 'draft')
        text = JSON.stringify((JSON.parse(text) as { fields?: unknown }).fields ?? null);
      out[k] = hash(`${text}\n`, out[k]);
    }
  return out;
}

export async function makeEverything(): Promise<void> {
  const db = await getDb();
  const now = Date.now();
  const run = (sql: string, params: (string | number | null)[] = []) => db.execute(sql, params);
  await run(
    "INSERT INTO speakers (id, name, centroid, notes) VALUES (?, 'Wren Testperson', '[0.25,0.75]', 'Keeps bees')",
    [FIRST],
  );
  await run(
    "INSERT INTO scenes (id, start_at, end_at, place, lat, lon) VALUES (?, ?, ?, 'Quay', 52.1, -1.2)",
    [FIRST, now - 9_000_000, now],
  );
  await run(
    "INSERT INTO video_sources (id, kind, url, title, ingested_at) VALUES (?, 'link', 'https://video.example/bread', 'Bread', ?)",
    [FIRST, now],
  );
  // photo_ocr 2: their words are read already, so the idle reader leaves these made-up files alone.
  await db.transaction(async (tx) => {
    for (let n = 0; n < PICTURES; n++) {
      const id = FIRST + n;
      const at = now - n * 1000;
      const photo = n < FEW ? put(`data/photos/rt-${n}.jpg`) : null;
      const audio = n < FEW ? put(`data/audio/rt/${n}.opus`) : null;
      await tx.execute(
        "INSERT INTO moments (id, kind, at, text, speaker_id, photo_path, audio_path, photo_ocr, lat, lon, place) VALUES (?, 'frame', ?, ?, ?, ?, ?, 2, 52.1, -1.2, 'Quay')",
        [id, at, `RT a blue kayak ${n}`, n < FEW ? FIRST : null, photo, audio],
      );
      await tx.execute(
        'INSERT INTO frame_meta (moment_id, thumb_path, ocr_text, scene_id) VALUES (?, ?, ?, ?)',
        [id, put(`camera/thumbs/rt-${Math.floor(n / 500)}/${n}.jpg`), `EXIT ${n}`, FIRST],
      );
    }
  });
  await run('INSERT INTO moment_people (moment_id, speaker_id) VALUES (?, ?)', [FIRST, FIRST]);
  await run('INSERT INTO photo_descriptions (moment_id, at) VALUES (?, ?)', [FIRST, now]);
  await run(
    'INSERT INTO video_segments (moment_id, source_id, t_start_ms, t_end_ms) VALUES (?, ?, 0, 9000)',
    [FIRST + 1, FIRST],
  );
  await run("INSERT INTO facts (id, text, status, at) VALUES (?, 'RT likes plums', 'saved', ?)", [
    FIRST,
    now,
  ]);
  await run(
    "INSERT INTO followups (id, kind, title, due_at, status, created_at) VALUES (?, 'reminder', 'RT oil the gate', ?, 'approved', ?)",
    [FIRST, now + 2 * 86_400_000, now],
  );
  await run(
    "INSERT INTO activity (id, at, tool, kind, item, status) VALUES (?, ?, 'alarm', 'alarm', 'RT', 'done')",
    [FIRST, now],
  );
  const draft = {
    id: 'rt-1',
    kind: 'message',
    title: 'Message to Clara Testperson',
    fields: { name: 'Clara Testperson', to: '+447700900414', text: 'RT the boat is mended' },
    integration: 'sms',
    status: 'queued',
    at: now,
    scheduledAt: now + 86_400_000,
  };
  await run('INSERT INTO outbox (id, draft, created_at) VALUES (?, ?, ?)', [
    'rt-1',
    JSON.stringify(draft),
    now,
  ]);
  await run(
    "INSERT INTO named_places (id, name, lat, lon, radius_m, created_at) VALUES (?, 'RT Boathouse', 52.1, -1.2, 80, ?)",
    [FIRST, now],
  );
  await run('INSERT INTO location_track (id, at, lat, lon) VALUES (?, ?, 52.1, -1.2)', [
    FIRST,
    now,
  ]);
  for (const rel of ['camera/stills/rt/1.jpg', 'camera/video/rt/1.mp4', 'edits/rt-1.jpg']) put(rel);
  put('sheets/rt-1.xlsx');
  updateSettings({ wakePhrase: 'hello boat' });
  // The reminder's alarm: "Delete everything" has to take it off the phone too.
  await syncFollowupNotifications();
}

/** What of it is there now, a line a table: hand to [line]. */
export async function fingerprints(line: (table: string, print: object) => void): Promise<void> {
  const db = await getDb();
  const read = (p: string) => SidekickNative.readText(p);
  for (const table of [...TABLES, 'named_places', 'location_track']) {
    const [key, params] =
      table === 'outbox'
        ? ["id = 'rt-1'", []]
        : ['moment_people', 'photo_descriptions', 'frame_meta', 'video_segments'].includes(table)
          ? ['moment_id >= ? AND moment_id < ?', [FIRST, FIRST + PICTURES]]
          : ['id >= ? AND id < ?', [FIRST, FIRST + (table === 'moments' ? PICTURES : 1)]];
    const { rows } = await db.execute(
      `SELECT * FROM ${table} WHERE ${key as string} ORDER BY rowid`,
      params as number[],
    );
    line(table, fingerprint(rows as Row[], read));
  }
  // No row points at these; a backup takes them along by their folder.
  const loose = (rel: string) => hash(read(`${root()}/${rel}`) ?? 'no file');
  line('files', { edit: loose('edits/rt-1.jpg'), sheet: loose('sheets/rt-1.xlsx') });
  line('settings', { wakePhrase: hash(getSettings().wakePhrase) });
}
