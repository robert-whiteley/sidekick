/**
 * How the last researched or looked-up answer was made: the searches, the sites read, whether it
 * found anything. "What sources did you use?", "how did you get that?", "why did that fail?" are
 * about this record, so they are answered at once in the chat from it (the help tool's `sources`
 * part), never handed to a background task and never confused with an older photo or answer.
 * Pure state; the app's single record is kept in memory (a restart starts a new one). Tested in
 * __tests__/answer-record-test.ts.
 */
import type { WebSource } from '@/web/lookup-logic';

export type AnswerRecord = {
  at: number;
  /** What the person asked. */
  question: string;
  /** The search words used, in order. */
  queries: string[];
  /** The sources the answer used. */
  sources: { title: string; site: string; url: string }[];
  /** Pages read in full (research). */
  pagesRead: number;
  /** Nothing usable was found. */
  found: boolean;
};

const siteOf = (s: WebSource): string => {
  try {
    return new URL(s.url).hostname.replace(/^www\./, '');
  } catch {
    return s.name;
  }
};

/** The record for an answer that searched the web, or null when it did not. */
export function recordOf(
  r: { web?: WebSource[]; webQuery?: string; queries?: string[]; pagesRead?: number },
  question: string,
  at: number,
): AnswerRecord | null {
  const queries = [...new Set([...(r.queries ?? []), ...(r.webQuery ? [r.webQuery] : [])])];
  if (!queries.length && !r.web?.length) return null;
  const web = r.web ?? [];
  return {
    at,
    question,
    queries,
    sources: web.slice(0, 12).map((s) => ({ title: s.title, site: siteOf(s), url: s.url })),
    pagesRead: r.pagesRead ?? 0,
    found: web.length > 0,
  };
}

let last: AnswerRecord | null = null;
export const noteRecord = (r: AnswerRecord | null) => {
  if (r) last = r;
};
export const lastRecord = () => last;
export const clearRecord = () => {
  last = null;
};

/** The lines the help tool hands the model to answer a question about the last answer. */
export function recordLines(r: AnswerRecord | null): string[] {
  if (!r)
    return [
      'nothing: no answer here has searched the web or looked anything up yet (say so; do not guess)',
    ];
  const lines = [`The question: ${r.question}`];
  if (r.queries.length) lines.push(`Searches made: ${r.queries.map((q) => `"${q}"`).join(', ')}`);
  if (!r.found) lines.push('Result: nothing usable was found, so no source was used');
  else {
    if (r.pagesRead) lines.push(`Pages read in full: ${r.pagesRead}`);
    for (const s of r.sources) lines.push(`Source: ${s.title} (${s.site}) ${s.url}`);
  }
  return lines;
}
