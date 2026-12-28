/**
 * Recaps when asked, over any range or topic: "recap the last 2 hours", "what did we talk about
 * last Tuesday", "summarise yesterday afternoon", "recap what we've been working on" (the stretch
 * of related activity ending now, found by meaning and time gaps). Replaces the fixed evening
 * "Your day" line: a user who wants one every evening asks for it as a routine.
 */
import SidekickNative from '../../modules/sidekick-native';
import { isDownloaded, modelPath } from './downloads';
import { NOT_DONE_TEXTS } from './approvals';
import { askLlm } from './llm';
import { EMBEDDER_FILE } from './models';
import { SYSTEM_PROMPT } from './prompts';
import { NOTE_KIND } from '@/memory/conversation-notes';
import { EMBED_DIMS, getDb, vecParam } from '@/memory/db';
import { speakerLabelSql } from '@/memory/people-logic';
import { listFollowups } from '@/memory/followups';
import { searchActivity } from '@/memory/activity';
import {
  askedNotDone,
  defaultRecapSpan,
  didLines,
  distinctPlaces,
  emptyRecapText,
  findStretch,
  type RecapLine,
  recapPictures,
  recapPrompt,
  type RecapScene,
  type RecapRequest,
  relatedIds,
  sceneLines,
  spanLabel,
  STRETCH_GAP_MS,
  STRETCH_MAX_MS,
  TOPIC_GAP_MS,
  TOPIC_MAX_MS,
} from '@/memory/recap-logic';
import { keptFile } from '@/memory/media-files';
import { embedQuery } from '@/memory/search-logic';
import type { ChatMedia } from '@/features/media/answer-media';
import { errorLabel } from './log';

const DAY = 86_400_000;
/** Rows read for one recap at most (spread evenly over the range). */
const MAX_ROWS = 600;
const RECAP_KINDS = `'speech', 'question', 'answer', 'note', 'photo', 'frame', '${NOTE_KIND}'`;

type Row = {
  id: number;
  at: number;
  kind: string;
  text: string;
  who: string;
  shown?: string | null;
};

/** Moments in [from, to), at most [MAX_ROWS], spread evenly over the range, oldest first. */
async function rowsBetween(from: number, to: number): Promise<Row[]> {
  const db = await getDb();
  const n =
    ((
      await db.execute(
        `SELECT COUNT(*) AS n FROM moments WHERE at >= ? AND at < ? AND kind IN (${RECAP_KINDS}) AND length(text) > 0`,
        [from, to],
      )
    ).rows[0]?.n as number | undefined) ?? 0;
  const step = Math.max(1, Math.ceil(n / MAX_ROWS));
  const r = await db.execute(
    `SELECT * FROM (
       SELECT m.id, m.at, m.kind, m.text, m.shown, s.is_owner,
              ${speakerLabelSql('s')} AS name,
              ROW_NUMBER() OVER (ORDER BY m.at) AS rn
       FROM moments m LEFT JOIN speakers s ON s.id = m.speaker_id
       WHERE m.at >= ? AND m.at < ? AND m.kind IN (${RECAP_KINDS}) AND length(m.text) > 0
     ) WHERE kind = '${NOTE_KIND}' OR (rn - 1) % ? = 0 ORDER BY at`,
    [from, to, step],
  );
  return r.rows.map((x) => ({
    id: x.id as number,
    at: x.at as number,
    kind: x.kind as string,
    text: x.text as string,
    shown: (x.shown as string | null) ?? null,
    who:
      x.kind === 'speech'
        ? x.is_owner === 1
          ? 'Me'
          : ((x.name as string | null) ?? 'Someone')
        : x.kind === 'question' || x.kind === 'answer'
          ? 'Q/A'
          : (x.kind as string),
  }));
}

/** Cosine distances of the nearest memories to [text] (empty if the embedder isn't there). */
async function nearest(text: string, k = 300): Promise<Map<number, number>> {
  const out = new Map<number, number>();
  if (!text.trim() || !isDownloaded(EMBEDDER_FILE)) return out;
  try {
    const [qv] = await SidekickNative.embed(
      modelPath(EMBEDDER_FILE),
      [embedQuery(text.slice(0, 600))],
      EMBED_DIMS,
    );
    const db = await getDb();
    const r = await db.execute(
      'SELECT id, distance FROM moments_vec WHERE embedding MATCH ? AND k = ? ORDER BY distance',
      [vecParam(qv), k],
    );
    for (const x of r.rows) out.set(x.id as number, x.distance as number);
  } catch (e) {
    console.log(`[recap] vector search failed: ${errorLabel(e)}`);
  }
  return out;
}

/** Words of the topic in a moment (when there are no vectors). */
const mentions = (text: string, topic: string) => {
  const words = topic
    .toLowerCase()
    .split(/\W+/)
    .filter((w) => w.length > 2);
  const t = text.toLowerCase();
  return words.length > 0 && words.some((w) => t.includes(w));
};

/** When the last moment worth a recap before [t] was kept; null when there is none. */
/** When the kept moment nearest to [from, to) was (before it or after it); null when none is kept. */
async function nearestKept(from: number, to: number): Promise<number | null> {
  const db = await getDb();
  const r = await db.execute(
    `SELECT MIN(at) AS next FROM moments WHERE at >= ? AND kind IN (${RECAP_KINDS}) AND kind NOT IN ('question', 'answer') AND length(text) > 0`,
    [to],
  );
  const before = await lastKeptBefore(from).catch(() => null);
  const after = (r.rows[0]?.next as number | null | undefined) ?? null;
  if (before == null || after == null) return before ?? after;
  return from - before <= after - to ? before : after;
}

async function lastKeptBefore(t: number): Promise<number | null> {
  const db = await getDb();
  const r = await db.execute(
    `SELECT MAX(at) AS at FROM moments WHERE at < ? AND kind IN (${RECAP_KINDS}) AND kind NOT IN ('question', 'answer') AND length(text) > 0`,
    [t],
  );
  return (r.rows[0]?.at as number | null | undefined) ?? null;
}

type Span = { from: number; to: number; label: string; related: Set<number> | null };

/** Which stretch of time (and which moments in it) the recap covers. */
async function resolveSpan(req: RecapRequest, now: number): Promise<Span | null> {
  if (req.range) {
    const span = { from: req.range.from, to: Math.min(req.range.to, now), label: req.range.label };
    if (!req.topic) return { ...span, related: null };
    const near = await nearest(req.topic);
    const rows = await rowsBetween(span.from, span.to);
    const ids = new Set(rows.map((r) => r.id));
    const rel = near.size
      ? relatedIds(new Map([...near].filter(([id]) => ids.has(id))))
      : new Set(rows.filter((r) => mentions(r.text, req.topic!)).map((r) => r.id));
    return { ...span, related: rel };
  }
  if (!req.stretch) {
    // No span said: today, or since the last day anything was kept when nothing was today.
    const d = new Date(now);
    d.setHours(0, 0, 0, 0);
    const quiet = (await rowsBetween(d.getTime(), now + 1)).every(
      (r) => r.kind === 'question' || r.kind === 'answer',
    );
    const last = quiet ? await lastKeptBefore(d.getTime()).catch(() => null) : null;
    return { ...defaultRecapSpan(now, quiet, last), related: null };
  }
  const maxMs = req.topic ? TOPIC_MAX_MS : STRETCH_MAX_MS;
  const rows = await rowsBetween(now - maxMs, now + 1);
  if (!rows.length) return null;
  // No topic: "what we've been working on" is whatever the latest activity is about.
  const query =
    req.topic ??
    rows
      .filter((r) => r.kind !== NOTE_KIND)
      .slice(-8)
      .map((r) => r.text)
      .join(' ');
  const near = await nearest(query);
  const latest = rows[rows.length - 1].at;
  const ids = new Set(rows.map((r) => r.id));
  const rel = near.size ? relatedIds(new Map([...near].filter(([id]) => ids.has(id)))) : null;
  const items = rows.map((r) => ({
    at: r.at,
    related: rel
      ? rel.has(r.id) || (!req.topic && latest - r.at < 10 * 60_000)
      : req.topic
        ? mentions(r.text, req.topic)
        : true,
  }));
  const found = findStretch(items, {
    gapMs: req.topic ? TOPIC_GAP_MS : STRETCH_GAP_MS,
    maxMs,
  });
  if (!found) return null;
  return {
    from: found.from,
    // A topic's stretch ends at its last related moment; "what we've been doing" runs to now.
    to: req.topic ? found.to + 1 : now + 1,
    label: spanLabel(found.from, found.to, now),
    related: req.topic ? new Set(rows.filter((_, i) => items[i].related).map((r) => r.id)) : null,
  };
}

/** The live camera's scenes overlapping [from, to), with their key frame's picture. */
async function scenesBetween(from: number, to: number): Promise<RecapScene[]> {
  const db = await getDb();
  const r = await db.execute(
    `SELECT s.start_at, s.end_at, s.place, s.caption, m.at AS key_at, m.photo_path
     FROM scenes s LEFT JOIN moments m ON m.id = s.key_moment_id
     WHERE s.end_at >= ? AND s.start_at < ? AND s.kind = 'live' ORDER BY s.start_at LIMIT 200`,
    [from, to],
  );
  return r.rows.map((x) => ({
    startAt: x.start_at as number,
    endAt: x.end_at as number,
    place: (x.place as string | null) ?? null,
    caption: (x.caption as string | null) ?? null,
    keyAt: (x.key_at as number | null) ?? null,
    keyPath: keptFile((x.photo_path as string | null) ?? null),
  }));
}

/** Stored live-camera frames in [from, to), at most 60, spread evenly (for the pictures). */
async function framesBetween(from: number, to: number): Promise<{ at: number; path: string }[]> {
  const db = await getDb();
  const r = await db.execute(
    `SELECT at, photo_path FROM (
       SELECT at, photo_path, ROW_NUMBER() OVER (ORDER BY at) AS rn, COUNT(*) OVER () AS n
       FROM moments WHERE kind = 'frame' AND photo_path IS NOT NULL AND at >= ? AND at < ?
     ) WHERE (rn - 1) % MAX(1, n / 60) = 0 ORDER BY at`,
    [from, to],
  );
  return r.rows.flatMap((x) => {
    const path = keptFile(x.photo_path as string);
    return path ? [{ at: x.at as number, path }] : [];
  });
}

/** The recap's pictures as a strip under the answer, or nothing when none are stored. */
async function recapMedia(span: { from: number; to: number }, scenes: RecapScene[]) {
  const frames = await framesBetween(span.from, span.to).catch(() => []);
  const pics = recapPictures(scenes, frames);
  if (!pics.length) return undefined;
  const strip: ChatMedia = { momentAt: pics[0].at, kind: 'strip', frames: pics };
  console.log(`[recap] pictures=${pics.length} scenes=${scenes.length}`);
  return [strip];
}

/**
 * The recap's pictures over [from, to), for a camera look that summarises a span (recall.ts):
 * the same choice as a recap's strip, so the user sees them whichever tool answered.
 */
export async function recapStrip(from: number, to: number): Promise<ChatMedia[] | undefined> {
  const scenes = await scenesBetween(from, to).catch(() => []);
  return recapMedia({ from, to }, scenes);
}

export type RecapAnswer = { text: string; ms: number; local: boolean; media?: ChatMedia[] };

/**
 * A recap of the span and topic the model filled in (the recap tool, tools.ts). The answer starts
 * with the span covered ("Since 14:10: …") so the user knows where it started.
 */
export async function answerRecap(
  req: RecapRequest,
  onText: (full: string) => void,
  now = Date.now(),
): Promise<RecapAnswer | null> {
  const span = await resolveSpan(req, now);
  const about = req.topic ? ` about ${req.topic}` : '';
  if (!span) {
    const text = emptyRecapText(
      'the last twelve hours',
      about,
      await nearestKept(now - STRETCH_MAX_MS, now).catch(() => null),
      now,
    );
    onText(text);
    return { text, ms: 0, local: true };
  }
  const rows = await rowsBetween(span.from, span.to);
  const keep = (r: Row, i: number) => {
    if (!span.related) return true;
    // A related moment and its neighbours (the question before an answer, the reply after).
    return [rows[i - 1], r, rows[i + 1]].some((x) => x && span.related!.has(x.id));
  };
  const kept = rows.filter(keep);
  const notes = kept.filter((r) => r.kind === NOTE_KIND).map((r) => ({ at: r.at, text: r.text }));
  const lines: RecapLine[] = kept
    .filter((r) => ['speech', 'question', 'answer', 'note'].includes(r.kind))
    .filter((r) => r.kind !== 'answer' || !askedNotDone(r, NOT_DONE_TEXTS))
    .map((r) => ({ at: r.at, who: r.who, text: r.text }));
  const seen: string[] = [];
  for (const r of kept.filter((x) => x.kind === 'photo' || x.kind === 'frame').reverse()) {
    const t = r.text.replace(/^Q:[\s\S]*?\nA:\s*/, '').slice(0, 160);
    if (t && !seen.includes(t)) seen.push(t);
    if (seen.length >= 5) break;
  }
  const db = await getDb();
  const places = distinctPlaces(
    (
      await db.execute(
        'SELECT place FROM moments WHERE at >= ? AND at < ? AND place IS NOT NULL ORDER BY at LIMIT 500',
        [span.from, span.to],
      )
    ).rows.map((r) => r.place as string),
  );
  const todos = req.topic ? [] : await listFollowups().catch(() => []);
  const inSpan = (t: number | null) => t != null && t >= span.from && t < span.to;
  const done = todos.filter((f) => f.status === 'done' && inSpan(f.dueAt)).map((f) => f.title);
  const due =
    span.to >= now - 60_000
      ? todos
          .filter((f) => f.status === 'approved' && f.dueAt != null && f.dueAt < now + DAY)
          .map((f) => f.title)
      : [];
  // A topic recap shows only what is about it; scenes are about the whole span.
  const scenes = req.topic ? [] : await scenesBetween(span.from, span.to).catch(() => []);
  // What was done comes from the app's own record, not from the chat's words; a topic's recap has
  // no such line, since the record is not searched by meaning.
  const did = req.topic
    ? undefined
    : await searchActivity({ from: span.from, to: span.to, limit: 200 })
        .then((a) => didLines(a.rows).slice(-20))
        .catch(() => undefined);
  const prompt = recapPrompt(span.label, req.topic, span, notes, lines, {
    places,
    scenes: sceneLines(scenes),
    seen,
    done: done.slice(0, 10),
    due: due.slice(0, 10),
    ...(did ? { did } : {}),
  });
  if (!prompt) {
    const text = emptyRecapText(
      span.label,
      about,
      await nearestKept(span.from, span.to).catch(() => null),
      now,
      req.range ? span : undefined,
    );
    onText(text);
    return { text, ms: 0, local: true };
  }
  // Say the span found when it wasn't named ("Since 14:10: …").
  const head =
    !req.stretch && (req.range || span.label === 'today')
      ? ''
      : `${span.label.charAt(0).toUpperCase()}${span.label.slice(1)}${about}: `;
  onText(head);
  const t0 = Date.now();
  const { text } = await askLlm(prompt, null, (t) => onText(head + t), {
    system: SYSTEM_PROMPT,
    maxTokens: 400,
    scratch: true,
  });
  const media = req.topic ? undefined : await recapMedia(span, scenes).catch(() => undefined);
  return { text: head + text, ms: Date.now() - t0, local: false, media };
}
