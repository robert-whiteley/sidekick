/**
 * The optional offline encyclopedia: the opening of each Simple English Wikipedia article in one
 * file on the phone (built by scripts/build-encyclopedia.py), searched there when a question
 * needs a lookup and the internet is off or out of reach. Nothing is sent anywhere. The text is
 * Wikipedia's (CC BY-SA 4.0): every entry used is shown as a source with that licence.
 * Pure; tested in __tests__/encyclopedia-test.ts.
 */
import type { WebSource } from './lookup-logic';

/** Shown as the source's name, so an answer never looks like it came from the internet. */
export const OFFLINE_COPY = 'Wikipedia (offline copy)';
export const OFFLINE_LICENCE = 'CC BY-SA 4.0';
/** Entries handed to the model for one question. */
export const OFFLINE_RESULTS = 4;
/** How much of one entry the model reads. */
const ENTRY_CHARS = 700;

/** Words that say nothing about the subject (the index would match them everywhere). */
const COMMON = new Set(
  'a an and are as at be by did do does for from had has have how in is it its of on or that the their there these this to was were what when where which who whom whose why will with'.split(
    ' ',
  ),
);

/**
 * The search words as an FTS5 query: each word quoted (so no word is read as an operator), any
 * of them may match, the best matches first. Null when no word is left.
 */
export function matchQuery(words: string): string | null {
  const terms = (words.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter(
    (w) => w.length > 1 && !COMMON.has(w),
  );
  const unique = [...new Set(terms)].slice(0, 12);
  return unique.length ? unique.map((w) => `"${w}"`).join(' OR ') : null;
}

/** A match in the title counts ten times one in the text. */
export const SEARCH_SQL =
  'SELECT a.title AS title, a.text AS text FROM find JOIN article a ON a.id = find.rowid ' +
  'WHERE find MATCH ? ORDER BY bm25(find, 10.0, 1.0) LIMIT ?';

export type Entry = { title: string; text: string };

/** Entries as sources: named as the offline copy, linked to the live article, with the licence. */
export function entrySources(entries: Entry[]): WebSource[] {
  return entries.map((e) => ({
    name: OFFLINE_COPY,
    title: e.title,
    url: `https://simple.wikipedia.org/wiki/${encodeURIComponent(e.title.replace(/ /g, '_'))}`,
    text: e.text.length > ENTRY_CHARS ? `${e.text.slice(0, ENTRY_CHARS)}…` : e.text,
    licence: OFFLINE_LICENCE,
  }));
}

export const fromOfflineCopy = (sources: WebSource[]) =>
  sources.length > 0 && sources.every((s) => s.name === OFFLINE_COPY);

/** What the model is told when the entries come from the phone, not from an online search. */
export function offlineContext(sources: WebSource[], snapshot: string): string {
  const lines = sources.map((s) => `- [${s.name}: ${s.title}] ${s.text}`).join('\n');
  const when = /^\d{8}$/.test(snapshot) ? ` saved in ${snapshot.slice(0, 4)}` : '';
  return (
    `No online search ran. An encyclopedia kept on this phone (Simple English Wikipedia${when}, ` +
    `so it may be out of date) has the entries below. Answer from them if they hold the answer ` +
    `and say it is from the offline Wikipedia copy; if they do not, answer from what you know ` +
    `and say you could not check it online:\n${lines}\n`
  );
}
