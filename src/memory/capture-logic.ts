/**
 * The capture inbox ("Remember this"): things the user hands to Sidekick on purpose, kept as
 * moments of kind 'capture' so they are found by the same memory search as everything else. A
 * capture is a shared text, link or picture, a screenshot the user picked, the text on the
 * clipboard after a tap, or a voice note's words. A picture's own words (OCR) are added by the
 * photo reader (memory/photo-ocr.ts) as a `Read:` line, and dates in it become suggested
 * reminders through the follow-up pass (followups.ts), which the user approves one by one.
 * Pure; tested in __tests__/capture-test.ts.
 */
import { firstUrl } from '@/engine/shared-doc-logic';

export const CAPTURE_KIND = 'capture';

export const CAPTURE_SOURCES = ['share', 'screenshot', 'clipboard', 'voice', 'typed'] as const;
export type CaptureSource = (typeof CAPTURE_SOURCES)[number];

/** How a source is named in the stored text and in the inbox. */
export const SOURCE_LABEL: Record<CaptureSource, string> = {
  share: 'shared',
  screenshot: 'screenshot',
  clipboard: 'copied text',
  voice: 'voice note',
  typed: 'written',
};

/** No more than this much text is kept for one capture (a page or a long copy). */
export const CAPTURE_MAX_CHARS = 4000;

export type CaptureInput = {
  source: CaptureSource;
  /** The words: shared text, the copied text, what was said. */
  text?: string;
  /** A note the user added ("for the trip"). */
  note?: string;
  /** A picture or screenshot (a path in the app's cache), kept so it can be shown and read again. */
  imagePath?: string | null;
  /** The page a link points to, when it is not already in [text]. */
  url?: string;
};

const HEAD = /^Saved \((shared|screenshot|copied text|voice note|written)\)$/;

const clean = (t: string | undefined) => (t ?? '').replace(/\r/g, '').trim();

/**
 * The text a capture is stored as: a first line that names where it came from, then the note, a
 * link, and the words. The model sees it as any memory ("Saved (shared) …").
 */
export function captureText(c: CaptureInput): string {
  const lines = [`Saved (${SOURCE_LABEL[c.source]})`];
  const note = clean(c.note);
  const url = clean(c.url) || (firstUrl(c.text ?? '') ?? '');
  const body = clean(c.text);
  if (note) lines.push(note);
  if (url && !body.includes(url)) lines.push(url);
  if (body) lines.push(body.slice(0, CAPTURE_MAX_CHARS));
  return lines.join('\n');
}

/** Whether there is anything to keep: words, a link or a picture. */
export function hasContent(c: CaptureInput): boolean {
  return !!(clean(c.text) || clean(c.note) || clean(c.url) || c.imagePath);
}

export type ParsedCapture = {
  source: CaptureSource;
  /** What to show as the item's name: its first words. */
  title: string;
  /** The rest, with the picture's `Read:` line when it has one. */
  body: string;
  url: string | null;
};

const clip = (t: string, max: number) => {
  const s = t.replace(/\s+/g, ' ').trim();
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
};

/** A stored capture's parts, for the inbox list. */
export function parseCapture(text: string): ParsedCapture {
  const [first = '', ...rest] = text.split('\n');
  const head = HEAD.exec(first.trim());
  const source =
    CAPTURE_SOURCES.find((s) => SOURCE_LABEL[s] === head?.[1]) ??
    (head ? 'share' : ('typed' as CaptureSource));
  const lines = (head ? rest : [first, ...rest]).map((l) => l.trim()).filter(Boolean);
  const read = lines.find((l) => l.startsWith('Read: '));
  const words = lines.filter((l) => l !== read && !l.startsWith('Seen: '));
  const url = firstUrl(text) ?? null;
  const title = clip(words[0] ?? (read ? read.slice(6).replace(/^"|"$/g, '') : ''), 80);
  return {
    source,
    title: title || 'Picture',
    body: clip([...words.slice(1), read ?? ''].filter(Boolean).join(' '), 200),
    url,
  };
}

/** What the follow-up pass reads of a capture: the words, never the line that says where it came from. */
export function captureForFollowups(text: string): string | null {
  const lines = text.split('\n');
  const rest = HEAD.test((lines[0] ?? '').trim()) ? lines.slice(1) : lines;
  return rest.join('\n').trim() || null;
}

/** Whether a capture of the same words is already in the inbox (the same share tapped twice). */
export function sameCapture(a: string, b: string): boolean {
  const n = (t: string) => t.replace(/\s+/g, ' ').trim().toLowerCase();
  return n(a) === n(b);
}
