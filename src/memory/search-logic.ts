/** Pure pieces of memory search; tested. */
import { parseTimeRange } from './time-range';

/** How a question and its answer are saved as one memory (store.ts rememberExchange). */
export const exchangeText = (question: string, answer: string) => `Q: ${question}\nA: ${answer}`;

/** The question side of a saved exchange (exchangeText): what the owner asked or told. */
export function askedPart(exchange: string): string {
  const end = exchange.indexOf('\nA: ');
  const q = end >= 0 ? exchange.slice(0, end) : exchange;
  return q.replace(/^Q: /, '').trim();
}

/**
 * Memory notes without the chat's own exchanges that the model's chat already holds word for
 * word ([held]: their saved text). Such a note is a clipped copy of what the model has in full,
 * and it answered from the copy: asked a detail of its own story, it said the note did not say.
 */
export function withoutHeld<T extends { kind: string; text: string }>(
  moments: T[],
  held: string[],
): T[] {
  const own = new Set(held);
  return moments.filter((m) => !(m.kind === 'answer' && own.has(m.text)));
}

/** Reciprocal rank fusion: merges ranked id lists (vector, keyword) into one ranking. */
export function fuseRankings(lists: number[][], k = 60): number[] {
  const score = new Map<number, number>();
  for (const list of lists) {
    list.forEach((id, rank) => score.set(id, (score.get(id) ?? 0) + 1 / (k + rank + 1)));
  }
  return [...score.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);
}

/** Turns a question into a safe FTS5 query: significant words, OR-ed, prefix-matched. */
const STOP = new Set(
  'a an and are as at be but by did do does for from had has have he her his how i in is it me my of on or our she so that the their them they this to was we were what when where which who why with you your'.split(
    ' ',
  ),
);
export function ftsQuery(q: string): string | null {
  const words = q
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOP.has(w));
  if (!words.length) return null;
  return words.map((w) => `"${w}"*`).join(' OR ');
}

/** "5 minutes ago", "a few hours ago", "a couple of days ago". */
export const AGO = /\b(an?|\d+|(?:a )?(?:couple(?: of)?|few)|several) (minute|hour|day)s? ago\b/;

/** Time window implied by the question ("this morning", "last Tuesday", "2 hours ago"…), or null. */
export function timeWindow(q: string, now: Date): { from: number; to: number } | null {
  const r = parseTimeRange(q, now);
  return r ? { from: r.from, to: r.to } : null;
}

/** Prompt formats EmbeddingGemma 2 was trained with. */
export const embedQuery = (q: string) => `task: search result | query: ${q}`;
export const embedDocument = (t: string) => `title: none | text: ${t}`;

const TOO_LONG = /sequence length \((\d+)\) exceeds maximum supported signature length \((\d+)\)/;

/**
 * Vectors for [texts], shortening any the embedder can't take: EmbeddingGemma reads at most 1024
 * tokens, and one longer memory failed its whole batch, every time, so no new memory got a vector
 * and search by meaning failed with it (phone check, 28 Nov: "1877 exceeds 1024"). A long text
 * keeps its start, cut in proportion to how far over it is.
 */
export async function embedFitting(
  embed: (texts: string[]) => Promise<number[][]>,
  texts: string[],
): Promise<number[][]> {
  try {
    return await embed(texts);
  } catch (e) {
    if (!TOO_LONG.test(String(e))) throw e;
  }
  const out: number[][] = [];
  for (let t of texts) {
    for (;;) {
      try {
        out.push((await embed([t]))[0]);
        break;
      } catch (e) {
        const m = TOO_LONG.exec(String(e));
        if (!m || t.length < 100) throw e;
        t = t.slice(0, Math.floor((t.length * 0.9 * Number(m[2])) / Number(m[1])));
      }
    }
  }
  return out;
}

/** Stored vectors came from a different embedder file than the current one: re-embed them. */
export const embedderChanged = (stored: string | null, current: string) => stored !== current;

/**
 * How many photo-vector matches join the ranking. Every photo is "nearest" to some question, so
 * only the top few count; inside a time window all candidates are kept (the window filters them).
 */
export const imageHits = (hasTimeWindow: boolean) => (hasTimeWindow ? 200 : 3);

/** Photos embedded per catch-up call: each takes ~1 s on an older phone, and a question waits. */
export const PHOTO_EMBED_BATCH = 8;
/** Notes given a vector in one native call, which nothing can cut short (~0.34 s each on a Pixel 5). */
export const TEXT_EMBED_BATCH = 4;
/** Notes, newest first, given theirs in front of a question's own search. */
export const QUESTION_CATCH_UP = 4;

/**
 * The known name (a place like "Leeds, GB" or a person like "Sam") the question is about, matched
 * on whole words of its first part, longest name first. Null if none is mentioned.
 */
export function mentionedName(question: string, names: string[]): string | null {
  const q = ` ${question.toLowerCase().replace(/[^a-z0-9' ]/g, ' ')} `;
  const byLength = [...new Set(names)]
    .map((n) => ({ n, key: n.split(',')[0].trim().toLowerCase() }))
    .filter((x) => x.key.length >= 2)
    .sort((a, b) => b.key.length - a.key.length);
  return byLength.find((x) => q.includes(` ${x.key} `))?.n ?? null;
}

/** Earlier exchanges of the chat itself a memory answer may be given (searchMemory). */
export const CHAT_RECALL_MAX = 2;

/**
 * The ranked moments a memory search keeps: at most [k]. Sidekick's own text answers are not
 * evidence (recalling them makes an old "I don't know" repeat itself), so they are left out,
 * unless the memory route asks for the chat ([chat]): then up to CHAT_RECALL_MAX of them come
 * after the other notes, so "what did you tell me about cooking chicken" is answered from that
 * earlier exchange and can quote it. Photo answers stay: they describe what was seen.
 */
export function pickRecalled<T extends { kind: string }>(
  ranked: T[],
  k: number,
  chat: boolean,
): T[] {
  const exchanges = chat ? ranked.filter((m) => m.kind === 'answer').slice(0, CHAT_RECALL_MAX) : [];
  return [
    ...ranked.filter((m) => m.kind !== 'answer').slice(0, k - exchanges.length),
    ...exchanges,
  ];
}
