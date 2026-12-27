import { open, type DB } from '@op-engineering/op-sqlite';

import type { WebSource } from '@/web/lookup-logic';
import SidekickNative from '../../modules/sidekick-native';
import {
  connection,
  DownloadCancelled,
  downloadFile,
  isDownloaded,
  modelPath,
  wifiOnlyDownloads,
} from './downloads';
import {
  articleSource,
  type ArticleRow,
  DEFAULT_VOYAGE_BASE,
  DEFAULT_WIKI_BASE,
  DEFAULT_WIKT_BASE,
  dictionaryKey,
  entrySource,
  ftsTerms,
  isLookupPack,
  KNOWLEDGE_PACKS,
  type KnowledgePack,
  packById,
  type PackId,
  rankAcross,
  rareTerms,
  inPack,
} from './knowledge-packs-logic';
import {
  type Found,
  type PlaceRow,
  placesReply,
  RADII_M,
  rankPlaces,
  searchBox,
} from './places-logic';
import type { LatLon } from './place-logic';
import { errorLabel } from './log';
import { modelsDir } from './paths';
import { guardDownload, StorageFullError } from './storage-guard';

/**
 * The optional offline knowledge packs: what is on the phone, downloading and deleting a pack
 * (Settings → Assistant → Offline knowledge), and reading them for the lookup (web/lookup.ts).
 * The only network use is the pack's own download, through downloads.ts like every model file
 * (sha-256 checked, Wi-Fi unless the owner allows mobile data); reading never leaves the phone.
 */

export type PackPhase = 'idle' | 'downloading' | 'installed';
export type PackStatus = {
  pack: KnowledgePack;
  phase: PackPhase;
  fraction: number;
  waiting: boolean;
  /** Why the last download did not finish ("Not enough free space"), or null. */
  problem: string | null;
};

type Live = { fraction: number; waiting: boolean; cancel: boolean };
const live = new Map<PackId, Live>();
const problems = new Map<PackId, string | null>();
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((l) => l());

/** The screen: called whenever a pack's state changes. */
export function onKnowledgePacks(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** True when the pack's file is on the phone (and carries a real hash: the release is pinned). */
export function isPackInstalled(p: KnowledgePack): boolean {
  try {
    return isDownloaded(p.file);
  } catch {
    return false;
  }
}

export function packStatus(p: KnowledgePack): PackStatus {
  const l = live.get(p.id);
  return {
    pack: p,
    phase: l ? 'downloading' : isPackInstalled(p) ? 'installed' : 'idle',
    fraction: l?.fraction ?? 0,
    waiting: l?.waiting ?? false,
    problem: problems.get(p.id) ?? null,
  };
}

export const packStatuses = () => KNOWLEDGE_PACKS.map(packStatus);

export const dictionaryInstalled = () => {
  const d = packById('dictionary');
  return !!d && isPackInstalled(d);
};

/** Any text pack on the phone (not places): the lookup can answer without the internet. */
export const anyPackInstalled = () =>
  KNOWLEDGE_PACKS.some((p) => isLookupPack(p) && isPackInstalled(p));

/** Any places pack on the phone: "cafes near me" can be answered with no signal. */
export const encyclopediaInstalled = () =>
  KNOWLEDGE_PACKS.some((p) => p.kind === 'wikipedia' && isPackInstalled(p));

export const placesInstalled = () =>
  KNOWLEDGE_PACKS.some((p) => p.kind === 'places' && isPackInstalled(p));

export type StartResult = 'started' | 'needs-wifi' | 'installed' | 'unknown';

/**
 * Downloads a pack. On mobile data without the owner's yes it does not start ('needs-wifi': the
 * page asks, then calls again with mobileOk). Returns once the download is under way; its end
 * is reported through onKnowledgePacks.
 */
export async function startPack(id: string, mobileOk = false): Promise<StartResult> {
  const p = packById(id);
  if (!p) return 'unknown';
  if (isPackInstalled(p)) return 'installed';
  if (live.has(p.id)) return 'started';
  const net = await connection();
  const wifiOnly = mobileOk ? false : wifiOnlyDownloads();
  if (wifiOnly && !net.wifi) return 'needs-wifi';
  problems.set(p.id, null);
  try {
    guardDownload(p.file.bytes);
  } catch (e) {
    problems.set(
      p.id,
      e instanceof StorageFullError ? 'Not enough free space.' : 'Could not start.',
    );
    changed();
    return 'started';
  }
  const state: Live = { fraction: 0, waiting: false, cancel: false };
  live.set(p.id, state);
  changed();
  void downloadFile(
    p.file,
    (_t, fraction, waiting) => {
      state.fraction = fraction;
      state.waiting = !!waiting;
      changed();
    },
    wifiOnly,
    () => state.cancel,
  )
    .then(() => console.log(`[packs] ${p.id} downloaded`))
    .catch((e) => {
      if (!(e instanceof DownloadCancelled)) {
        console.log(`[packs] ${p.id} download failed: ${errorLabel(e)}`);
        problems.set(p.id, 'The download did not finish. Try again on Wi-Fi.');
      }
    })
    .finally(() => {
      live.delete(p.id);
      changed();
    });
  return 'started';
}

export function cancelPack(id: string) {
  const l = live.get(id as PackId);
  if (l) l.cancel = true;
}

/**
 * The full-text query of [terms] on a pack: the terms found in most of its pages left out (a
 * count in the pack, see rareTerms), the rest joined with OR. Null with no terms.
 */
function packQuery(db: DB, table: string, terms: string[]): string | null {
  if (!terms.length) return null;
  let use = terms;
  if (terms.length > 1) {
    try {
      const total = Number(db.executeSync(`SELECT max(id) AS n FROM ${table}`).rows?.[0]?.n ?? 0);
      const counts = terms.map((t) =>
        Number(
          db.executeSync('SELECT count(*) AS n FROM find WHERE find MATCH ?', [t]).rows?.[0]?.n ??
            0,
        ),
      );
      use = rareTerms(terms, counts, total);
    } catch {
      use = terms;
    }
  }
  return use.join(' OR ');
}

const dbs = new Map<PackId, { db: DB; wikiBase: string; cjk: boolean }>();

function closeDb(id: PackId) {
  try {
    dbs.get(id)?.db.close();
  } catch {
    // already closed
  }
  dbs.delete(id);
}

export function deletePack(id: string): boolean {
  const p = packById(id);
  if (!p) return false;
  closeDb(p.id);
  try {
    SidekickNative.deleteFile(`${modelsDir()}/${p.db}`);
    SidekickNative.deleteFile(`${modelsDir()}/${p.db}-journal`);
    SidekickNative.deleteFile(modelPath(p.file));
    SidekickNative.deleteFile(`${modelPath(p.file)}.part`);
  } catch (e) {
    console.log(`[packs] delete failed: ${errorLabel(e)}`);
    return false;
  }
  changed();
  return true;
}

/** The bytes the installed packs take once unpacked, from the sizes they were published at. */
export const packsBytes = () =>
  KNOWLEDGE_PACKS.filter(isPackInstalled).reduce((n, p) => n + p.installedBytes, 0);

function openPack(p: KnowledgePack): { db: DB; wikiBase: string; cjk: boolean } | null {
  const have = dbs.get(p.id);
  if (have) return have;
  if (!isPackInstalled(p)) return null;
  try {
    const db = open({ name: p.db, location: modelsDir() });
    const about = (key: string) =>
      db.executeSync('SELECT value FROM about WHERE key = ?', [key]).rows?.[0]?.value;
    const base = about('base_url');
    const entry = {
      db,
      wikiBase: typeof base === 'string' ? base : '',
      cjk: about('cjk') === '1',
    };
    dbs.set(p.id, entry);
    return entry;
  } catch (e) {
    console.log(`[packs] ${p.id} could not be opened: ${errorLabel(e)}`);
    return null;
  }
}

/**
 * What the installed packs know about a search: the dictionary's entry for [word] (the model said
 * the question asks about one word) and the best Wikipedia openings for the words. Reads only
 * the phone's own files. Empty when no pack is installed or nothing matches.
 */
export async function searchPacks(words: string, word?: string): Promise<WebSource[]> {
  const out: WebSource[] = [];
  try {
    const dict = packById('dictionary');
    const key = word ? dictionaryKey(word) : null;
    const d = dict && key ? openPack(dict) : null;
    if (dict && d && key) {
      const r = d.db.executeSync('SELECT word, text FROM entry WHERE lower = ? LIMIT 1', [key]);
      const row = r.rows?.[0];
      if (row && typeof row.text === 'string')
        out.push(entrySource(dict, d.wikiBase || DEFAULT_WIKT_BASE, String(row.word), row.text));
    }
    // Wikipedia (every language installed) and Wikivoyage: each pack's best rows, then the best
    // of all of them.
    const found: { pack: KnowledgePack; base: string; row: ArticleRow }[] = [];
    for (const pack of KNOWLEDGE_PACKS) {
      if (pack.kind !== 'wikipedia' && pack.kind !== 'wikivoyage') continue;
      const w = isPackInstalled(pack) ? openPack(pack) : null;
      const q = w ? packQuery(w.db, 'article', ftsTerms(words, w.cjk)) : null;
      if (!w || !q) continue;
      const r = w.db.executeSync(
        'SELECT a.title AS title, a.text AS text, a.views AS views, bm25(find, 10, 1) AS rank ' +
          'FROM find JOIN article a ON a.id = find.rowid WHERE find MATCH ? ORDER BY rank LIMIT 8',
        [q],
      );
      const base =
        w.wikiBase || (pack.kind === 'wikivoyage' ? DEFAULT_VOYAGE_BASE : DEFAULT_WIKI_BASE);
      for (const x of r.rows ?? [])
        found.push({
          pack,
          base,
          row: {
            title: String(x.title),
            text: String(x.text),
            views: Number(x.views ?? 0),
            rank: Number(x.rank ?? 0),
          },
        });
    }
    for (const f of rankAcross(found, 4)) out.push(articleSource(f.pack, f.base, f.row));
  } catch (e) {
    console.log(`[packs] search failed: ${errorLabel(e)}`);
  }
  // Counts only, never the words.
  console.log(`[packs] ${out.length} sources from the packs`);
  return out;
}

/**
 * Whether an installed Wikipedia pack has an article on a person called [name] (inPack). Reads
 * only the phone's own files; false when none can be read.
 */
export function inEncyclopedia(name: string): boolean {
  for (const pack of KNOWLEDGE_PACKS) {
    if (pack.kind !== 'wikipedia' || !isPackInstalled(pack)) continue;
    const w = openPack(pack);
    if (!w) continue;
    try {
      const rows = (sql: string, args: (string | number)[]) =>
        (w.db.executeSync(sql, args).rows ?? []) as Record<string, unknown>[];
      if (inPack(rows, name, w.cjk)) return true;
    } catch (e) {
      console.log(`[packs] name lookup failed: ${errorLabel(e)}`);
    }
  }
  return false;
}

/**
 * The places of the installed places packs that match [words] near [at] (or anywhere in the
 * country when there is no position), best first. The nearest ring of 2, 8 and 30 km that holds
 * enough matches is used. Reads only the phone's own files.
 */
export function searchPlaces(words: string, at: LatLon | null): Found[] {
  const terms = ftsTerms(words);
  if (!terms.length) return [];
  const rows: PlaceRow[] = [];
  try {
    for (const pack of KNOWLEDGE_PACKS) {
      if (pack.kind !== 'places' || !isPackInstalled(pack)) continue;
      const p = openPack(pack);
      const q = p ? packQuery(p.db, 'place', terms) : null;
      if (!p || !q) continue;
      for (const radius of at ? RADII_M : [0]) {
        const box = at ? searchBox(at, radius) : null;
        const r = p.db.executeSync(
          'SELECT p.name AS name, p.kind AS kind, p.lat AS lat, p.lon AS lon, p.addr AS addr, p.phone AS phone, p.web AS web, ' +
            'bm25(find, 10, 1) AS rank FROM find JOIN place p ON p.id = find.rowid WHERE find MATCH ?' +
            (box ? ' AND p.lat BETWEEN ? AND ? AND p.lon BETWEEN ? AND ?' : '') +
            ' ORDER BY rank LIMIT 300',
          box ? [q, box.minLat, box.maxLat, box.minLon, box.maxLon] : [q],
        );
        const got = (r.rows ?? []).map((x) => ({
          name: String(x.name),
          kind: String(x.kind),
          lat: Number(x.lat),
          lon: Number(x.lon),
          addr: String(x.addr ?? ''),
          phone: String(x.phone ?? ''),
          web: String(x.web ?? ''),
          rank: Number(x.rank ?? 0),
        }));
        // Enough here: a wider ring is only for when this one is nearly empty.
        const last = !at || radius === RADII_M[RADII_M.length - 1];
        if (got.length >= 3 || last) {
          rows.push(...got);
          break;
        }
      }
    }
  } catch (e) {
    console.log(`[packs] places search failed: ${errorLabel(e)}`);
    return [];
  }
  const best = rankPlaces(rows, at);
  // Counts only, never the words or the position.
  console.log(`[packs] ${best.length} places from the packs`);
  return best;
}

/** The reply to a places search near the phone's last position; null when nothing is found. */
export function placesAnswer(words: string, at: LatLon | null): string | null {
  return placesReply(searchPlaces(words, at), at);
}
