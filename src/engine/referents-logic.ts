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
/** The wording in use. */
const REFERENT_STYLE: ReferentStyle = 'clear';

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

/** [list] without what came into the chat in [from, to): that time was deleted. */
export const dropReferentsIn = (list: Referent[], from: number, to: number): Referent[] =>
  list.filter((x) => !(x.at >= from && x.at < to));

/** How long ago, in a few words ("just now", "3 min ago", "2 h ago"). */
export function agoLabel(at: number, now: number): string {
  const m = Math.max(0, Math.round((now - at) / 60_000));
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`;
}

/** How the list is worded (compared in bench/llm, docs/BENCH.md). */
export type ReferentStyle = 'plain' | 'clear' | 'example' | 'object' | 'listed';

/** The header and lines around the list's own lines [lines] (newest first, already numbered). */
export function frameReferents(lines: string[], style: ReferentStyle = REFERENT_STYLE): string {
  const body = lines.join('\n');
  switch (style) {
    // What the list means is in the kept sorter prompt (REFERENTS_NOTE, decide-logic.ts), read
    // once: a request reads only the short header and the lines (about 45 tokens less, ~0.8 s on
    // a Pixel 5, every request).
    case 'listed':
      return `Recent in this chat, newest first:\n${body}\n`;
    case 'clear':
      return `The chat dealt with these lately, newest first. "That", "it", "this", "the latest" or a correction ("no, I meant…") in the request means one of them, usually the first:\n${body}\n`;
    case 'example':
      return `The chat dealt with these lately, newest first. "That", "it", "this", "the latest" or a correction ("no, I meant…") in the request means one of them, usually the first:\n${body}\nFor example, "send that" after a photo means the photo; "no, the text" means the text in it.\n`;
    case 'object':
      return `What "that", "it" or "this" can mean (newest first, usually the first):\n${lines.map((l, i) => (i ? l : l.replace(/^1\. /, 'that = '))).join('\n')}\n`;
    default:
      return `Recent in this chat, newest first (what "that", "it" or "the latest" can mean):\n${body}\n`;
  }
}

/** The numbered lines the model reads, newest first; '' when nothing is recent. */
export function referentsLine(list: Referent[], now = Date.now(), style?: ReferentStyle): string {
  // Newest first; the list is kept oldest first, so two things at one instant: the later one first.
  const live = list
    .map((x, i) => ({ x, i }))
    .filter(({ x }) => now - x.at <= REFERENT_LIFE_MS)
    .sort((a, b) => b.x.at - a.x.at || b.i - a.i)
    .map(({ x }) => x);
  if (!live.length) return '';
  return frameReferents(
    live
      .slice(0, REFERENTS_MAX)
      .map((x, i) => `${i + 1}. ${x.kind}, ${agoLabel(x.at, now)}: ${clip(x.gist, GIST_CHARS)}`),
    style,
  );
}

/** Things at most in the list a tool's argument pass reads (the sorter reads REFERENTS_MAX). */
export const FILL_REFERENTS_MAX = 2;

/**
 * The list of recent things ([list], referentsLine) as a tool's argument pass gets it: as the
 * sorter gets it (decide.ts), with a request that replies to the chat's last exchange
 * ([replies]: the reply pass said so), or when no exchange was offered to reply to
 * ([offered] false: the chat idle, a new chat). A request of its own after an exchange is filled
 * from its own words; the list was up to ~100 tokens read before every card.
 *
 * Only its newest FILL_REFERENTS_MAX things: the sorter chose the tool with the whole list, and
 * what the arguments point at ("send that", "text him") is the newest thing or the one before
 * it. With four things after a few requests, a reminder's argument pass read 253 tokens where a
 * new chat's reads about 195 (Pixel 5, 21 Dec: `pass=arguments prefill=253tok/2569ms`).
 */
export const fillRecent = (list: string, offered: boolean, replies: boolean): string => {
  if (!list || (offered && !replies)) return '';
  const lines = list.split('\n');
  let kept = 0;
  return lines.filter((l) => !/^\d+\. /.test(l) || ++kept <= FILL_REFERENTS_MAX).join('\n');
};
