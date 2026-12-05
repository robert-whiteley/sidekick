/**
 * The offline encyclopedia on the phone: its optional download (Settings → Online lookup →
 * Offline encyclopedia), searching it, deleting it. The file is opened read-only and is not
 * personal data, so it lives with the models and is not encrypted. See encyclopedia-logic.ts.
 */
import { type DB, open } from '@op-engineering/op-sqlite';

import SidekickNative from '../../modules/sidekick-native';
import { downloadFile, isDownloaded, modelPath, wifiOnlyDownloads } from '@/engine/downloads';
import { errorLabel } from '@/engine/log';
import { ENCYCLOPEDIA_FILE } from '@/engine/models';
import { modelsDir } from '@/engine/paths';

import {
  type Entry,
  entrySources,
  matchQuery,
  OFFLINE_RESULTS,
  SEARCH_SQL,
} from './encyclopedia-logic';
import type { WebSource } from './lookup-logic';

export const encyclopediaReady = () => isDownloaded(ENCYCLOPEDIA_FILE);

let db: DB | null = null;
let snapshot = '';

function opened(): DB {
  if (db) return db;
  db = open({ name: ENCYCLOPEDIA_FILE.name, location: modelsDir() });
  try {
    const r = db.executeSync("SELECT value FROM about WHERE key = 'snapshot'");
    snapshot = String(r.rows[0]?.value ?? '');
  } catch {
    snapshot = '';
  }
  return db;
}

/** The day the copy was made (YYYYMMDD), once it has been opened. */
export const encyclopediaSnapshot = () => snapshot;

/** The entries that best match [words], as sources; none when the copy is not on the phone. */
export async function searchEncyclopedia(words: string): Promise<WebSource[]> {
  const match = matchQuery(words);
  if (!match || !encyclopediaReady()) return [];
  const t0 = Date.now();
  try {
    const r = await opened().execute(SEARCH_SQL, [match, OFFLINE_RESULTS]);
    const entries = r.rows.map((x) => ({ title: String(x.title), text: String(x.text) }) as Entry);
    console.log(`[encyclopedia] ${entries.length} entries in ${Date.now() - t0} ms`);
    return entrySources(entries);
  } catch (e) {
    console.log(`[encyclopedia] search failed: ${errorLabel(e)}`);
    return [];
  }
}

export type EncyclopediaDownload = {
  text: string;
  fraction: number;
  error?: string;
  busy: boolean;
};
let dl: EncyclopediaDownload = { text: '', fraction: 0, busy: false };
const listeners = new Set<(d: EncyclopediaDownload) => void>();
const setDl = (d: EncyclopediaDownload) => {
  dl = d;
  listeners.forEach((l) => l(d));
};

/** The download's state, for the settings screen (it carries on if the screen is left). */
export const encyclopediaDownload = () => dl;
export function onEncyclopediaDownload(l: (d: EncyclopediaDownload) => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

export async function downloadEncyclopedia(): Promise<void> {
  if (dl.busy) return;
  setDl({ text: 'Starting…', fraction: 0, busy: true });
  try {
    await downloadFile(
      ENCYCLOPEDIA_FILE,
      (text, fraction, waiting) =>
        setDl({ text: waiting ? `${text} · waiting for Wi-Fi` : text, fraction, busy: true }),
      wifiOnlyDownloads(),
    );
    setDl({ text: '', fraction: 1, busy: false });
  } catch (e) {
    setDl({
      text: '',
      fraction: 0,
      busy: false,
      error: e instanceof Error ? e.message : String(e),
    });
  }
}

export function deleteEncyclopedia(): void {
  try {
    db?.close();
  } catch {}
  db = null;
  SidekickNative.deleteFile(modelPath(ENCYCLOPEDIA_FILE));
}
