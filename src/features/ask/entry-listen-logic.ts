/**
 * The listening that opens by itself when Sidekick is entered from outside (the phone's assist
 * key, tile, widget). Nobody pressed the mic, so it is tentative: words go into the field like a
 * dictation, and they are asked on their own only after a real utterance followed by a pause.
 * Pure; tested in __tests__/entry-listen-test.ts.
 *
 * Why (phone, Pixel 5, 15 Dec): opened by the assist key, the mic heard a stray word, and the
 * hands-free end sent it as a message before the typed question.
 */

/** A real utterance is auto-asked once no new word has come for this long. */
export const ENTRY_PAUSE_MS = 1400;
/** Nothing real heard by now: the listening ends quietly (nothing is sent). */
export const ENTRY_GIVE_UP_MS = 6000;
/** A single word counts as speech only when it has this many letters and held on this long. */
export const ENTRY_WORD_MIN_LETTERS = 4;
export const ENTRY_WORD_MIN_SPAN_MS = 400;

const wordsOf = (t: string) => t.trim().split(/\s+/).filter(Boolean);

export type EntryHeard = {
  startedAt: number;
  /** When the first word appeared; null while nothing was heard. */
  firstWordAt: number | null;
  /** When the words last changed. */
  lastWordAt: number | null;
  text: string;
};

/**
 * Whether what was heard is a real utterance rather than a noise fragment. The recognizer gives
 * no confidence, so this goes by size and duration: two or more words, or one longer word that
 * stayed in the transcript for a moment. A short blip that appears once (a click, a breath
 * decoded as "the") is not one.
 */
export function isRealUtterance(
  h: Pick<EntryHeard, 'firstWordAt' | 'lastWordAt' | 'text'>,
): boolean {
  const words = wordsOf(h.text);
  if (words.length >= 2) return true;
  if (words.length === 0 || h.firstWordAt === null || h.lastWordAt === null) return false;
  const letters = words[0].replace(/[^\p{L}\p{N}]/gu, '').length;
  return (
    letters >= ENTRY_WORD_MIN_LETTERS && h.lastWordAt - h.firstWordAt >= ENTRY_WORD_MIN_SPAN_MS
  );
}

export type EntryListenStep =
  | 'wait' // keep listening
  | 'send' // a real utterance and a pause: ask it
  | 'keep' // stop; whatever was heard stays in the field, unsent
  | 'drop'; // stop; nothing worth keeping

/** What the entry listening does now. Never 'send' once the person has touched the field. */
export function entryListenStep(o: {
  heard: EntryHeard;
  now: number;
  /** The person typed in, or focused, the field. */
  engaged: boolean;
}): EntryListenStep {
  const { heard, now } = o;
  const hasWords = wordsOf(heard.text).length > 0;
  if (o.engaged) return hasWords ? 'keep' : 'drop';
  const quietFor = now - (heard.lastWordAt ?? heard.startedAt);
  if (isRealUtterance(heard)) return quietFor >= ENTRY_PAUSE_MS ? 'send' : 'wait';
  if (hasWords) return quietFor >= ENTRY_PAUSE_MS ? 'keep' : 'wait';
  return now - heard.startedAt >= ENTRY_GIVE_UP_MS ? 'drop' : 'wait';
}
