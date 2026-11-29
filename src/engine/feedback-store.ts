/**
 * Feedback about the app, said or typed in the chat ("the mic button is too small"): kept on the
 * phone only, listed under About → Your feedback, where it can be shared through the phone's
 * share sheet or the feedback email (the user sends it; nothing goes anywhere by itself).
 * Kept in the app's key-value store, so Delete everything removes it with the rest.
 * The list logic is pure; tested in __tests__/feedback-store-test.ts.
 */

type Kv = { kvGet(k: string): string | null; kvSet(k: string, v: string | null): void };
/** The app's key-value store, loaded on use (the list logic above it runs without the phone). */
// eslint-disable-next-line @typescript-eslint/no-require-imports
const kv = (): Kv => require('../../modules/sidekick-native').default as Kv;

export const FEEDBACK_KEY = 'feedback.v1';
/** The newest this many are kept; one entry holds at most this many characters. */
export const FEEDBACK_MAX = 200;
export const FEEDBACK_TEXT_MAX = 2000;

export type FeedbackItem = { id: string; text: string; at: number };

const isItem = (x: unknown): x is FeedbackItem =>
  !!x &&
  typeof (x as FeedbackItem).id === 'string' &&
  typeof (x as FeedbackItem).text === 'string' &&
  typeof (x as FeedbackItem).at === 'number';

export function parseFeedback(raw: string | null): FeedbackItem[] {
  try {
    const v = JSON.parse(raw ?? '') as unknown;
    return Array.isArray(v) ? v.filter(isItem) : [];
  } catch {
    return [];
  }
}

/** [items] with [text] added (oldest first); unchanged when the text is empty. */
export function withFeedback(items: FeedbackItem[], text: string, now: number): FeedbackItem[] {
  const t = text.replace(/\s+/g, ' ').trim().slice(0, FEEDBACK_TEXT_MAX);
  if (!t) return items;
  let id = `fb${now}`;
  for (let n = 1; items.some((x) => x.id === id); n++) id = `fb${now}-${n}`;
  return [...items, { id, text: t, at: now }].slice(-FEEDBACK_MAX);
}

/** The text handed to the share sheet or the email: every entry with its date, oldest first. */
export function feedbackShareText(items: FeedbackItem[]): string {
  return items.map((x) => `${new Date(x.at).toISOString().slice(0, 10)}: ${x.text}`).join('\n');
}

export function listFeedback(): FeedbackItem[] {
  try {
    return parseFeedback(kv().kvGet(FEEDBACK_KEY));
  } catch {
    return [];
  }
}

function save(items: FeedbackItem[]): boolean {
  try {
    kv().kvSet(FEEDBACK_KEY, items.length ? JSON.stringify(items) : null);
    return true;
  } catch (e) {
    console.log(`[feedback] not saved: ${String(e)}`);
    return false;
  }
}

/** Keeps [text]; false when it was empty or couldn't be saved. */
export function addFeedback(text: string, now = Date.now()): boolean {
  const before = listFeedback();
  const next = withFeedback(before, text, now);
  return next !== before && save(next);
}

export function deleteFeedback(id: string) {
  save(listFeedback().filter((x) => x.id !== id));
}

export function clearFeedback() {
  save([]);
}
