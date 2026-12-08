/**
 * What "that", "it", "this", "the latest one" or "no, I meant the other" can mean: the few
 * things the chat dealt with lately, newest first, as one short line each (kind, time, gist).
 * The model reads the list with the request and picks the one meant (decide-logic.ts, tools-logic.ts
 * fillPrompt); no word of the request is matched here. Code only keeps the list in time order and
 * short. Pure; the chat's state is in referents.ts.
 */

export type Referent = {
  /** What it is: photo, file, answer, a tool's name for what it said (messages, calendar, ...). */
  kind: string;
  /** When it came into the chat (ms). */
  at: number;
  /** One line about it: what was asked and said, or the file's name. */
  gist: string;
  /** Its picture or file in the app's storage, when it has one (what a follow-up looks at again). */
  path?: string;
};

/** Most things listed: each line is read with every request. */
export const REFERENTS_MAX = 4;
/** A thing is dropped from the list after this long. */
export const REFERENT_LIFE_MS = 2 * 3_600_000;
const GIST_CHARS = 90;

const clip = (t: string, n: number) => {
  const one = t.replace(/\s+/g, ' ').trim();
  return one.length > n ? `${one.slice(0, n - 1)}…` : one;
};

/** [list] with [r] added as the newest; same-kind older entries with the same gist are replaced. */
export function addReferent(list: Referent[], r: Referent, now = r.at): Referent[] {
  return [...list.filter((x) => !(x.kind === r.kind && x.gist === r.gist)), r]
    .filter((x) => now - x.at <= REFERENT_LIFE_MS)
    .sort((a, b) => a.at - b.at)
    .slice(-REFERENTS_MAX);
}

/** How long ago, in a few words ("just now", "3 min ago", "2 h ago"). */
export function agoLabel(at: number, now: number): string {
  const m = Math.max(0, Math.round((now - at) / 60_000));
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`;
}

/** The numbered lines the model reads, newest first; '' when nothing is recent. */
export function referentsLine(list: Referent[], now = Date.now()): string {
  const live = list.filter((x) => now - x.at <= REFERENT_LIFE_MS).sort((a, b) => b.at - a.at);
  if (!live.length) return '';
  const lines = live
    .slice(0, REFERENTS_MAX)
    .map((x, i) => `${i + 1}. ${x.kind}, ${agoLabel(x.at, now)}: ${clip(x.gist, GIST_CHARS)}`);
  return `Recent in this chat, newest first (what "that", "it" or "the latest" can mean):\n${lines.join('\n')}\n`;
}
