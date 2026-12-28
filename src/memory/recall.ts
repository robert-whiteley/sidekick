import SidekickNative from '../../modules/sidekick-native';
import { isDownloaded, modelPath } from '@/engine/downloads';
import { askLlm } from '@/engine/llm';
import { EMBEDDER_FILE } from '@/engine/models';
import { SYSTEM_PROMPT } from '@/engine/prompts';
import { getSettings } from '@/engine/settings';
import { EMBED_DIMS } from './db';
import {
  anyFramesBetween,
  framePathsAround,
  heardBetween,
  ingestFrames,
  lineHeard,
  latestFramePaths,
  nearestSeen,
  nearestSeenFast,
  seenBetween,
  textOfFrame,
  videoSegments,
  wordsSeen,
  type FrameHit,
} from './frames';
import {
  bundlePrompt,
  imageQuestion,
  namesThing,
  whenText,
  alternatesOf,
  chatMedia,
  lookPlan,
  rank,
  sightings,
  SIGHTING_GAP_MS,
  countReply,
  glanceCount,
  glancePicks,
  sightingSpans,
  type Glance,
  seenCount,
  sortOf,
  spanSummary,
  summaryPictures,
  spread,
  uniquePictures,
  verifySays,
  type Bundle,
  type HeardLine,
  type LookArgs,
  type SortMode,
} from './recall-logic';
import { countAcrossFrames, fuse, type Fused } from './fusion-logic';
import { embedTextFast } from '@/engine/fast-embed';
import { MOTION_REACH_MS, motionText } from '@/engine/location-logic';
import { fixesBetween } from './places-store';
import type { ChatMedia } from '@/features/media/answer-media';
import { embedQuery, timeWindow } from './search-logic';
import { parseTimeRange } from './time-range';
import {
  mayAsk,
  newBudget,
  PLAN_SYSTEM,
  searchWithRetry,
  widenedLine,
  type Budget,
  type SearchFn,
  type Win,
} from './widen-logic';

/**
 * Camera recall: what the camera saw, now or earlier. The model fills the `look` tool's arguments
 * (tools-logic.ts); this runs the plan they and the data make (recall-logic.ts lookPlan), all
 * code and no reading of the question's words: the last frames for what is in view now, or a
 * search of the kept frames by meaning (two embedding spaces where the phone has both) and by
 * the words read in them, a time window browsed, sightings counted, Gemma looking at a match
 * only when the search was unsure. The result is a bundle: the pictures for the model, the text
 * read in the best frame, the lines heard around then, the place, and what to show in the chat.
 */

export type RecallMedia = { kind: 'video' | 'photo'; at: number; path?: string };
export type RecallRef = { id: number; at: number; path: string | null; sim: number };
export type RecallResult = {
  /** Goes into the prompt before "Question:" ('' when there is nothing to add). */
  promptPart: string;
  /** Images for the model to look at, oldest first (live: the last frames). */
  images: string[];
  /** The stored moment to show in the chat (player opens here). */
  media?: RecallMedia;
  /** The shown moment, with its place and the next candidates ("Not this one"). */
  chat?: ChatMedia[];
  /** A count's evidence: one frame per sighting, oldest first, to show beside the answer. */
  evidence: RecallMedia[];
  /** The confident matches, in the chosen sort (for a results list). */
  refs: RecallRef[];
  mode: 'live' | 'recall';
  sort: SortMode;
  /** Separate sightings, for "how many" questions. */
  count?: number;
  /** Lines heard around the moment (Listen). */
  lines: HeardLine[];
  place: string | null;
  /** How many matches Gemma looked at to check them. */
  verified?: number;
  /** Nothing to show: no confident match, or the camera kept nothing then. */
  none?: 'matched' | 'kept';
  /**
   * The question as the model should see it. "What did I see 5 minutes ago?" makes the small
   * model say it can't know the past even with the frame attached, so a time-only question
   * becomes a plain question about the image.
   */
  modelQuestion?: string;
};

/** What recall needs from the phone; swapped for fakes in tests. */
export type RecallDeps = {
  embed: (text: string) => Promise<number[] | null>;
  nearest: (qv: number[], win: { from: number; to: number } | null) => Promise<FrameHit[]>;
  /** The fast frame model (Area B), when the phone has it: the same question in its space. */
  embedFast?: (text: string) => Promise<number[] | null>;
  nearestFast?: (qv: number[], win: { from: number; to: number } | null) => Promise<FrameHit[]>;
  /**
   * The camera's glances (one small picture a second, the last hour) most like a fast vector,
   * searched by their own picture vectors (one per new view). Ids are negative: no stored moment.
   */
  nearestGlances?: (qv: number[], win: { from: number; to: number } | null) => Promise<FrameHit[]>;
  /** Frames whose own text (OCR, caption) holds the words. */
  words?: (query: string, win: { from: number; to: number } | null) => Promise<FrameHit[]>;
  between: (from: number, to: number) => Promise<FrameHit[]>;
  around: (at: number, n: number, spacingMs: number) => Promise<string[]>;
  latest: (n: number) => string[];
  readText: (id: number) => Promise<string>;
  hasVideo: (at: number) => Promise<boolean>;
  /** When a line heard matches these words (in the window, when given), or null. */
  lineAt?: (query: string, win: { from: number; to: number } | null) => Promise<number | null>;
  /** Lines heard between two times. */
  heard?: (from: number, to: number) => Promise<HeardLine[]>;
  /** How the phone was moving at a time, from its location fixes (null: not known). */
  moving?: (at: number) => Promise<string | null>;
  /** Whether the camera kept any frame between two times. */
  anyFrames?: (from: number, to: number) => Promise<boolean>;
  /** The recap's strip of pictures over a span (scene key frames, then frames), if any. */
  strip?: (from: number, to: number) => Promise<ChatMedia[] | undefined>;
  /** Gemma counts one thing in one image: "how many X?" → its reply (for a count). */
  count?: (imagePath: string, what: string) => Promise<string>;
  /** The camera's glances (one small picture a second, the last hour) between two times. */
  glances?: (from: number, to: number) => Promise<Glance[]>;
  /** Gemma looks at one image: "does it show X?" → its reply. */
  look: (imagePath: string, what: string) => Promise<string>;
  /**
   * The model decides what to try when a search found nothing (widen-logic.ts planPrompt):
   * its reply to a short prompt. None: no second tries by the model.
   */
  plan?: (prompt: string) => Promise<string>;
  /** The phone's gallery photos for a thing, when phone search is on (another place to look). */
  gallery?: (
    query: string,
    win: Win | null,
  ) => Promise<{ path: string; at: number; strong: boolean } | null>;
  frameWindow: () => number;
  /** How many pictures the model's call takes (one until several can be attached). */
  modelImages?: () => number;
  now: () => Date;
};

const EMPTY = (mode: 'live' | 'recall', sort: SortMode): RecallResult => ({
  promptPart: '',
  images: [],
  evidence: [],
  refs: [],
  mode,
  sort,
  lines: [],
  place: null,
});

/** Matches shown/considered per question; the model sees at most frameWindow images. */
const TOP_K = 6;
const VERIFY_MAX = 3;
/** A count looks in at most this many frames (the best of them when none stood out). */
const COUNT_LOOKS = 10;
/** Model looks a count spends on the glances (seconds each on a phone). */
const GLANCE_LOOKS = 12;
/**
 * Glances this long before and after the sightings: a change is kept at once, so a few seconds
 * cover a thing coming into view (8 s, the sampler's longest gap on a still scene, reached into
 * the flock before and counted birds as sheep: video_count C3s, 8 Dec).
 */
const GLANCE_PAD_MS = 4_000;
/** Lines heard this long before and after a moment go with it. */
const HEARD_MS = 30_000;
/** A count's evidence shows at most this many frames. */
const EVIDENCE_MAX = 8;

async function recallOnce(
  question: string,
  look: LookArgs,
  deps: RecallDeps,
  onStep?: (line: string) => void,
  /** A window to search instead of the one the words say (a wider try); null: everything kept. */
  forced?: Win | null,
): Promise<RecallResult> {
  const now = deps.now();
  const sort = sortOf(look);
  // The time words are the model's `when` (the question's own are read when it left it empty):
  // date parsing, in code (time-range.ts).
  let win = forced !== undefined ? forced : timeWindow(look.when || question, now);
  // A summary of a span ("recap what I saw today"): browsed by time, never searched for its
  // filler words, over today when no time was given, and shown with the recap's pictures.
  const summary = spanSummary(look);
  if (summary) {
    look = { ...look, thing: '' };
    win ??= { from: new Date(now).setHours(0, 0, 0, 0), to: now.getTime() + 1 };
  }
  // What was said then (when I said …): the moment is that line's, the pictures are around it.
  let anchor: number | null = null;
  if (look.during && deps.lineAt) {
    anchor = await deps.lineAt(look.during, win).catch(() => null);
    if (anchor != null) win = { from: anchor - HEARD_MS, to: anchor + HEARD_MS };
  }
  const plan = lookPlan(look, !!win);
  const n = Math.max(1, Math.min(6, deps.frameWindow()));
  const shown = Math.max(1, Math.min(n, deps.modelImages?.() ?? 1));

  if (plan[0] === 'live') {
    const images = deps.latest(shown);
    const lines =
      (await deps.heard?.(now.getTime() - HEARD_MS, now.getTime() + 1).catch(() => [])) ?? [];
    const moving = (await deps.moving?.(now.getTime()).catch(() => null)) ?? null;
    return {
      ...EMPTY('live', sort),
      images,
      lines,
      promptPart: bundlePrompt(
        { mode: 'live', at: [], frames: images.length, lines, moving },
        now.getTime(),
      ),
    };
  }

  const ingested = await ingestFrames().catch(() => 0);
  const what = look.thing;
  // The searches are independent (two embedding spaces, the glances in the fast one, the words
  // read in the frames): they ran one after the other, each waiting for the one before; now they
  // wait together, so the stage costs its slowest search rather than the sum.
  const counting = plan.includes('count');
  // The glances, searched in the same space: the kept frames are one per scene (15 for a desk video,
  // where the keys were in two or three of them: video_desk D1, video_keys K1–K2, 8 Dec), the
  // glances one per new view. A count has its own way over the glances (below), so not here.
  const [hitsA, [hitsB, hitsC, fastVec], worded]: [
    FrameHit[],
    [FrameHit[], FrameHit[], boolean],
    FrameHit[],
  ] = await Promise.all([
    (async () => {
      const embedded = what ? await deps.embed(what).catch(() => null) : null;
      return embedded ? await deps.nearest(embedded, win) : [];
    })(),
    (async (): Promise<[FrameHit[], FrameHit[], boolean]> => {
      const fastVec = what && deps.embedFast ? await deps.embedFast(what).catch(() => null) : null;
      if (!fastVec) return [[], [], false];
      const [b, c] = await Promise.all([
        deps.nearestFast ? deps.nearestFast(fastVec, win) : [],
        deps.nearestGlances && !counting ? deps.nearestGlances(fastVec, win).catch(() => []) : [],
      ]);
      return [b, c, true];
    })(),
    what && deps.words ? deps.words(what, win).catch(() => []) : [],
  ]);
  // Each space (the two picture models, the glances, the words read in the frames) ranks the frames
  // on its own; the ranks are fused, and a frame is a match when some space puts it far above that
  // space's own crowd of similarities (fusion-logic.ts: the bar moves with the question and the
  // space, and neighbouring frames lend each other evidence). No number is compared across spaces.
  const fused = fuse<FrameHit>([
    { name: 'big', hits: hitsA },
    { name: 'fast', hits: hitsB },
    { name: 'glances', hits: hitsC },
    { name: 'words', hits: worded, exact: true },
  ]);
  const best = Math.max(0, ...hitsA.map((h) => h.sim), ...hitsB.map((h) => h.sim));
  const bestGlance = Math.max(0, ...hitsC.map((h) => h.sim));
  console.log(
    `[recall] search ingested=${ingested} big=${hitsA.length} fastq=${fastVec ? 'ok' : 'none'} fast=${hitsB.length} glances=${hitsC.length} words=${worded.length} best=${best.toFixed(2)} glance=${bestGlance.toFixed(2)} confident=${fused.confident.length} votes=${fused.confident[0]?.votes ?? 0}`,
  );
  // The matches in fused order; `sim` is their share of the best fused score, so ranking and
  // "near the best" read one scale (each space's own similarities are on its own).
  const topScore = fused.all[0]?.score || 1;
  const share = (f: Fused<FrameHit>): FrameHit => ({ ...f, sim: f.score / topScore });
  let matches: FrameHit[] = fused.confident.map(share);
  // The match is sure when two spaces (or the words) found it; one space alone can be a look-alike
  // (a giraffe question matched a sign: every question with nothing to find had one space only).
  // Sure: two spaces agree on a frame, or the words read in it match (an exact hit stands alone).
  const sure = fused.confident.some((f) => f.votes >= 2 || f.exact);
  // Nothing stood out, or one space alone found it: the nearest few are checked by Gemma looking at
  // them, which decides (video_keys K1–K3, video_desk D1: best 0.76, confident none, 7 Dec).
  let unsure = false;
  if (what && plan.includes('verify') && !counting && (!matches.length || !sure)) {
    const seen = new Set<number>();
    const pool = matches.length ? matches : fused.all.map(share);
    matches = pool
      .filter((h) => h.path && !seen.has(h.id) && !!seen.add(h.id))
      .slice(0, VERIFY_MAX);
    unsure = matches.length > 0;
    if (unsure) console.log(`[recall] not sure: checking the nearest ${matches.length}`);
  }
  // A count has no bar to lean on for a thing the picture models barely see (cars crossing a
  // road): when no frame stood out, its best frames are the ones Gemma counts in.
  if (counting && what && !matches.length)
    matches = fused.all
      .map(share)
      .filter((h) => h.path)
      .slice(0, COUNT_LOOKS);

  // Browse by time: "what did I see this morning" with nothing to find. These are picked by
  // time, not by a match, so there is nothing for Gemma to check.
  let browsed = false;
  if (plan.includes('browse') && win && !matches.length) {
    const inWindow = await deps.between(win.from, win.to);
    // Around a line heard: the frames nearest it; else spread through the window.
    matches =
      anchor != null
        ? [...inWindow]
            .sort((a, b) => Math.abs(a.at - anchor!) - Math.abs(b.at - anchor!))
            .slice(0, n)
        : summary
          ? summaryPictures(inWindow, n)
          : spread(inWindow, n);
    browsed = matches.length > 0;
  }

  // Browsed frames keep their order (nearest the line, or spread through the window).
  let ranked = browsed ? matches.slice(0, TOP_K) : rank(matches, sort, TOP_K);
  let groups: FrameHit[] = [];
  if (plan.includes('count')) {
    groups = sightings(matches);
    ranked = rank(groups, 'best', TOP_K);
  }

  // Gemma checks the top matches by looking at them, only when the search was unsure.
  let looked = 0;
  // A count looks at its best sightings every time, asking how many are in each: a picture that
  // holds none drops out (as a "no" would) and the most in one picture counts a group seen
  // together. No more looks than a check makes (VERIFY_MAX).
  // With the camera's glances (one small picture a second, kept an hour) a count is made over
  // them instead (below): the kept frames are one per scene and miss things that pass in a few
  // seconds (7 cars counted as 3, video_count C3, 8 Dec).
  const spans =
    counting && deps.count && deps.glances && what && !browsed
      ? sightingSpans(matches, GLANCE_PAD_MS)
      : [];
  const glances: Glance[] = [];
  for (const sp of spans)
    glances.push(...((await deps.glances!(sp.from, sp.to).catch(() => [])) ?? []));
  const glancing = glances.length >= 2;
  const countLooks = counting && !!deps.count && !glancing;
  let inOnePicture: number | null = null;
  // Gemma counts in the frames the search found (at most COUNT_LOOKS, spread through time): a frame
  // with none drops out, and the frames' counts are put together as they come into view, a thing
  // still in view counting once (countAcrossFrames). The picture models find the frames; the model
  // that can read a picture does the counting.
  let counted = false;
  if (countLooks && plan.includes('verify') && !browsed && what) {
    const picks = spread(
      matches.filter((h) => h.path).sort((a, b) => a.at - b.at),
      COUNT_LOOKS,
    );
    const looks: { at: number; n: number | null }[] = [];
    const none = new Set<number>();
    for (const [i, m] of picks.entries()) {
      onStep?.(`Counting in picture ${i + 1} of ${picks.length}…`);
      const n = countReply(await deps.count!(m.path!, what).catch(() => ''));
      console.log(`[recall] count look ${i + 1}: ${n ?? 'no number'}`);
      looks.push({ at: m.at, n });
      if (n === 0) none.add(m.id);
    }
    looked = picks.length;
    const total = countAcrossFrames(looks, SIGHTING_GAP_MS);
    console.log(`[recall] counted over ${picks.length} frames: ${total ?? 'none'}`);
    if (total != null && total > 0) {
      inOnePicture = total;
      counted = true;
      groups = groups.filter((g) => !none.has(g.id));
      ranked = ranked.filter((m) => !none.has(m.id));
    } else if (total === 0) {
      // Not one in any of them: nothing seen (the matches were like the words, not the thing).
      ranked = [];
      groups = [];
    }
  }
  if (plan.includes('verify') && !browsed && what && !glancing && !counting && unsure) {
    const rejected = new Set<number>();
    const checked: FrameHit[] = [];
    looked = 0;
    // One frame confirmed answers where or when. Each look is a model pass over a picture,
    // seconds on the Pixel 5, where answers took 39 to 53 s against a 28 s target (7 Dec 2026).
    let confirmed = false;
    for (const [i, m] of ranked.entries()) {
      if (confirmed) continue;
      if (i >= VERIFY_MAX || !m.path) {
        checked.push(m);
        continue;
      }
      looked++;
      const keep = await deps
        .look(m.path, what)
        .then(verifySays)
        .catch(() => false);
      if (keep) checked.push(m);
      else rejected.add(m.id);
      confirmed ||= keep;
    }
    if (groups.length) groups = groups.filter((g) => !rejected.has(g.id));
    ranked = checked;
  }

  // A count over the glances (one small picture a second, kept an hour): the kept frames are one
  // per scene and miss things that pass in a few seconds (7 cars counted as 3, video_count C3,
  // 8 Dec). Gemma counts in pictures spread over the sightings' spans; held views count once and
  // new ones are added as more come into view (glanceCount).
  // Gemma counts in glances spread over the sightings' spans: held views count once and new
  // ones are added as more come into view (glanceCount); none in any of them is none seen. Each
  // look is a step of its own on the status line (the chat stops an answer silent for 2 minutes).
  let glanced = 0;
  if (glancing) {
    const all = glances;
    const picks = glancePicks(all, GLANCE_LOOKS);
    const counted: { at: number; n: number | null }[] = [];
    for (const [i, g] of picks.entries()) {
      onStep?.(`Counting in picture ${i + 1} of ${picks.length}…`);
      const n = countReply(await deps.count!(g.path, what).catch(() => ''));
      console.log(`[recall] glance look ${i + 1}: ${n ?? 'no number'}`);
      counted.push({ at: g.at, n });
    }
    const total = picks.length >= 2 ? glanceCount(all, counted) : null;
    console.log(
      `[recall] glances spans=${spans.length} glances=${all.length} looked=${picks.length} total=${total ?? 'none'}`,
    );
    if (total != null && total > 0) {
      inOnePicture = total;
      glanced = picks.length;
    } else if (total === 0) {
      // Not one in any of them: nothing seen (the matches were like the words, not the thing).
      ranked = [];
      groups = [];
    }
  }

  if (!ranked.length) {
    // Honest about why: the camera kept nothing then, or nothing it kept matches.
    const span = win ?? { from: 0, to: now.getTime() + 1 };
    const kept = (await deps.anyFrames?.(span.from, span.to).catch(() => true)) ?? true;
    const weakHits = [...hitsA, ...hitsB, ...hitsC].sort((a, b) => b.sim - a.sim);
    const weak = weakHits[0];
    const none = kept ? 'matched' : 'kept';
    // Nothing matched: still show the nearest frames the camera kept, so the owner can see for
    // themselves, and the reply says they are only the nearest.
    const seen = new Set<number>();
    const nearest = (none === 'matched' ? weakHits : [])
      .filter((h) => h.path && !seen.has(h.id) && !!seen.add(h.id))
      .slice(0, Math.max(1, Math.min(2, shown)));
    const images = uniquePictures(nearest.flatMap((h) => (h.path ? [h.path] : [])));
    return {
      ...EMPTY('recall', sort),
      images,
      none,
      count: plan.includes('count') ? 0 : undefined,
      promptPart: bundlePrompt(
        {
          mode: 'recall',
          at: [],
          frames: images.length,
          none,
          nearest: images.length,
          closest: weak && weak.sim >= 0.12 ? weak.at : undefined,
        },
        now.getTime(),
      ),
    };
  }
  const top = ranked[0];
  // Over the glances the count is theirs (they see what the sightings saw, and more).
  const count = counting
    ? glanced || counted
      ? inOnePicture!
      : seenCount(groups.length, inOnePicture)
    : undefined;

  let images: string[];
  let consecutive = false;
  if (counting) {
    // The sightings, spread through time, one picture each.
    images = spread(
      [...groups].sort((a, b) => a.at - b.at),
      shown,
    ).flatMap((g) => (g.path ? [g.path] : []));
  } else if (browsed) {
    images = ranked.slice(0, shown).flatMap((m) => (m.path ? [m.path] : []));
  } else {
    // The moment and the seconds around it: change over time (was it moving, did I pick it up).
    const around = shown > 1 ? await deps.around(top.at, shown, 1000).catch(() => []) : [];
    images = around.length ? around : top.path ? [top.path] : [];
    consecutive = around.length > 1;
  }
  images = uniquePictures(images);
  // A glance (negative id) is no stored moment: no text was read in it.
  const read =
    counting || top.id < 0
      ? null
      : ((await deps.readText(top.id).catch(() => '')).match(/Read: "([^"]+)"/)?.[1] ?? null);
  const lines = (await deps.heard?.(top.at - HEARD_MS, top.at + HEARD_MS).catch(() => [])) ?? [];
  const video = await deps.hasVideo(top.at).catch(() => false);
  const place = top.place ?? null;
  const moving = (await deps.moving?.(top.at).catch(() => null)) ?? null;
  const bundle: Bundle = {
    mode: 'recall',
    at: counting
      ? [...groups].sort((a, b) => a.at - b.at).map((g) => g.at)
      : ranked.slice(0, 3).map((m) => m.at),
    frames: images.length,
    consecutive,
    what,
    count,
    sightings: counting ? groups.length : undefined,
    inOnePicture: counting ? inOnePicture : undefined,
    glanced: glanced || undefined,
    read,
    place,
    moving,
    lines,
    clip: { wanted: look.show === 'clip', kept: video },
  };
  const evidence: RecallMedia[] = counting
    ? [...groups]
        .sort((a, b) => a.at - b.at)
        .slice(0, EVIDENCE_MAX)
        .map((g) => ({ kind: 'photo' as const, at: g.at, path: g.path ?? undefined }))
    : [];
  const strip =
    summary && win && deps.strip
      ? await deps.strip(win.from, win.to).catch(() => undefined)
      : undefined;
  return {
    promptPart: bundlePrompt(bundle, now.getTime()),
    images,
    media: {
      kind: look.show === 'clip' && video ? 'video' : 'photo',
      at: top.at,
      path: top.path ?? undefined,
    },
    chat: strip?.length
      ? strip
      : chatMedia({
          top: { id: top.id, at: top.at, path: top.path ?? null, place },
          clip: look.show === 'clip' && video,
          alternates: alternatesOf(
            ranked.map((m) => ({
              id: m.id,
              at: m.at,
              path: m.path ?? null,
              place: m.place ?? null,
            })),
          ),
          evidence,
        }),
    evidence,
    refs: ranked.map((m) => ({ id: m.id, at: m.at, path: m.path, sim: m.sim })),
    mode: 'recall',
    sort,
    count,
    lines,
    place,
    verified: looked,
    modelQuestion: browsed && images.length ? imageQuestion(top.at, now.getTime()) : undefined,
  };
}

/**
 * A look that tries again when it comes up empty (widen-logic.ts). The first try is the look as
 * asked. Nothing matched: the time window is widened in code (a day, a week, a month,
 * everything), then the model chooses, within its budget (2 calls, about 5 s), another way to
 * say it or another place to look (the phone's gallery); a match from a wider look says what
 * was widened ("Nothing today; found one from 3 Dec"), and none says what was tried.
 */
export async function recallContext(
  question: string,
  look: LookArgs,
  deps: RecallDeps = phoneDeps,
  /** A new step's status line (each count look in the glances is one). */
  onStep?: (line: string) => void,
  opts: { retry?: boolean } = {},
): Promise<RecallResult> {
  const first = await recallOnce(question, look, deps, onStep);
  const retry =
    opts.retry !== false &&
    first.mode === 'recall' &&
    !!first.none &&
    namesThing(look.thing) &&
    !look.count &&
    !look.during;
  if (!retry) return first;
  const now = deps.now();
  const nowMs = now.getTime();
  const range = parseTimeRange(look.when || question, now);
  const win: Win | null = range ? { from: range.from, to: range.to } : null;
  const budget: Budget = newBudget();
  const noLook: RecallDeps = {
    ...deps,
    look: async () => {
      throw new Error('not checked');
    },
  };
  const budgeted: RecallDeps = {
    ...deps,
    look: async (path, what) => {
      if (!mayAsk(budget)) throw new Error('no budget');
      budget.used++;
      return deps.look(path, what);
    },
  };
  const camera: SearchFn<RecallResult> = async (q, w, ctx) => {
    const same =
      q === look.thing &&
      (w?.from ?? null) === (win?.from ?? null) &&
      (w?.to ?? null) === (win?.to ?? null);
    const r = same
      ? first
      : await recallOnce(
          question,
          { ...look, thing: q },
          ctx.planned ? budgeted : noLook,
          onStep,
          w,
        );
    return { items: [r], strong: !r.none };
  };
  const gallery: SearchFn<RecallResult> | undefined = deps.gallery
    ? async (q, w) => {
        const g = await deps.gallery!(q, w).catch(() => null);
        if (!g) return { items: [], strong: false };
        return { items: [galleryResult(g, q, nowMs, sortOf(look))], strong: g.strong };
      }
    : undefined;
  const out = await searchWithRetry<RecallResult>({
    question,
    query: look.thing,
    win,
    now: nowMs,
    first: 'camera',
    sources: { camera, ...(gallery ? { gallery } : {}) },
    plan: deps.plan ?? null,
    // A camera match from other words was already checked by the look; a gallery photo is looked
    // at for the thing as asked (not the other word) before it is shown as the answer.
    verify: async (r, source, word) => {
      if (source === 'camera') return true;
      const path = r.media?.path;
      if (!path) return false;
      return /^\W*yes\b/i.test(
        await deps
          .look(
            path,
            word && word !== look.thing ? `${look.thing} (also called ${word})` : look.thing,
          )
          .catch(() => ''),
      );
    },
    budget,
  });
  console.log(
    `[recall] retry strong=${out.strong ? 'yes' : 'no'} calls=${Math.round(out.calls)} tried=${out.tried.length} widened=${out.how ? 'yes' : 'no'}`,
  );
  if (out.strong && out.items[0]) {
    const r = out.items[0];
    const at = r.media?.at ?? r.refs[0]?.at ?? nowMs;
    return out.how
      ? {
          ...r,
          promptPart:
            widenedLine({ asked: range?.label ?? null, how: out.how, at, now: nowMs }) +
            r.promptPart,
        }
      : r;
  }
  // Still nothing: said with what was tried, so the answer is "not found", never a guess.
  const extra = out.tried.slice(1);
  return extra.length
    ? {
        ...first,
        promptPart:
          first.promptPart +
          `I also searched again: ${extra.join('; ')}. Nothing matched. Say plainly it was not found, and what was tried.\n`,
      }
    : first;
}

/** A photo from the phone's gallery as a look's result (no camera frame matched). */
function galleryResult(
  g: { path: string; at: number },
  what: string,
  now: number,
  sort: SortMode,
): RecallResult {
  return {
    ...EMPTY('recall', sort),
    images: [g.path],
    media: { kind: 'photo', at: g.at, path: g.path },
    chat: [{ momentAt: g.at, kind: 'photo', path: g.path }],
    refs: [{ id: -g.at, at: g.at, path: g.path, sim: 1 }],
    promptPart: `Camera memory: nothing the camera kept matches, but the attached image is a photo from the phone's gallery (${whenText(g.at, now)}), found for "${what}". Answer from it: say what it shows.\n`,
  };
}

// The question vector is reused for a few seconds (assistant search embeds the same question).
let lastEmbed: { text: string; at: number; v: number[] } | null = null;

/** Speed and heading around [at] from the location track (only kept when location is allowed). */
async function movingAt(at: number): Promise<string | null> {
  return motionText(await fixesBetween(at - MOTION_REACH_MS, at + MOTION_REACH_MS + 1), at);
}

/** One model pass of a look: a prompt, a picture or none. */
export type LookAsk = (
  prompt: string,
  imagePath: string | null,
  o: { system: string; maxTokens: number },
) => Promise<string>;

const askNow: LookAsk = async (prompt, imagePath, o) =>
  (await askLlm(prompt, imagePath, () => {}, { ...o, scratch: true })).text;

/** The passes a look makes over single pictures, and the choice of what to try next. */
const looksWith = (ask: LookAsk): Pick<RecallDeps, 'count' | 'look' | 'plan'> => ({
  count: (path, what) =>
    ask(
      `How many ${what} are in this image? Count only ${what}: things that merely look like them are not counted, and none is 0. Answer with one number only.`,
      path,
      { system: SYSTEM_PROMPT, maxTokens: 4 },
    ),
  look: (path, what) =>
    ask(`Does this image show ${what}? Answer only yes or no.`, path, {
      system: SYSTEM_PROMPT,
      maxTokens: 3,
    }),
  // The model's choice of what to try when a search came up empty: a short side prompt, no picture.
  plan: (prompt) => ask(prompt, null, { system: PLAN_SYSTEM, maxTokens: 32 }),
});

const phoneDeps: RecallDeps = {
  async embed(text) {
    if (!isDownloaded(EMBEDDER_FILE)) return null;
    if (lastEmbed && lastEmbed.text === text && Date.now() - lastEmbed.at < 30_000)
      return lastEmbed.v;
    const [v] = await SidekickNative.embed(
      modelPath(EMBEDDER_FILE),
      [embedQuery(text)],
      EMBED_DIMS,
    );
    lastEmbed = { text, at: Date.now(), v };
    return v;
  },
  nearest: (qv, win) => nearestSeen(qv, win ? 400 : 200, win),
  // The fast frame model (TinyCLIP, fast-embed.ts): the question as the int8 vector frames_vec2
  // stores; null where the phone has no such model (the frames then use EmbeddingGemma alone).
  embedFast: (text) => embedTextFast(text),
  nearestFast: (qv, win) => nearestSeenFast(qv, win ? 400 : 200, win),
  async nearestGlances(qv, win) {
    try {
      const to = win?.to ?? Date.now() + 1;
      const near = (await SidekickNative.cameraGlancesNear?.(qv, win?.from ?? 0, to, 400)) ?? [];
      return near.map((g) => ({
        id: -g.at,
        at: g.at,
        sim: g.sim,
        path: g.path,
        text: '',
        place: null,
      }));
    } catch {
      return [];
    }
  },
  words: (query, win) => wordsSeen(query, win),
  between: (from, to) => seenBetween(from, to),
  around: framePathsAround,
  latest: latestFramePaths,
  readText: textOfFrame,
  hasVideo: async (at) => (await videoSegments(at - 2000, at + 2000)).length > 0,
  strip(from, to) {
    // Loaded on use: recap.ts reaches the scenes and the chat's notes.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { recapStrip } = require('@/engine/recap') as typeof import('@/engine/recap');
    return recapStrip(from, to);
  },
  lineAt: lineHeard,
  heard: heardBetween,
  anyFrames: anyFramesBetween,
  moving: movingAt,
  // Android's live camera keeps them (GlanceStore.kt); none elsewhere.
  glances: async (from, to) => {
    try {
      return (SidekickNative.cameraGlances?.(from, to, 0) ?? []).map((g) => ({
        at: g.at,
        path: g.path,
        change: g.change,
      }));
    } catch {
      return [];
    }
  },
  // The phone's gallery, when the owner allowed it: another place a photo may be (gallery.ts).
  async gallery(query, win) {
    // Loaded on use: the gallery's code reaches the phone's media library.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const g = require('./gallery') as typeof import('./gallery');
    if (!getSettings().sourceGallery) return null;
    const hits = await g.searchPhotos(query, {
      from: win?.from,
      to: win?.to,
      k: 3,
      queryVec: await g.queryVector(query),
    });
    const top = hits.find((h) => !h.weak);
    const path = top ? await g.shownCopy(top.key) : null;
    return top && path ? { path, at: top.at, strong: true } : null;
  },
  frameWindow: () => (getSettings() as { frameWindow?: number }).frameWindow ?? 3,
  // One picture reaches the model until several can be attached to one message.
  modelImages: () => 1,
  now: () => new Date(),
  ...looksWith(askNow),
};

/** The phone's recall with its model passes made by [ask]: a look behind an answer gives way to the next question. */
export const depsAsking = (ask: LookAsk): RecallDeps => ({ ...phoneDeps, ...looksWith(ask) });

/**
 * The phone's recall with no picture checks: only matches that stand out are kept (an unsure one
 * needs a check, and gets none). For the other view beside a live look (assistant.ts), where a
 * check would cost a model pass for a picture that may not be wanted.
 */
export const unCheckedDeps: RecallDeps = {
  ...phoneDeps,
  look: async () => {
    throw new Error('not checked');
  },
};
