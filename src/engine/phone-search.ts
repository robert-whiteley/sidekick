/**
 * The find_on_phone tool: finds a photo or file the user allowed (Settings → Phone search) and
 * answers from it. "Find my latest invoice from Acme and tell me the cost": the files and photos
 * that match by meaning and by words are listed (newest first when the newest is wanted), the
 * model picks the one the request means, then answers from its whole text (the amounts in it
 * are listed exactly). The found photo is shown in the chat; Open shows the original.
 */
import { Platform } from 'react-native';

import SidekickNative from '../../modules/sidekick-native';
import { askWithCloserLooks } from './closer-look';
import { getSettings, updateSettings } from './settings';
import { askLlm } from './llm';
import { SYSTEM_PROMPT } from './prompts';
import { getDb, vecParam } from '@/memory/db';
import { detailCopy, queryVector, readRecentNow, searchPhotos, shownCopy } from '@/memory/gallery';
import { embedPending } from '@/memory/store';
import { PICK_START, pickFiles } from '@/memory/sources';
import {
  answerManyPrompt,
  answerPrompt,
  fileKeyOf,
  fileBody,
  fileUriOf,
  type Found,
  inRange,
  orderFound,
  parsePick,
  parsePicks,
  PICK_SYSTEM,
  pickPrompt,
  splitFileText,
} from '@/memory/gallery-logic';
import { ftsQuery, fuseRankings } from '@/memory/search-logic';
import { errorLabel } from './log';
import { rememberFound } from './found-item';
import { fromLibrary } from './file-actions';

export type FindRequest = {
  what: string;
  type: 'photo' | 'file' | 'any';
  newest: boolean;
  /** The request is about several files at once (compare, add up): all that match are read. */
  several?: boolean;
  from?: number;
  to?: number;
};

export type FindResult = {
  text: string;
  ms: number;
  /** The found photo's chat copy. */
  photoPath?: string;
  link?: { label: string; href: string; open?: string };
};

const SETTINGS = '/settings/phone-search';

/** Whether anything is allowed for phone search at all. */
export function phoneSearchOn(): boolean {
  const s = getSettings();
  return s.sourceGallery || (s.sourceFolders && (s.folderUris.length > 0 || s.fileUris.length > 0));
}

/** Picked files whose passages match [query], best first, one entry per file. */
async function searchFiles(
  query: string,
  queryVec: number[] | null,
  opts: { from?: number; to?: number; k: number },
): Promise<Found[]> {
  const d = await getDb();
  const lists: number[][] = [];
  if (queryVec) {
    // Files are a small part of memory: a wide search, then only file passages.
    const r = await d.execute(
      `SELECT v.id AS id FROM (SELECT id, distance FROM moments_vec WHERE embedding MATCH ? AND k = 400) v
       JOIN moments m ON m.id = v.id WHERE m.kind = 'file' ORDER BY v.distance`,
      [vecParam(queryVec)],
    );
    lists.push(r.rows.map((x) => x.id as number));
  }
  const fq = ftsQuery(query);
  if (fq) {
    const r = await d.execute(
      `SELECT f.rowid AS id FROM moments_fts f JOIN moments m ON m.id = f.rowid
       WHERE moments_fts MATCH ? AND m.kind = 'file' ORDER BY rank LIMIT 200`,
      [fq],
    );
    lists.push(r.rows.map((x) => x.id as number));
  }
  const ids = fuseRankings(lists);
  if (!ids.length) return [];
  const r = await d.execute(
    `SELECT id, at, text, source_key FROM moments WHERE id IN (${ids.map(() => '?').join(',')})`,
    ids,
  );
  const byId = new Map(r.rows.map((x) => [x.id as number, x]));
  const out: Found[] = [];
  const seen = new Set<string>();
  for (const id of ids) {
    const x = byId.get(id);
    const fileKey = x ? fileKeyOf((x.source_key as string | null) ?? '') : null;
    if (!x || !fileKey || seen.has(fileKey)) continue;
    seen.add(fileKey);
    const { path, body } = splitFileText(x.text as string);
    out.push({
      kind: 'file',
      ref: fileUriOf(fileKey),
      title: path || 'a file',
      at: x.at as number,
      excerpt: body,
      fileKey,
    });
  }
  return inRange(out, opts.from, opts.to).slice(0, opts.k);
}

/** Every passage of one file, for the answer. */
async function wholeFile(fileKey: string): Promise<string> {
  const d = await getDb();
  const r = await d.execute(
    'SELECT text, source_key FROM moments WHERE source_key IS NOT NULL AND substr(source_key, 1, ?) = ?',
    [fileKey.length, fileKey],
  );
  return fileBody(
    r.rows.map((x) => ({
      n: Number(String(x.source_key).slice(fileKey.length)) || 0,
      text: x.text as string,
    })),
  );
}

const ask = async (prompt: string, system: string, maxTokens: number) =>
  (await askLlm(prompt, null, () => {}, { system, maxTokens, scratch: true })).text;

/** Runs one phone search and writes the answer (streamed to [onText]). */
export async function findOnPhone(
  question: string,
  req: FindRequest,
  onText: (full: string) => void,
  status: (line: string) => void,
): Promise<FindResult> {
  const t0 = Date.now();
  const say = (text: string, link?: FindResult['link']): FindResult => {
    onText(text);
    return { text, ms: Date.now() - t0, link };
  };
  // Off: not a dead end. For a file, the phone's own picker opens now (what is picked is the
  // permission) and the search goes on with it; photos need their own setting.
  if (!phoneSearchOn() && req.type !== 'photo') {
    status('Choose the files I may search…');
    const before = getSettings();
    updateSettings({ sourceFolders: true });
    const n = await pickFiles(PICK_START.downloads);
    if (n === 0 && !phoneSearchOn()) updateSettings({ sourceFolders: before.sourceFolders });
  }
  if (!phoneSearchOn())
    return say(
      'Phone search is off. Choose which photos and folders I may search, then ask again.',
      {
        label: 'Open Phone search',
        href: SETTINGS,
      },
    );
  status('Searching your phone…');
  const what = req.what.trim() || question;
  const range = { from: req.from, to: req.to };
  // New since the last idle tick: today's photos are listed and read now (a few seconds at most),
  // and file passages still waiting for a vector get one (~0.3 s each), so nothing recent is missed.
  if (req.type !== 'file')
    await readRecentNow({
      ...range,
      onProgress: (n) => status(`Reading ${n === 1 ? 'a new photo' : `${n} new photos`}…`),
    }).catch((e) => console.log(`[phone-search] recent photos: ${errorLabel(e)}`));
  if (req.type !== 'photo')
    await embedPending(16, { photos: false }).catch((e) =>
      console.log(`[phone-search] file vectors: ${errorLabel(e)}`),
    );
  const queryVec = await queryVector(what);
  // Only what the user allowed is in the index: photos (library or picked folders) and files.
  const k = 8;
  const [photos, firstFiles] = await Promise.all([
    req.type !== 'file'
      ? searchPhotos(what, { ...range, k, queryVec }).catch(() => [])
      : Promise.resolve([]),
    req.type !== 'photo'
      ? searchFiles(what, queryVec, { ...range, k }).catch(() => [])
      : Promise.resolve([]),
  ]);
  // A date in the request ("my invoice from November") is often the one inside the file, not the
  // day it was saved (the file's own date): nothing in that range, so the files are searched
  // again without it (emulator h2h F07: 0 files with a November range, 2 without).
  const files =
    !firstFiles.length && req.type !== 'photo' && (range.from || range.to)
      ? await searchFiles(what, queryVec, { k }).catch(() => [])
      : firstFiles;
  const photoFound: Found[] = photos.map((p) => ({
    kind: 'photo',
    ref: p.key,
    title: p.name,
    at: p.at,
    place: p.place,
    excerpt: p.text,
  }));
  // Both lists are best first: interleave so neither crowds the other out.
  const mixed: Found[] = [];
  for (let i = 0; i < Math.max(photoFound.length, files.length); i++) {
    if (files[i]) mixed.push(files[i]);
    if (photoFound[i]) mixed.push(photoFound[i]);
  }
  const found = orderFound(mixed, req.newest, k);
  console.log(`[phone-search] ${photos.length} photos, ${files.length} files`);
  if (!found.length)
    return say("I couldn't find that on your phone. It may not be in what I'm allowed to search.", {
      label: 'Open Phone search',
      href: SETTINGS,
    });
  let i = 0;
  let several: number[] = [];
  if (found.length > 1) {
    status('Choosing…');
    const reply = await ask(pickPrompt(question, found, req.newest), PICK_SYSTEM, 12);
    several = parsePicks(reply, found.length).filter((k) => found[k].kind === 'file');
    // The model said the request is about several files, but named one: every file found is read.
    if (req.several && several.length < 2) {
      const all = found.flatMap((f, k) => (f.kind === 'file' ? [k] : [])).slice(0, 4);
      if (all.length > 1) several = all;
    }
    i = parsePick(reply, found.length);
    if (i < 0) return say("I couldn't find that on your phone.");
  }
  // A request about several files (which invoice is bigger): each one's text, one answer.
  if (several.length > 1) {
    status('Reading the files…');
    const files = await Promise.all(
      several.map(async (k) => ({
        f: found[k],
        body: found[k].fileKey ? await wholeFile(found[k].fileKey!) : found[k].excerpt,
      })),
    );
    const { text } = await askLlm(answerManyPrompt(question, files), null, onText, {
      system: SYSTEM_PROMPT,
      maxTokens: 200,
      scratch: true,
    });
    return { text, ms: Date.now() - t0 };
  }
  const f = found[i];
  status(f.kind === 'photo' ? 'Reading the photo…' : 'Reading the file…');
  const photoPath = f.kind === 'photo' ? ((await shownCopy(f.ref)) ?? undefined) : undefined;
  if (f.kind === 'photo' && !photoPath) return say('That photo is no longer on your phone.');
  const body = f.kind === 'file' && f.fileKey ? await wholeFile(f.fileKey) : f.excerpt;
  // Little text read from the photo: the model looks at the photo itself.
  const image = f.kind === 'photo' && body.trim().length < 40 ? (photoPath ?? null) : null;
  const askAbout = (prompt: string, pictures: string[], shown: (full: string) => void) =>
    askLlm(prompt, pictures[0] ?? null, shown, {
      system: SYSTEM_PROMPT,
      maxTokens: 200,
      scratch: true,
      ...(pictures.length > 1 ? { images: pictures.slice(1) } : {}),
    });
  let text: string;
  if (image) {
    // The model may ask for closer looks: cut from a large copy of the original, not the chat's.
    const detail = await detailCopy(f.ref);
    try {
      ({ text } = await askWithCloserLooks({
        image: detail ?? image,
        prompt: answerPrompt(question, f, body),
        question: `Question: ${question}`,
        ask: askAbout,
        onText,
        onStatus: status,
      }));
    } finally {
      if (detail) SidekickNative.deleteFile(detail);
    }
  } else ({ text } = await askAbout(answerPrompt(question, f, body), [], onText));
  // Kept for a follow-on request about it ("share it", "delete that one": file-actions.ts).
  rememberFound({
    kind: f.kind,
    ref: f.ref,
    name: f.title.split('/').pop() || f.title,
    library: f.kind === 'photo' && (await fromLibrary(f.ref)),
    at: Date.now(),
  });
  // Android opens the original in the phone's own app; the iPhone shows the photo in the chat.
  const open =
    Platform.OS === 'android'
      ? {
          label: f.kind === 'photo' ? 'Open the photo' : 'Open the file',
          href: SETTINGS,
          open: f.ref,
        }
      : undefined;
  return { text, ms: Date.now() - t0, photoPath, link: open };
}

/**
 * The photos a compound request works on (agent-logic.ts): every indexed photo that matches
 * [req] in its time span, newest first, a few of them, each with a copy the chat can show and
 * attach. The model reads each one next (an "ask" step over the list), so which of them are
 * really of the thing is its call, not the search's. Phone search must be on.
 */
export async function findPhotoList(
  req: FindRequest,
  status: (line: string) => void,
  limit = 6,
): Promise<{ text: string; photos: { path: string; name: string; at: number; text: string }[] }> {
  if (!phoneSearchOn()) return { text: 'Phone search is off.', photos: [] };
  status('Searching your phone…');
  const range = { from: req.from, to: req.to };
  await readRecentNow({ ...range, onProgress: () => {} }).catch(() => undefined);
  const queryVec = await queryVector(req.what);
  const hits = await searchPhotos(req.what, { ...range, k: limit, queryVec }).catch(() => []);
  const photos: { path: string; name: string; at: number; text: string }[] = [];
  for (const h of [...hits].sort((a, b) => b.at - a.at)) {
    const path = await shownCopy(h.key).catch(() => null);
    if (path) photos.push({ path, name: h.name, at: h.at, text: h.text });
  }
  return {
    text: photos.length
      ? `Found ${photos.length} photo${photos.length === 1 ? '' : 's'}: ${photos.map((p) => p.name).join(', ')}.`
      : "I couldn't find any photos for that.",
    photos,
  };
}
