/**
 * Asks a photo question and gives the model the closer looks it asks for (closer-look-logic.ts):
 * a pass may reply LOOK instead of an answer; the photo's four parts (then the four parts of the
 * part it names) are cut from the original at full detail and handed back in the same chat,
 * until it answers or the looks or the time run out. Used wherever the model is given a photo to
 * answer from: one sent with the question, the last photo, the live camera's frame, a
 * remembered photo, one found on the phone.
 */
import { Directory, Paths } from 'expo-file-system';

import SidekickNative from '../../modules/sidekick-native';
import {
  answerNowPrompt,
  canLookCloser,
  closerPrompt,
  LOOK_OFFER,
  mayBeLook,
  mayLookAgain,
  MODEL_EDGE,
  noLookPrompt,
  parseLook,
  partsOf,
  type Region,
  regionLabel,
  WHOLE,
} from './closer-look-logic';
import { errorLabel } from './log';
import { photoTextOrNull } from './photo-ocr';

type Pass = { text: string; stats: { totalMs: number; ttftMs: number } };

export type LookDeps = {
  /** The photo's size in px as seen upright; null when it can't be read. */
  size: (path: string) => { width: number; height: number } | null;
  /** [region] of the original, cut at full detail into a file of at most MODEL_EDGE px. */
  cut: (path: string, region: Region, n: number) => Promise<string | null>;
  /** The text in a cut (OCR), for exact numbers and words; null when none. */
  readText: (path: string) => Promise<string | null>;
  /** Called with each cut once the model has read it. */
  done: (path: string) => void;
  now: () => number;
};

const cutDir = () => {
  const dir = new Directory(Paths.cache, 'closer');
  if (!dir.exists) dir.create({ intermediates: true });
  return dir.uri.replace(/^file:\/\//, '').replace(/\/$/, '');
};

const phoneDeps: LookDeps = {
  size: (path) => SidekickNative.imageSize(path),
  cut: async (path, r, n) =>
    (
      await SidekickNative.imageRegion(
        path,
        r.x,
        r.y,
        r.w,
        r.h,
        MODEL_EDGE,
        `${cutDir()}/look-${n}.jpg`,
      )
    )?.path ?? null,
  readText: photoTextOrNull,
  done: (path) => void SidekickNative.deleteFile(path),
  now: Date.now,
};

/** One pass: the prompt with its pictures (the photo, or the parts of a closer look). */
export type CloserAsk<T extends Pass> = (
  prompt: string,
  images: string[],
  onText: (full: string) => void,
) => Promise<T>;

/** The words shown when the model never answered (it asked to look again past every limit). */
export const NOT_SEEN = 'I couldn’t make that out in the photo, even looking closer.';

/**
 * [prompt] (the question's whole prompt) asked about [image], with closer looks when the model
 * asks for them. [question] is the question line repeated with each closer look. Text reaches
 * [onText] only once a reply is known to be an answer. The result is the answering pass, with
 * the time of all passes, and how many closer looks were given.
 */
export async function askWithCloserLooks<T extends Pass>(o: {
  image: string;
  /** More pictures given with [image] (the other view, now or earlier); never cut closer. */
  extra?: string[];
  prompt: string;
  question: string;
  ask: CloserAsk<T>;
  onText: (full: string) => void;
  onStatus?: (line: string) => void;
  deps?: LookDeps;
}): Promise<T & { looks: number }> {
  const deps = o.deps ?? phoneDeps;
  let size: { width: number; height: number } | null = null;
  try {
    size = deps.size(o.image);
  } catch (e) {
    console.log(`[look] size unknown: ${errorLabel(e)}`);
  }
  // Nothing more in the original than the model is shown: asked as before, no offer.
  if (!size || !canLookCloser(size.width, size.height))
    return {
      ...(await askWithoutLooks({ ...o, images: [o.image, ...(o.extra ?? [])] })),
      looks: 0,
    };
  const { width, height } = size;

  const shown = (full: string) => {
    if (!mayBeLook(full)) o.onText(full);
  };
  const t0 = deps.now();
  let spentMs = 0;
  // The part whose four parts the model was last given (the whole photo before any look).
  let parts: Region[] = [WHOLE];
  let looks = 0;
  const followed: string[] = [];
  let r = await o.ask(LOOK_OFFER + o.prompt, [o.image, ...(o.extra ?? [])], shown);
  for (;;) {
    const look = parseLook(r.text);
    if (!look) break;
    spentMs += r.stats.totalMs;
    // The first look is of the whole photo; a later one of the part it names.
    const region = looks === 0 ? WHOLE : look.part ? parts[look.part - 1] : null;
    let cuts: string[] | null = null;
    if (
      region &&
      canLookCloser(region.w * width, region.h * height) &&
      mayLookAgain(looks, deps.now() - t0, r.stats.totalMs)
    ) {
      o.onStatus?.('Looking closer…');
      const next = partsOf(region);
      cuts = await cutAll(deps, o.image, next, looks + 1);
      if (cuts) {
        parts = next;
        followed.push(regionLabel(region));
      }
    }
    if (!cuts) {
      // No look left (or the parts can't be cut): one plain answer, from the whole photo again.
      r = await o.ask(answerNowPrompt(o.question), [o.image, ...(o.extra ?? [])], shown);
      if (parseLook(r.text)) {
        r = { ...r, text: NOT_SEEN };
        o.onText(NOT_SEEN);
      }
      break;
    }
    looks++;
    const read = await Promise.all(cuts.map((c) => deps.readText(c).catch(() => null)));
    const text = read
      .map((t, i) => (t ? `Text read from picture ${i + 1} by OCR (exact): "${t}"\n` : ''))
      .join('');
    const more =
      canLookCloser(parts[0].w * width, parts[0].h * height) &&
      mayLookAgain(looks, deps.now() - t0, r.stats.totalMs);
    try {
      r = await o.ask(text + closerPrompt(o.question, more), cuts, shown);
    } finally {
      cuts.forEach((c) => deps.done(c));
    }
  }
  if (looks || spentMs) {
    const ms = Math.round(spentMs + r.stats.totalMs);
    const sizes = followed.join('; ') || 'none given';
    console.log(`[look] closer looks: ${looks} in ${ms} ms (${sizes})`);
  }
  return {
    ...r,
    stats: { ...r.stats, totalMs: spentMs + r.stats.totalMs, ttftMs: spentMs + r.stats.ttftMs },
    looks,
  };
}

/**
 * One pass where no closer look can be given ([images] empty: no photo; or one too small). A
 * reply that still asks for one (LOOK) is never shown: the question is asked once more, told
 * there is nothing to enlarge, and if it asks again the reply is NOT_SEEN.
 */
export async function askWithoutLooks<T extends Pass>(o: {
  images: string[];
  prompt: string;
  question: string;
  ask: CloserAsk<T>;
  onText: (full: string) => void;
}): Promise<T> {
  const shown = (full: string) => {
    if (!mayBeLook(full)) o.onText(full);
  };
  const r = await o.ask(o.prompt, o.images, shown);
  if (!parseLook(r.text)) {
    // A reply that was held back while it might have been LOOK ("LO…") and then was not.
    if (mayBeLook(r.text)) o.onText(r.text);
    return r;
  }
  console.log(`[look] a closer look asked with none to give: asked again`);
  const again = await o.ask(noLookPrompt(o.question, o.images.length > 0), o.images, shown);
  const total = r.stats.totalMs + again.stats.totalMs;
  if (!parseLook(again.text)) {
    if (mayBeLook(again.text)) o.onText(again.text);
    return { ...again, stats: { ...again.stats, totalMs: total } };
  }
  o.onText(NOT_SEEN);
  return { ...again, text: NOT_SEEN, stats: { ...again.stats, totalMs: total } };
}

/** Every part cut from the original, or null (and nothing left behind) when one can't be. */
async function cutAll(
  deps: LookDeps,
  image: string,
  parts: Region[],
  look: number,
): Promise<string[] | null> {
  const cuts: string[] = [];
  for (const [i, part] of parts.entries()) {
    const cut = await deps.cut(image, part, (look - 1) * parts.length + i + 1).catch((e) => {
      console.log(`[look] cut failed: ${errorLabel(e)}`);
      return null;
    });
    if (!cut) {
      cuts.forEach((c) => deps.done(c));
      return null;
    }
    cuts.push(cut);
  }
  return cuts;
}
