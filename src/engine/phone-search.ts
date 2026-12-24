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
import { parseWanted, searchGate, WANTED_SYSTEM, WANTED_TOKENS, wantedPrompt } from './find-wanted';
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
import { robustZ, Z_SURE } from '@/memory/fusion-logic';
import { ftsQuery, fuseRankings } from '@/memory/search-logic';
import { parseTimeRange } from '@/memory/time-range';
import {
  leadText,
  CHECK_SYSTEM,
  checkPrompt,
  isYes,
  PLAN_SYSTEM,
  searchWithRetry,
  windowWords,
  type SearchFn,
} from '@/memory/widen-logic';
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

const PHOTOS_OFF = 'Photo search is off. Turn it on in Phone search, then ask again.';

/** What phone search may look through: photos (the gallery, or those in a picked folder), and files. */
function searchOn(): { photos: boolean; files: boolean } {
  const s = getSettings();
  const folders = s.sourceFolders && s.folderUris.length > 0;
  return {
    photos: s.sourceGallery || folders,
    files: folders || (s.sourceFolders && s.fileUris.length > 0),
  };
}

/** Whether anything is allowed for phone search at all. */
export function phoneSearchOn(): boolean {
  const on = searchOn();
  return on.photos || on.files;
}

/** Picked files whose passages match [query], best first, one entry per file. */
async function searchFiles(
  query: string,
  queryVec: number[] | null,
  opts: { from?: number; to?: number; k: number },
): Promise<Found[]> {
  const d = await getDb();
  const lists: number[][] = [];
  // The passages that really match: words found in them, and those the vector puts far above
  // the others (fusion-logic.ts robustZ); the rest are only the nearest.
  const sure = new Set<number>();
  if (queryVec) {
    // Files are a small part of memory: a wide search, then only file passages.
    const r = await d.execute(
      `SELECT v.id AS id, v.distance AS distance FROM (SELECT id, distance FROM moments_vec WHERE embedding MATCH ? AND k = 400) v
       JOIN moments m ON m.id = v.id WHERE m.kind = 'file' ORDER BY v.distance`,
      [vecParam(queryVec)],
    );
    lists.push(r.rows.map((x) => x.id as number));
    const z = robustZ(r.rows.map((x) => -(x.distance as number)));
    r.rows.forEach((x, i) => z[i] >= Z_SURE && sure.add(x.id as number));
  }
  const fq = ftsQuery(query);
  if (fq) {
    const r = await d.execute(
      `SELECT f.rowid AS id FROM moments_fts f JOIN moments m ON m.id = f.rowid
       WHERE moments_fts MATCH ? AND m.kind = 'file' ORDER BY rank LIMIT 200`,
      [fq],
    );
    lists.push(r.rows.map((x) => x.id as number));
    for (const x of r.rows) sure.add(x.id as number);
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
      weak: !sure.has(id),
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
  // Off for what is wanted: not a dead end. For a file, the phone's own picker opens now (what is
  // picked is the permission) and the search goes on with it. For anything else it never opens
  // (find-wanted.ts): photos need their own setting.
  const on = searchOn();
  if (!on.photos) {
    const wanted =
      req.type === 'photo'
        ? 'photo'
        : parseWanted(
            await ask(wantedPrompt(question), WANTED_SYSTEM, WANTED_TOKENS).catch(() => ''),
          );
    const gate = searchGate(wanted, on);
    if (gate !== 'search') console.log(`[phone-search] off for this: ${wanted} > ${gate}`);
    if (gate === 'photos off')
      return say(PHOTOS_OFF, { label: 'Open Phone search', href: SETTINGS });
    if (gate === 'pick') {
      status('Choose the files I may search…');
      const before = getSettings();
      updateSettings({ sourceFolders: true });
      const n = await pickFiles(PICK_START.downloads);
      if (n === 0 && !phoneSearchOn()) updateSettings({ sourceFolders: before.sourceFolders });
    }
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
  const nowMs = Date.now();
  const toFound = (p: Awaited<ReturnType<typeof searchPhotos>>[number]): Found => ({
    kind: 'photo',
    ref: p.key,
    title: p.name,
    at: p.at,
    place: p.place,
    excerpt: p.text,
    weak: p.weak,
  });
  // A search for each kind. The query's vector is made once and kept for the first try; another
  // way to say it (the model's choice) gets its own.
  const vecFor = async (q: string) => (q === what ? queryVec : await queryVector(q));
  const photoSearch: SearchFn<Found> = async (q, w) => {
    const hits = await searchPhotos(q, { from: w?.from, to: w?.to, k, queryVec: await vecFor(q) });
    return { items: hits.map(toFound), strong: hits.some((h) => !h.weak) };
  };
  const fileSearch: SearchFn<Found> = async (q, w) => {
    const hits = await searchFiles(q, await vecFor(q), { from: w?.from, to: w?.to, k });
    return { items: hits, strong: hits.some((h) => !h.weak) };
  };
  // Both lists are best first: interleave so neither crowds the other out.
  const bothSearch: SearchFn<Found> = async (q, w, ctx) => {
    const [p, f] = await Promise.all([photoSearch(q, w, ctx), fileSearch(q, w, ctx)]);
    const mixed: Found[] = [];
    for (let n = 0; n < Math.max(p.items.length, f.items.length); n++) {
      if (f.items[n]) mixed.push(f.items[n]);
      if (p.items[n]) mixed.push(p.items[n]);
    }
    return { items: mixed, strong: p.strong || f.strong };
  };
  // A time in the request ("my invoice from November") is often the one inside the file, not the
  // day it was saved: nothing in that range, so the search goes wider (a week, a month,
  // everything), then the model chooses another way to say it or the other kind (widen-logic.ts).
  const win =
    range.from != null || range.to != null
      ? { from: range.from ?? 0, to: range.to ?? nowMs + 1 }
      : null;
  const outcome = await searchWithRetry<Found>({
    question,
    query: what,
    win,
    now: nowMs,
    first: req.type === 'file' ? 'files' : 'gallery',
    sources:
      req.type === 'any'
        ? { gallery: bothSearch }
        : req.type === 'file'
          ? { files: fileSearch, gallery: photoSearch }
          : { gallery: photoSearch, files: fileSearch },
    plan: (prompt) => ask(prompt, PLAN_SYSTEM, 32),
    // A match from other words is read by the model against the request before it is shown.
    verify: async (f, _source, word) =>
      isYes(
        await ask(
          checkPrompt(what, `${f.title}. ${(f.excerpt ?? '').slice(0, 240)}`),
          CHECK_SYSTEM,
          3,
        ),
      ),
  });
  const found = orderFound(outcome.items, req.newest, k);
  console.log(
    `[phone-search] ${found.length} found, strong=${outcome.strong ? 'yes' : 'no'}, tried ${outcome.tried.length}, ${Math.round(outcome.calls)} model calls`,
  );
  if (!found.length)
    return say(
      `I couldn't find that on your phone${outcome.tried.length > 1 ? ', even looking further back and trying other words' : ''}. It may not be in what I'm allowed to search.`,
      {
        label: 'Open Phone search',
        href: SETTINGS,
      },
    );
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
  // What was widened to find it, said first in a few words (written by code, not the model).
  const lead = outcome.how
    ? `${leadText({ asked: windowWords(win, nowMs) ?? parseTimeRange(question, new Date(nowMs))?.label ?? null, how: outcome.how, at: f.at, now: nowMs })}\n\n`
    : '';
  const emit = (full: string) => onText(lead + full);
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
        onText: emit,
        onStatus: status,
      }));
    } finally {
      if (detail) SidekickNative.deleteFile(detail);
    }
  } else ({ text } = await askAbout(answerPrompt(question, f, body), [], emit));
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
  return { text: lead + text, ms: Date.now() - t0, photoPath, link: open };
}

/**
 * The photos a compound request works on (agent-logic.ts): every indexed photo that matches
 * [req] in its time span, newest first, a few of them, each with a copy the chat can show and
 * attach. The model reads each one next (an "ask" step over the list), so which of them are
 * really of the thing is its call, not the search's. Photo search must be on.
 */
export async function findPhotoList(
  req: FindRequest,
  status: (line: string) => void,
  limit = 6,
): Promise<{ text: string; photos: { path: string; name: string; at: number; text: string }[] }> {
  if (!searchOn().photos) return { text: PHOTOS_OFF, photos: [] };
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
