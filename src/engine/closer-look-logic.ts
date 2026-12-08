/**
 * A closer look at a photo. The model sees every photo shrunk (768 px, 140 image tokens: about
 * 570 px of detail), so a small thing in a 12 MP photo is a few blurred pixels to it. With a
 * photo whose original holds more than that, the question's prompt offers one thing: reply only
 * LOOK, and the photo comes back enlarged, as its four parts cut from the original at full
 * detail. If the thing is still too small, the model names the part it is in (LOOK 2) and gets
 * that part's four parts, while the time budget lasts. The model decides whether to look and
 * which part to follow; no word in the question is read.
 *
 * Why parts and not a box the model draws: asked for a box, the model pointed at the wrong
 * place seven times in nine, because what it needs to see closer is what it cannot see
 * (bench/llm/vision.ts; docs/BENCH.md, "A closer look at photos"). Pure; the loop is
 * closer-look.ts.
 */

/** A part of a picture, as fractions of its width and height (0–1, from the top left). */
export type Region = { x: number; y: number; w: number; h: number };

export const WHOLE: Region = { x: 0, y: 0, w: 1, h: 1 };

/** Longest edge of what the model is handed (ModelImage.kt DEFAULT_MAX_EDGE, Llm.swift). */
export const MODEL_EDGE = 768;
/** At most this many closer looks for one question (each doubles the detail: 2×, 4×, 8×). */
export const MAX_LOOKS = 3;
/**
 * From the first look's start: another closer look starts only if it is expected to end inside
 * this (a look takes about as long as the one before it did). The first one asked for is always
 * given: the question has no answer yet. A look is four pictures, so on a slow phone that is
 * one look; on a fast one, all three.
 */
export const LOOK_BUDGET_MS = 75_000;
/** A closer-look request is one word; an answer has its own length. */
export const LOOK_WORD = 'LOOK';

/**
 * Each of the four parts covers this much of the picture's width and height: a little more
 * than half, so a thing on the middle line is whole in at least one part.
 */
export const PART_SHARE = 0.55;

/** The four parts of a picture, in the order they are numbered and handed over. */
export const PARTS: readonly Region[] = [0, 1, 2, 3].map((i) => ({
  x: i % 2 ? 1 - PART_SHARE : 0,
  y: i > 1 ? 1 - PART_SHARE : 0,
  w: PART_SHARE,
  h: PART_SHARE,
}));

/**
 * Whether a picture's parts would show more than the model has seen of it: a part must hold
 * clearly more pixels than the share of the shrunk picture it was ([width] × [height] of the
 * original, or of the part last looked at; unknown sizes: no).
 */
export function canLookCloser(width: number, height: number): boolean {
  return Math.max(width, height) * PART_SHARE >= MODEL_EDGE * 0.75;
}

/** The line that goes with a photo question. */
export const LOOK_OFFER =
  `If what the question is about is too small or unclear to see in the photo, reply only ` +
  `"${LOOK_WORD}" and you get the photo enlarged.\n`;

/** With the four enlarged parts: the question again, and whether it may ask once more. */
export function closerPrompt(question: string, more: boolean): string {
  return (
    `These four pictures are the same photo enlarged: 1 its top left, 2 top right, ` +
    `3 bottom left, 4 bottom right. ` +
    (more
      ? `If it is still too small, reply only "${LOOK_WORD}" and the number of the picture it is in. `
      : `Answer now from what you can see. `) +
    `\n${question}`
  );
}

/** When it still asks after the last look it may have: one plain answer, no more looks. */
export function answerNowPrompt(question: string): string {
  return `No closer look is possible. Answer from what you can see in the photo, and say what you could not make out.\n${question}`;
}

/**
 * A reply that asked for a closer look where none can be given (no photo with this question, or
 * one too small to enlarge): the model's chat keeps its earlier LOOK replies, and a later
 * question without a photo was answered with the bare word (android-emu video_signs L8, 7 Dec).
 */
export function noLookPrompt(question: string, photo: boolean): string {
  return photo
    ? answerNowPrompt(question)
    : `There is no photo to enlarge. Answer in words.\n${question}`;
}

/** What may follow LOOK in a request: a number, with punctuation or the word for a part. */
const AFTER = String.raw`(?:[\s:=#([.,;)\]\d]|part|picture)*`;
/** The reply's first line is the request (the model sometimes adds a sentence under it). */
const FIRST_LINE = new RegExp(String.raw`^\s*${LOOK_WORD}\b(${AFTER})(?:\n|$)`, 'i');
/** Or it ends with one, after saying it cannot see the thing. */
const LAST_WORDS = new RegExp(String.raw`(?:[.!?]|\n)\s*${LOOK_WORD}\b(${AFTER})$`);

/** A closer look asked for: `part` is the picture named (1–4), or null when none was. */
export type Look = { part: number | null };

/**
 * The closer look a reply asks for, or null when the reply is an answer. A reply counts when
 * its first line is LOOK (in capitals) with at most a number, or when it ends that way; an
 * answer that begins "Look at the top left: a robin" is shown as written.
 */
export function parseLook(reply: string): Look | null {
  const text = reply.trimEnd();
  const first = FIRST_LINE.exec(text);
  const m = first && text.trimStart().startsWith(LOOK_WORD) ? first : LAST_WORDS.exec(text);
  if (!m) return null;
  const numbers = m[1].match(/\d+/g) ?? [];
  const n = numbers.length === 1 ? Number(numbers[0]) : 0;
  return { part: n >= 1 && n <= PARTS.length ? n : null };
}

/**
 * Whether a reply still being written could turn out to be a closer-look request: its words are
 * held back from the screen and the voice until this is false (a few tokens at most). Once the
 * first line is a request, what follows it is never shown.
 */
export function mayBeLook(soFar: string): boolean {
  const t = soFar.trimStart();
  if (t.length <= LOOK_WORD.length) return LOOK_WORD.startsWith(t);
  if (!t.startsWith(LOOK_WORD)) return false;
  const line = t.slice(LOOK_WORD.length).split('\n')[0];
  // Numbers and marks, and "part" or "picture" (which may still be half written).
  return line
    .toLowerCase()
    .split(/[\s:=#([.,;)\]\d]+/)
    .every((w) => w === '' || 'part'.startsWith(w) || 'picture'.startsWith(w));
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

/** The four parts of [region], as parts of the whole picture. */
export const partsOf = (region: Region): Region[] => PARTS.map((p) => within(region, p));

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

/** How much of the picture a part is and where, for the log (numbers, never content). */
export const regionLabel = (r: Region) =>
  `${Math.round(r.w * 100)}%×${Math.round(r.h * 100)}% at ${Math.round(r.x * 100)},${Math.round(r.y * 100)}`;

/**
 * Said with a question that comes with several photos (the model gets them in the order they
 * were added), so "the second one" means something.
 */
export function severalPhotosLine(count: number): string {
  return count > 1 ? `${count} photos come with this, in the order they were added.\n` : '';
}
