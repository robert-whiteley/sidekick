/**
 * A closer look at a photo. The model sees every photo shrunk (768 px, 140 image tokens: about
 * 570 px of detail), so a small thing in a 12 MP photo is a few blurred pixels to it. With a
 * photo whose original holds more than that, the question's prompt offers one thing: reply only
 * with the box of the part to see better, and that part comes back cut from the original at full
 * detail. The model decides whether and where; no word in the question is read. It may ask
 * again (the next box is inside the part it was just given) while the time budget lasts.
 *
 * Measured against a bigger first look and 2×2 tiles in bench/llm/vision.ts (docs/BENCH.md,
 * "A closer look at photos"). Pure; the loop is closer-look.ts.
 */

/** A part of a picture, as fractions of its width and height (0–1, from the top left). */
export type Region = { x: number; y: number; w: number; h: number };

export const WHOLE: Region = { x: 0, y: 0, w: 1, h: 1 };

/** Longest edge of what the model is handed (ModelImage.kt DEFAULT_MAX_EDGE, Llm.swift). */
export const MODEL_EDGE = 768;
/** At most this many closer looks for one question. */
export const MAX_LOOKS = 3;
/**
 * From the first look's start: another closer look starts only if it is expected to end inside
 * this (a look takes about as long as the pass before it did). The first one asked for is
 * always given: the question has no answer yet. On a Pixel 5 (about 20 s a look) that is one or
 * two; on a phone that looks in 3 s, all three.
 */
export const LOOK_BUDGET_MS = 75_000;
/** A closer-look request is a few tokens; an answer has its own length. */
export const LOOK_WORD = 'LOOK';

/**
 * Whether the original holds more than the model was shown, so a closer look can add detail
 * ([width] × [height] in px; unknown sizes: no).
 */
export function canLookCloser(width: number, height: number): boolean {
  return Math.max(width, height) > MODEL_EDGE;
}

/**
 * The line that goes with a photo question. The box is Gemma's own way of pointing at a part of
 * a picture (ymin xmin ymax xmax on a 0–1000 grid).
 */
export const LOOK_OFFER =
  `If what the question is about is too small or unclear to see in the photo, reply only ` +
  `"${LOOK_WORD} ymin xmin ymax xmax" (the box around it, each 0 to 1000) and you get that part enlarged.\n`;

/** With the enlarged part: the question again, and whether it may ask once more. */
export function closerPrompt(question: string, more: boolean): string {
  return (
    `This is that part of the photo, enlarged. ` +
    (more
      ? `If it is still too small, reply "${LOOK_WORD}" with a box inside this picture. `
      : `Answer now from what you can see. `) +
    `\n${question}`
  );
}

/** When it still asks after the last look it may have: one plain answer, no more looks. */
export function answerNowPrompt(question: string): string {
  return `No closer look is possible. Answer from what you can see in the photo, and say what you could not make out.\n${question}`;
}

const NUM = String.raw`\d+(?:\.\d+)?`;
const LOOK_RE = new RegExp(
  String.raw`^\s*${LOOK_WORD}\b[\s:=([]*(${NUM})[\s,;]+(${NUM})[\s,;]+(${NUM})[\s,;]+(${NUM})[\s)\].]*$`,
);

/**
 * The box a reply asks to see closer, or null when the reply is an answer. Only a reply that is
 * the request and nothing else counts: an answer that begins "LOOK" for another reason is shown
 * as written.
 */
export function parseLook(reply: string): Region | null {
  const m = LOOK_RE.exec(reply);
  if (!m) return null;
  let [y1, x1, y2, x2] = m.slice(1, 5).map(Number);
  // Fractions (0.2 0.4 …) are read as such; otherwise the 0–1000 grid.
  const scale = Math.max(y1, x1, y2, x2) <= 1 ? 1 : 1000;
  [y1, x1, y2, x2] = [y1, x1, y2, x2].map((n) => Math.min(1, Math.max(0, n / scale)));
  const x = Math.min(x1, x2);
  const y = Math.min(y1, y2);
  return { x, y, w: Math.abs(x2 - x1), h: Math.abs(y2 - y1) };
}

/**
 * Whether a reply still being written could turn out to be a closer-look request: its words are
 * held back from the screen and the voice until this is false (a few tokens at most).
 */
export function mayBeLook(soFar: string): boolean {
  const t = soFar.trimStart();
  if (t.length <= LOOK_WORD.length) return LOOK_WORD.startsWith(t);
  return t.startsWith(LOOK_WORD) && /^[\s:=([\d.,;)\]]*$/.test(t.slice(LOOK_WORD.length));
}

/**
 * The part to cut for a box the model gave. The model points roughly (it sees ~570 px), so the
 * box gets a margin of a quarter of its size on each side; it is never smaller than [minFrac] of
 * an edge (below that the cut holds fewer pixels than the model is shown, and only blurs), and
 * never thinner than 1:2, and it stays inside the picture.
 */
export function lookRegion(box: Region, minFrac = 1 / 6): Region {
  const min = Math.min(1, Math.max(minFrac, 0.05));
  let w = Math.max(box.w * 1.5, min);
  let h = Math.max(box.h * 1.5, min);
  w = Math.min(1, Math.max(w, h / 2));
  h = Math.min(1, Math.max(h, w / 2));
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  const x = Math.min(1 - w, Math.max(0, cx - w / 2));
  const y = Math.min(1 - h, Math.max(0, cy - h / 2));
  return { x, y, w, h };
}

/** [inner] is a part of [outer] (itself a part of the whole picture): the same part of the whole. */
export function within(outer: Region, inner: Region): Region {
  return {
    x: outer.x + inner.x * outer.w,
    y: outer.y + inner.y * outer.h,
    w: inner.w * outer.w,
    h: inner.h * outer.h,
  };
}

/**
 * The smallest part worth cutting from a picture [edge] px long: one that still holds half the
 * pixels the model is shown.
 */
export function minFraction(edge: number): number {
  return edge > 0 ? Math.min(1, MODEL_EDGE / 2 / edge) : 1;
}

/**
 * Whether one more closer look may start: [looks] given so far, [elapsedMs] since the first
 * look began, [lastPassMs] how long the pass just ended took (the next is expected to take as
 * long). The first is always given.
 */
export function mayLookAgain(looks: number, elapsedMs: number, lastPassMs: number): boolean {
  if (looks === 0) return true;
  if (looks >= MAX_LOOKS) return false;
  return elapsedMs + lastPassMs <= LOOK_BUDGET_MS;
}

/** How much of the picture's area a part is, for the log (a count, never content). */
export const regionLabel = (r: Region) =>
  `${Math.round(r.w * 100)}%×${Math.round(r.h * 100)}% at ${Math.round(r.x * 100)},${Math.round(r.y * 100)}`;

/**
 * Said with a question that comes with several photos (the model gets them in the order they
 * were added), so "the second one" means something.
 */
export function severalPhotosLine(count: number): string {
  return count > 1 ? `${count} photos come with this, in the order they were added.\n` : '';
}
