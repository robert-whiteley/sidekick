/**
 * Asks a photo question and gives the model the closer looks it asks for (closer-look-logic.ts):
 * the first pass may reply with a box instead of an answer; that part is cut from the original
 * photo at full detail and handed back in the same chat, until it answers or the looks or the
 * time run out. Used wherever the model is given a photo to answer from: one sent with the
 * question, the last photo, the live camera's frame, a remembered photo, one found on the phone.
 */
import { Directory, Paths } from 'expo-file-system';

import SidekickNative from '../../modules/sidekick-native';
import { ocrPromptLine } from '@/memory/photo-text';
import {
  answerNowPrompt,
  canLookCloser,
  closerPrompt,
  LOOK_OFFER,
  lookRegion,
  mayBeLook,
  mayLookAgain,
  minFraction,
  MODEL_EDGE,
  parseLook,
  type Region,
  regionLabel,
  WHOLE,
  within,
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

export type CloserAsk<T extends Pass> = (
  prompt: string,
  image: string,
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
    return { ...(await o.ask(o.prompt, o.image, o.onText)), looks: 0 };

  const shown = (full: string) => {
    if (!mayBeLook(full)) o.onText(full);
  };
  const t0 = deps.now();
  let spentMs = 0;
  let region = WHOLE;
  let looks = 0;
  const parts: string[] = [];
  let r = await o.ask(LOOK_OFFER + o.prompt, o.image, shown);
  for (;;) {
    const box = parseLook(r.text);
    if (!box) break;
    spentMs += r.stats.totalMs;
    const edge = Math.max(region.w * size.width, region.h * size.height);
    const next = within(region, lookRegion(box, minFraction(edge)));
    let cut: string | null = null;
    if (mayLookAgain(looks, deps.now() - t0, r.stats.totalMs)) {
      o.onStatus?.('Looking closer…');
      cut = await deps.cut(o.image, next, looks + 1).catch((e) => {
        console.log(`[look] cut failed: ${errorLabel(e)}`);
        return null;
      });
    }
    if (!cut) {
      // No look left (or the part can't be cut): one plain answer, from the whole photo again
      // (a throwaway chat holds nothing of the passes before).
      r = await o.ask(answerNowPrompt(o.question), o.image, shown);
      if (parseLook(r.text)) {
        r = { ...r, text: NOT_SEEN };
        o.onText(NOT_SEEN);
      }
      break;
    }
    region = next;
    looks++;
    parts.push(regionLabel(region));
    const read = ocrPromptLine(await deps.readText(cut).catch(() => null));
    const more = mayLookAgain(looks, deps.now() - t0, r.stats.totalMs);
    try {
      r = await o.ask(read + closerPrompt(o.question, more), cut, shown);
    } finally {
      deps.done(cut);
    }
  }
  if (looks || spentMs) {
    const ms = Math.round(spentMs + r.stats.totalMs);
    const sizes = parts.join('; ') || 'none given';
    console.log(`[look] closer looks: ${looks} in ${ms} ms (${sizes})`);
  }
  return {
    ...r,
    stats: { ...r.stats, totalMs: spentMs + r.stats.totalMs, ttftMs: spentMs + r.stats.ttftMs },
    looks,
  };
}
