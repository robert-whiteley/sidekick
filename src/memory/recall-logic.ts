/**
 * Pure pieces of camera recall (what was seen): ranking, confidence, counting and the plan.
 * Tested in __tests__/recall-logic-test.ts. The DB / model side is in recall.ts and frames.ts.
 *
 * What a question needs is not read from its words here: the model fills the `look` tool's
 * arguments (tools-logic.ts) and the plan follows from them and from what was found.
 */

import { toChatMedia, type ChatMedia } from '@/features/media/answer-media';
import { MEASURES, type Measure } from './ambient-logic';
import { parseTimeRange } from './time-range';

/** One stored frame or photo that the question's vector was compared with. */
export type Candidate = {
  id: number;
  at: number;
  /** Cosine similarity to the question (1 = same direction). */
  sim: number;
  vector?: number[];
  path?: string | null;
};

export type SortMode = 'best' | 'newest' | 'oldest';

/** The `look` tool's arguments, as the model filled them (every one may be empty). */
export type LookArgs = {
  /** What to find or read ("keys", "the sign", "gates"). */
  thing: string;
  /** Time words ("this morning", "5 minutes ago"); parsed by search-logic timeWindow. */
  when: string;
  /** It is not in view now: look in what the camera kept. */
  earlier: boolean;
  /** What was being said at the time ("when I said I needed oat milk"): the pictures from then. */
  during: string;
  /** A "how many" question: count separate sightings. */
  count: boolean;
  /** Attach a clip rather than a picture. */
  show: 'photo' | 'clip';
  /** Which match first when there are several (default: the newest). */
  order: 'newest' | 'oldest';
  /** Work over the whole range, not one look (ambient-logic.ts): how long, how many times, when, still, changes. */
  measure: Measure | '';
};

/** The tool's arguments as the model wrote them → a complete LookArgs (nothing is guessed from words). */
export function lookArgs(raw: unknown): LookArgs {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
  const flag = (v: unknown) => v === true || v === 'true';
  return {
    thing: text(o.thing),
    when: text(o.when),
    earlier: flag(o.earlier),
    during: text(o.during),
    count: flag(o.count),
    show: o.show === 'clip' ? 'clip' : 'photo',
    order: o.order === 'oldest' ? 'oldest' : 'newest',
    measure: (MEASURES as readonly unknown[]).includes(o.measure) ? (o.measure as Measure) : '',
  };
}

/**
 * Words that name no thing in a look's `thing` argument: seeing, time and filler words, as the
 * model fills it for a summary ("what I saw today", "everything this morning").
 */
const NO_THING = new Set(
  (
    'what whatever which i me my we us you saw see seen seeing looked look at did do does have has ' +
    'had been was were is are the a an all everything anything something things stuff around ' +
    'today yesterday tonight this that morning afternoon evening night earlier ago last past ' +
    'hour hours minute minutes day days week so far recap summary of in on during camera'
  ).split(' '),
);

/** Whether a look's `thing` names something to find (not only seeing and time words). */
export function namesThing(thing: string): boolean {
  return thing
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .some((w) => w && !NO_THING.has(w));
}

/**
 * A look over a span with nothing particular to find: what was seen then, as a whole (a recap
 * of the camera). Decided from the arguments alone: the past, no count, no clip, no line heard,
 * and a `thing` that names nothing. Its answer carries the recap's pictures (recap-logic.ts).
 */
export function spanSummary(a: LookArgs): boolean {
  return a.earlier && !a.count && a.show !== 'clip' && !a.during && !namesThing(a.thing);
}

/**
 * Whether a camera question is put in the past, read from its grammar and not from what it is
 * about: a past auxiliary (did, was, were, had) or a word that points back in time (ago, earlier,
 * before, yesterday, last, previously). It is only the default for a look whose arguments left
 * `earlier` out (a call is never refused for that: a refusal ran a whole second argument pass,
 * 10 s on a Pixel 5); the model's own value always wins. Wrong for a question about now with such a
 * word in it ("what was that?") is harmless with the live camera on, which gets both views.
 */
export function askedInPast(question: string): boolean {
  return /\b(did|was|were|had|ago|earlier|before|yesterday|last|previously|previous)\b/i.test(
    question,
  );
}

/** Most words of a request the code settles alone: a longer one has more in it than "what is this". */
const SIMPLE_LOOK_WORDS = 10;

/**
 * A look that needs no argument pass: a short request in the present tense that points at what is
 * in front of the camera ("this", "that", "here", "now", "see", "read", "says"), with nothing the
 * arguments would carry: no past (askedInPast), no time words, no number, no count, clip, search or
 * correction, and no earlier exchange it carries on from. Its arguments are then fixed (a view now,
 * nothing to search for): the whole argument pass, 11 to 13 s of prompt on a Pixel 5, is not run.
 * Only ever errs towards the model: anything that is not plainly this goes through the pass as before.
 * Null when the model is needed.
 */
export function liveLookByCode(
  question: string,
  opts: { followUp?: boolean; now?: Date } = {},
): { thing: string; earlier: false } | null {
  const q = question.trim();
  if (!q || opts.followUp) return null;
  if (q.split(/\s+/).length > SIMPLE_LOOK_WORDS || /\d/.test(q)) return null;
  if (askedInPast(q) || parseTimeRange(q, opts.now ?? new Date())) return null;
  if (
    /\b(how (many|much|long|often)|count|video|clip|film|record(ed|ing)?|show|find|where|when|ever|again|instead|wrong|not|no|since|until|always|usually|first|oldest|newest|compare|watch|remind|tell me when)\b/i.test(
      q,
    )
  )
    return null;
  if (
    !/\b(this|that|these|those|here|now|in front|in view|looking at|see|seeing|reads?|says?|saying)\b/i.test(
      q,
    )
  )
    return null;
  return { thing: '', earlier: false };
}

/**
 * `earlier` for a look that left it out: a `when` that reads as a time range ("this morning", not
 * "now": the model fills it with such words for questions about now), a line heard, "oldest" or a
 * clip only make sense for the past; else the question's tense.
 */
export function defaultEarlier(
  a: { when?: unknown; during?: unknown; order?: unknown; show?: unknown },
  question: string,
  now: Date = new Date(),
): boolean {
  const said = (v: unknown) => typeof v === 'string' && v.trim() !== '';
  return (
    (said(a.when) && !!parseTimeRange(String(a.when), now)) ||
    said(a.during) ||
    a.order === 'oldest' ||
    a.show === 'clip' ||
    askedInPast(question)
  );
}

/** What a look does, from its arguments and from the time window the words parsed to. */
export type RecallStep = 'live' | 'lines' | 'search' | 'browse' | 'verify' | 'count';

/** The tool steps a look runs, in order (bounded: at most MAX_HOPS). */
export const MAX_HOPS = 5;
export function lookPlan(a: LookArgs, hasTimeWindow: boolean): RecallStep[] {
  // In view now unless the model said it was earlier or gave a time.
  if (!a.earlier && !hasTimeWindow && !a.during) return ['live'];
  const plan: RecallStep[] = [];
  // What was said then fixes the moment first (a line heard), then the pictures around it.
  if (a.during) plan.push('lines');
  // A time and nothing to find: what was there (browse). Else a search for the thing.
  if (a.thing) plan.push('search');
  if (a.thing && a.count) plan.push('count');
  if (!a.thing && (hasTimeWindow || a.during)) plan.push('browse');
  if (a.thing) plan.push('verify');
  return plan.slice(0, MAX_HOPS);
}

/** The sort for a look: the model's order, else the newest (where I left it, when I last saw it). */
export const sortOf = (a: LookArgs): SortMode => a.order;

/**
 * Similarities of the closest few hundred stored items to a question: the gate is measured on
 * these, not fixed, because EmbeddingGemma's text-to-image similarities sit in a narrow band
 * (~0.05–0.35) that moves with the question. A match must stand out from the crowd (above
 * median + 3 robust deviations), be near the best one, and clear an absolute floor.
 */
export const SIM_FLOOR = 0.12;
export const NEAR_TOP = 0.06;
export function confidenceThreshold(sims: number[]): number {
  if (!sims.length) return Infinity;
  const s = [...sims].sort((a, b) => a - b);
  const med = s[Math.floor(s.length / 2)];
  const dev = [...s.map((x) => Math.abs(x - med))].sort((a, b) => a - b);
  const mad = dev[Math.floor(dev.length / 2)] || 0.01;
  return Math.max(SIM_FLOOR, med + 3 * 1.4826 * mad);
}

/** Only confident matches: above the measured threshold and within NEAR_TOP of the best. */
export function confidentMatches<T extends Candidate>(cands: T[], allSims?: number[]): T[] {
  if (!cands.length) return [];
  const threshold = confidenceThreshold(allSims ?? cands.map((c) => c.sim));
  const top = Math.max(...cands.map((c) => c.sim));
  return cands.filter((c) => c.sim >= threshold && c.sim >= top - NEAR_TOP);
}

export function cosine(a: number[], b: number[]): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}

/**
 * Maximal marginal relevance: the best match first, then the ones most relevant AND least like
 * those already picked (so five frames of the same suncream bottle don't crowd out the beach).
 * Without vectors, frames close in time count as alike.
 */
export function mmr<T extends Candidate>(cands: T[], k: number, lambda = 0.7): T[] {
  const left = [...cands].sort((a, b) => b.sim - a.sim);
  const picked: T[] = [];
  const alike = (a: T, b: T) =>
    a.vector && b.vector ? cosine(a.vector, b.vector) : Math.abs(a.at - b.at) < 10_000 ? 1 : 0;
  while (picked.length < k && left.length) {
    let best = 0;
    let bestScore = -Infinity;
    left.forEach((c, i) => {
      const redundancy = picked.length ? Math.max(...picked.map((p) => alike(c, p))) : 0;
      const score = lambda * c.sim - (1 - lambda) * redundancy;
      if (score > bestScore) {
        bestScore = score;
        best = i;
      }
    });
    picked.push(left.splice(best, 1)[0]);
  }
  return picked;
}

/** Orders matches by the chosen sort; "best" uses MMR for variety. */
export function rank<T extends Candidate>(cands: T[], sort: SortMode, k: number): T[] {
  if (sort === 'newest') return [...cands].sort((a, b) => b.at - a.at).slice(0, k);
  if (sort === 'oldest') return [...cands].sort((a, b) => a.at - b.at).slice(0, k);
  return mmr(cands, k);
}

/** Frames this close in time are the same sighting (walking past one tree takes a few seconds). */
export const SIGHTING_GAP_MS = 8_000;

/**
 * Separate sightings among matching frames: frames within SIGHTING_GAP_MS of the previous match
 * are the same thing seen again. Returns one representative (the best match) per sighting, in
 * time order.
 */
export function sightings<T extends Candidate>(matches: T[], gapMs = SIGHTING_GAP_MS): T[] {
  const byTime = [...matches].sort((a, b) => a.at - b.at);
  const out: T[] = [];
  let groupEnd = -Infinity;
  for (const m of byTime) {
    if (m.at - groupEnd > gapMs || !out.length) out.push(m);
    else if (m.sim > out[out.length - 1].sim) out[out.length - 1] = m;
    groupEnd = m.at;
  }
  return out;
}

/**
 * The time spans of the sightings (the same grouping as [sightings]): where a count looks at the
 * glances. Each span is padded by `padMs` (a kept frame can come up to 8 s after a thing came into
 * view) and overlapping spans are joined.
 */
export function sightingSpans(
  matches: { at: number }[],
  padMs: number,
  gapMs = SIGHTING_GAP_MS,
): { from: number; to: number }[] {
  const times = matches.map((m) => m.at).sort((a, b) => a - b);
  const out: { from: number; to: number }[] = [];
  for (const t of times) {
    const last = out[out.length - 1];
    if (last && t - padMs <= last.to + gapMs) last.to = t + padMs;
    else out.push({ from: t - padMs, to: t + padMs });
  }
  return out;
}

/** One small picture a second (the camera's glances): its time, file and change since the one before. */
export type Glance = { at: number; path: string; change: number };

/** Below this change from the glance before, the view is held (the same things again). */
export const GLANCE_STILL = 0.02;
/** Glances further apart than this are not one stretch of looking. */
const GLANCE_GAP_MS = 2_500;

/**
 * Views in a run of glances: a held view (3 or more glances, each barely changed from the one
 * before) or a single moving glance. Returned as lists of glances, oldest first.
 */
export function glanceViews(glances: Glance[]): Glance[][] {
  const out: Glance[][] = [];
  for (const [i, g] of glances.entries()) {
    const prev = glances[i - 1];
    const still = !!prev && g.change < GLANCE_STILL && g.at - prev.at <= GLANCE_GAP_MS;
    if (still) out[out.length - 1].push(g);
    else out.push([g]);
  }
  // Short still runs are motion that paused for a moment: each glance stands alone.
  return out.flatMap((v) => (v.length >= 3 ? [v] : v.map((g) => [g])));
}

/**
 * The glances a count looks at, within `budget` model looks: up to 3 from each held view (the
 * middle of the view and its ends' insides), then the moving glances spread over what is left.
 */
export function glancePicks(glances: Glance[], budget: number): Glance[] {
  const views = glanceViews(glances);
  const held = views.filter((v) => v.length >= 3).map((v) => spread(v.slice(1, -1), 3));
  const left = Math.max(0, budget - held.reduce((n, v) => n + v.length, 0));
  const moving = spread(
    views.filter((v) => v.length < 3).map((v) => v[0]),
    left,
  );
  const picked = [...held.flat(), ...moving].sort((a, b) => a.at - b.at);
  return spread(picked, budget);
}

/**
 * How many things were seen over the glances, from Gemma's count in each picked one (null: no
 * number): a held view counts once, as the median of its pictures (one picture's miscount does
 * not carry); along the way, things are added only when more are in view than the picture before
 * (the ones still in view are the same ones), and a gap with nothing glanced starts afresh.
 * Null when no picture had a number.
 */
export function glanceCount(
  glances: Glance[],
  counted: { at: number; n: number | null }[],
): number | null {
  const views = glanceViews(glances);
  const viewOf = (at: number) => views.findIndex((v) => v.some((g) => g.at === at));
  const byTime = counted.filter((c) => c.n != null).sort((a, b) => a.at - b.at);
  if (!byTime.length) return null;
  // One item per held view (its median), one per moving glance.
  const items: { at: number; end: number; n: number }[] = [];
  let i = 0;
  while (i < byTime.length) {
    const v = viewOf(byTime[i].at);
    const same: number[] = [];
    let j = i;
    while (j < byTime.length && viewOf(byTime[j].at) === v) same.push(byTime[j++].n!);
    const sorted = same.sort((a, b) => a - b);
    const view = views[v];
    items.push({
      at: view ? view[0].at : byTime[i].at,
      end: view ? view[view.length - 1].at : byTime[j - 1].at,
      n: sorted[Math.floor((sorted.length - 1) / 2)],
    });
    i = j;
  }
  let total = 0;
  let prev = 0;
  let prevEnd = -Infinity;
  for (const it of items) {
    // Nothing glanced for a while (another sighting): what is in view now is all new.
    if (it.at - prevEnd > 3 * GLANCE_GAP_MS) prev = 0;
    total += Math.max(0, it.n - prev);
    prev = it.n;
    prevEnd = it.end;
  }
  return total;
}

/**
 * Times of `n` frames centred on a moment, `spacingMs` apart (oldest first): e.g. 3 frames 1 s
 * apart for "was it moving".
 */
export function aroundTimes(at: number, n: number, spacingMs: number): number[] {
  const first = at - Math.floor((n - 1) / 2) * spacingMs;
  return Array.from({ length: n }, (_, i) => first + i * spacingMs);
}

/** Up to `n` items spread evenly through a list (for "what did I see this morning"). */
/**
 * Each picture once, in order: the seconds "around" a moment and the nearest-frames list could
 * hand back the same file twice, and the chat showed one old photo two or three times (phone,
 * build 32).
 */
export function uniquePictures(paths: string[]): string[] {
  return [...new Set(paths.filter(Boolean))];
}

export function spread<T>(items: T[], n: number): T[] {
  if (items.length <= n) return items;
  if (n <= 1) return items.slice(0, n);
  const step = (items.length - 1) / (n - 1);
  return Array.from({ length: n }, (_, i) => items[Math.round(i * step)]);
}

/**
 * The pictures that stand for a span in a summary, best first: from a dozen spread through it,
 * the sharpest (a blank or blurred frame says nothing; the camera measures sharpness), and
 * without that number the ones nearest the middle (the ends of a span are often the camera
 * starting or being put down). Picked by time and sharpness only, never by what they show.
 */
export function summaryPictures<T extends { at: number; sharp?: number | null }>(
  items: T[],
  n: number,
): T[] {
  const pool = spread(items, Math.max(12, n));
  const mid = pool.length ? (pool[0].at + pool[pool.length - 1].at) / 2 : 0;
  return [...pool]
    .sort(
      (a, b) => (b.sharp ?? -1) - (a.sharp ?? -1) || Math.abs(a.at - mid) - Math.abs(b.at - mid),
    )
    .slice(0, n);
}

/**
 * Gemma looking at a match only pays when the search was unsure: the best match is close to the
 * threshold, or the runner-up is about as good (which one is it?).
 */
export function needsVerify(ranked: Candidate[], threshold: number): boolean {
  if (!ranked.length) return false;
  const sims = ranked.map((c) => c.sim).sort((a, b) => b - a);
  return sims[0] - threshold < 0.04 || (sims.length > 1 && sims[0] - sims[1] < 0.015);
}

/** Parses Gemma's one-word check ("yes" / "no"); anything unclear keeps the match. */
export function verifyKeeps(reply: string): boolean {
  return !/^\W*no\b/i.test(reply.trim());
}

const NUMBER_WORDS = [
  'zero',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
  'thirteen',
  'fourteen',
  'fifteen',
  'sixteen',
  'seventeen',
  'eighteen',
  'nineteen',
  'twenty',
];

/** Gemma's count of a thing in one picture ("8", "Eight.", "none"), or null when it gave none. */
export function countReply(reply: string): number | null {
  const r = reply.trim().toLowerCase();
  const digits = /\d+/.exec(r);
  if (digits) return Number(digits[0]);
  if (/^\W*(no|none)\b/.test(r)) return 0;
  const word = (r.match(/[a-z]+/g) ?? []).find((w) => NUMBER_WORDS.includes(w));
  return word ? NUMBER_WORDS.indexOf(word) : null;
}

/**
 * How many were seen: separate sightings count things passed one after another (gates, posts),
 * the most counted in one picture counts a group seen together (a flock, a row of cones). The
 * larger is the answer; neither alone covers both (video_count C3s answered "two sheep" from
 * two sightings of a flock of 12, 7 Dec).
 */
export function seenCount(sightings: number, mostInOnePicture: number | null): number {
  return Math.max(sightings, mostInOnePicture ?? 0);
}

/** For frames that did not stand out (recall's nearest, checked): only a clear yes keeps one. */
export function verifySays(reply: string): boolean {
  return /^\W*yes\b/i.test(reply.trim());
}

/**
 * The matches of two embedding spaces (EmbeddingGemma's, and the fast frame model's when the
 * phone has it) as one list. Each list was gated on its own crowd of similarities (a match must
 * stand out in its own space: the two spaces' numbers are not comparable); a frame found by both
 * ranks higher. Order: reciprocal rank fusion; `sim` is the better of the two.
 */
export function mergeSpaces<T extends Candidate>(lists: T[][], k = 60): T[] {
  const score = new Map<number, number>();
  const best = new Map<number, T>();
  for (const list of lists)
    [...list]
      .sort((a, b) => b.sim - a.sim)
      .forEach((c, rank) => {
        score.set(c.id, (score.get(c.id) ?? 0) + 1 / (k + rank + 1));
        const seen = best.get(c.id);
        if (!seen || c.sim > seen.sim)
          best.set(c.id, { ...(seen ?? c), ...c, sim: Math.max(c.sim, seen?.sim ?? -1) });
      });
  return [...score.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => best.get(id)!);
}

/**
 * "9:05" for a time of day, always two digits. Intl's toLocaleTimeString on Hermes (Android) can
 * give "1:0" for 01:00 when only minute '2-digit' is padded; the owner's phone said "a specific
 * image from 1:0". Every time that goes into a prompt uses this.
 */
export function clockText(at: number): string {
  const d = new Date(at);
  const two = (n: number) => String(n).padStart(2, '0');
  return `${two(d.getHours())}:${two(d.getMinutes())}`;
}

/**
 * The request asks to SEE what was seen ("show me the image of it", "send me the picture", "what
 * did it look like", "let me see the towel"). Such a request looks in the kept frames again and
 * shows the match, whatever the last picture in the chat was. Only used to keep the chat-photo
 * follow-up from swallowing it; the sorter's arguments still say what to find.
 */
export function asksToSee(q: string): boolean {
  return /\b(show|send|let) (me|us)\b|\b(see|view) (it|that|them|the (image|picture|photo|clip|video))\b|\bwhat (did|does|do) (it|that|they|the \w+) look(ed)? like\b|\b(image|picture|photo|clip|video|frame) of\b|\bthe (image|picture|photo|clip|video) of it\b/i.test(
    q,
  );
}

export function whenText(at: number, now: number = Date.now()): string {
  const d = new Date(at);
  const hm = clockText(at);
  const n = new Date(now);
  if (d.toDateString() === n.toDateString()) return hm;
  return `${d.getDate()} ${d.toLocaleString('en-GB', { month: 'short' })} ${hm}`;
}

/** A time-only question ("what did I see 5 minutes ago?") asked about the frame itself. */
export function imageQuestion(at: number, now: number = Date.now()): string {
  return `What does the attached image show? It is what my camera saw at ${whenText(at, now)}. Answer as "You saw …".`;
}

/** A line heard around the moment (Listen), for the answer. */
export type HeardLine = { at: number; speaker: string | null; text: string };

/** The most lines, and the most characters of each, that go into a prompt. */
export const HEARD_MAX_LINES = 6;
const HEARD_MAX_CHARS = 140;

/** "14:32 You: …" lines, the ones nearest `around` first when there are too many, then in time order. */
export function heardLines(lines: HeardLine[], around: number, now: number = Date.now()): string[] {
  return [...lines]
    .sort((a, b) => Math.abs(a.at - around) - Math.abs(b.at - around))
    .slice(0, HEARD_MAX_LINES)
    .sort((a, b) => a.at - b.at)
    .map(
      (l) =>
        `${whenText(l.at, now)} ${l.speaker ?? 'Someone'}: "${l.text.trim().slice(0, HEARD_MAX_CHARS)}"`,
    );
}

/** What a look found, as the facts the answer is written from (prompt part; recall.ts builds it). */
export type Bundle = {
  mode: 'live' | 'recall';
  /** Times of the matches, best first. */
  at: number[];
  /** Pictures attached to the model, and whether they are consecutive frames about one moment. */
  frames: number;
  consecutive?: boolean;
  what?: string;
  /** How many were seen, for a count (seenCount). */
  count?: number;
  /** Separate sightings, and the most Gemma counted in one picture, behind `count`. */
  sightings?: number;
  inOnePicture?: number | null;
  /** A count made over the glances (one small picture a second): how many were counted. */
  glanced?: number;
  /** The text read in the best frame (exact characters). */
  read?: string | null;
  place?: string | null;
  /** How the phone was moving then, from its location ("about 5 km/h, heading north"). */
  moving?: string | null;
  lines?: HeardLine[];
  /** Nothing to show: "matched" (nothing confident; `closest` is the best weak one) or "kept" (the camera kept nothing then). */
  none?: 'matched' | 'kept';
  closest?: number;
  /** Pictures attached with a no-match: the nearest frames, weak matches. */
  nearest?: number;
  /** A clip was asked for, and whether video from then is still kept. */
  clip?: { wanted: boolean; kept: boolean };
};

/** The camera part of the prompt: short, factual, with times (each prompt token delays the answer). */
export function bundlePrompt(b: Bundle, now: number = Date.now()): string {
  const heard = b.lines?.length
    ? `Heard then:\n${heardLines(b.lines, b.at[0] ?? now, now)
        .map((l) => `- ${l}`)
        .join('\n')}\n`
    : '';
  if (b.mode === 'live') {
    const n = b.frames;
    const frames = n
      ? `Camera now: the last ${n} frame${n > 1 ? 's' : ''}${n > 1 ? ', about 1 s apart, oldest first' : ''}.\n`
      : '';
    const moving = b.moving ? `Phone moving: ${b.moving}.\n` : '';
    return frames + moving + heard.replace('Heard then', 'Heard just now');
  }
  const plain =
    'Reply in plain words, such as "I didn\'t see that in what I remember". Never say you have no access to personal information or to the camera.';
  if (b.none === 'kept')
    return `Camera memory: the camera kept nothing from then (it was off, paused or not saving). Say so; do not guess. ${plain}\n`;
  if (b.none) {
    const near = b.nearest
      ? ` The attached image${b.nearest > 1 ? 's are' : ' is'} the nearest frame${b.nearest > 1 ? 's' : ''} it kept${
          b.closest != null ? ` (the closest was at ${whenText(b.closest, now)})` : ''
        }: say they are only the nearest, and what they show, but do not claim the thing is in them.`
      : b.closest != null
        ? ` (the closest, a weak match, was at ${whenText(b.closest, now)})`
        : '';
    return `Camera memory: nothing seen matches this confidently.${near} Do not guess. ${plain}\n`;
  }
  const lines: string[] = [];
  const first = b.at[0];
  if (b.count != null && b.glanced)
    lines.push(
      `Camera memory: about ${b.count} ${b.what ?? 'of it'} seen (counted in ${b.glanced} pictures taken a second or two apart, new ones added as they came into view, at ${b.at
        .slice(0, 12)
        .map((t) => whenText(t, now))
        .join(
          ', ',
        )}${b.at.length > 12 ? ', …' : ''}). Answer with this count as "about ${b.count}".`,
    );
  else if (b.count != null && b.inOnePicture != null)
    lines.push(
      `Camera memory: ${b.count} ${b.what ?? 'of it'} seen (the most in one picture: ${b.inOnePicture}; ${b.sightings ?? b.at.length} separate sighting${(b.sightings ?? b.at.length) === 1 ? '' : 's'}, at ${b.at
        .slice(0, 12)
        .map((t) => whenText(t, now))
        .join(
          ', ',
        )}${b.at.length > 12 ? ', …' : ''}). Answer with this count; say "about" if unsure.`,
    );
  else if (b.count != null)
    lines.push(
      `Camera memory: ${b.count} separate sighting${b.count === 1 ? '' : 's'} of ${b.what ?? 'it'}, at ${b.at
        .slice(0, 12)
        .map((t) => whenText(t, now))
        .join(
          ', ',
        )}${b.at.length > 12 ? ', …' : ''} (frames within a few seconds count once). Check the images; answer with the count, say "about" if unsure.`,
    );
  else
    lines.push(
      `Camera memory: the attached image${b.frames > 1 ? 's are' : ' is'} what the camera saw at ${whenText(first, now)}${
        b.place ? ` in ${b.place}` : ''
      }${
        b.at.length > 1
          ? ` (other matches: ${b.at
              .slice(1)
              .map((t) => whenText(t, now))
              .join(', ')})`
          : ''
      }. Answer from ${b.frames > 1 ? 'them' : 'it'}: say what ${b.frames > 1 ? 'they show' : 'it shows'}.`,
    );
  if (b.frames > 1 && b.consecutive)
    lines.push(`Images: ${b.frames} frames, ~1 s apart, oldest first.`);
  if (b.count != null && b.place) lines.push(`Place: ${b.place}.`);
  if (b.moving) lines.push(`Phone moving then: ${b.moving}.`);
  if (b.read) lines.push(`Text read in that frame: "${b.read}". Quote it exactly.`);
  if (b.clip?.wanted && !b.clip.kept)
    lines.push('The video from then is no longer kept; only pictures are shown. Say so.');
  return `${lines.join('\n')}\n${heard}`;
}

/** A stored moment the answer can show. */
export type ShownMoment = { id: number; at: number; path: string | null; place: string | null };

/** Other places the thing was seen, best first, one per sighting, never the top one ("Not this one"). */
export function alternatesOf(ranked: ShownMoment[], max = 4): ShownMoment[] {
  const kept: ShownMoment[] = [];
  for (const m of ranked) {
    if (kept.every((k) => Math.abs(k.at - m.at) > SIGHTING_GAP_MS)) kept.push(m);
  }
  return kept.slice(1, max + 1);
}

/**
 * What the chat keeps of a recall (ChatMedia, features/media/answer-media.ts): the moment as a
 * photo or a clip with its time and place, the next candidates for "Not this one", and one
 * picture per sighting after a count.
 */
export function chatMedia(r: {
  top: ShownMoment;
  clip: boolean;
  alternates: ShownMoment[];
  evidence: { at: number; path?: string }[];
}): ChatMedia[] {
  const one = (m: ShownMoment, clip: boolean): ChatMedia =>
    toChatMedia(
      {
        kind: clip ? 'clip' : 'photo',
        at: m.at,
        frames: [{ momentId: m.id, at: m.at, path: m.path, thumb: null, source: 'live' }],
      },
      { place: m.place },
    );
  const alternates = r.alternates.map((m) => one(m, false));
  const main = toChatMedia(
    {
      kind: r.clip ? 'clip' : 'photo',
      at: r.top.at,
      frames: [{ momentId: r.top.id, at: r.top.at, path: r.top.path, thumb: null, source: 'live' }],
    },
    { place: r.top.place, alternates },
  );
  return [
    main,
    ...r.evidence.map((e) => ({ momentAt: e.at, kind: 'photo' as const, path: e.path })),
  ];
}

/**
 * With the live camera on, a look gets both views: what the camera sees now and the best match in
 * what it kept. The model's now-or-earlier argument alone was wrong for 7 of 28 video misses (8 Dec
 * 2026): "What is this?" after a question about the past went to memory, "What number was on the
 * card?" to the live view. The line says which attached picture is which; the question decides.
 * [other] is the picture added last: the live frame ('now') or a past match ('earlier', at [at]).
 */
export function otherViewLine(
  other: 'now' | 'earlier',
  at?: number,
  now: number = Date.now(),
): string {
  return other === 'now'
    ? 'The last attached image is what the camera sees now. If the question is about what is in front of me now, answer from it; if it is about earlier, from the others.\n'
    : `The last attached image is the best match in what the camera kept, from ${at != null ? whenText(at, now) : 'earlier'}; the first is what it sees now. Answer from the one the question is about: now or earlier.\n`;
}

/**
 * Whether the clip of a note the answer drew on is shown in the chat besides the camera's match:
 * never when the camera search already put its match there (a "show me" shows the frame or clip
 * once), nor for a recording being made.
 */
export const noteClipShown = (recallHasMedia: boolean, wantsRecording: boolean) =>
  !recallHasMedia && !wantsRecording;
