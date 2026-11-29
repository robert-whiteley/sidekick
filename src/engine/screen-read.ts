/**
 * The screen the user is asking about (Android, as the default assistant: the assist gesture
 * hands Sidekick a screenshot and, when the app on screen provides it, the text of its views).
 * Kept here as state while a request about it runs, so the screen_text tool can use the exact
 * words on demand: read out loud ("read this screen to me"), or added to a question as plain
 * text. Nothing of it is in any prompt unless the model chose the tool.
 *
 * The words come from the views' own text when Android gave any (exact, in reading order), else
 * from the screenshot, read on the phone (PP-OCR; photo-ocr.ts).
 */
import type { ScreenGrab } from './entry-points';
import { photoTextOrNull } from './photo-ocr';

let current: ScreenGrab | null = null;

/** Set by the chat screen for the request being answered; null when it has no screenshot. */
export function setScreenNow(grab: ScreenGrab | null) {
  current = grab;
}

export const screenNow = () => current;

/** The screen's text asked about: at most this many characters go to the model. */
export const SCREEN_TEXT_MAX = 2500;

/** The view text as lines: blank and repeated neighbouring lines dropped. */
export function tidyScreenText(text: string): string {
  const out: string[] = [];
  for (const raw of text.split('\n')) {
    const line = raw.replace(/\s+/g, ' ').trim();
    if (line && out.at(-1) !== line) out.push(line);
  }
  return out.join('\n');
}

/** The words on [grab]'s screen ('' when there are none to read). */
export async function screenWords(grab: ScreenGrab): Promise<string> {
  const fromViews = tidyScreenText(grab.text);
  if (fromViews) return fromViews;
  return grab.shot ? ((await photoTextOrNull(grab.shot)) ?? '').trim() : '';
}

/** The question with the screen's exact text added (for the screen_text tool's "answer"). */
export function withScreenText(question: string, words: string, max = SCREEN_TEXT_MAX): string {
  const t = words.length > max ? `${words.slice(0, max).trimEnd()}…` : words;
  return `${question}\n\nText on my screen:\n${t}`;
}

export const NO_SCREEN =
  'There is no screen to read. Open Sidekick over the app with the assistant gesture first.';
export const NO_WORDS = "I can't find any words on this screen.";
