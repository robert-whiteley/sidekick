/**
 * The chat is one continuous conversation, but opening it after a while is like starting a new
 * session: the screen is clean (the greeting and the box), while everything said stays in the
 * model's context and in memory. "Earlier conversation" (or a search, or a quoted line under an
 * answer) brings the past back, with a heading for each day. Pure; tested in fresh-view-test.ts.
 */
import { dateLocale, t } from '@/i18n';
import { dayHeading, startOfDay } from '@/features/memory/timeline-logic';

import type { ChatMessage } from './chat-logic';

const HOUR = 3_600_000;
/** This long since the last exchange: the chat opens clean. */
export const FRESH_GAP_MS = 4 * HOUR;
/** A new calendar day opens clean after a shorter gap (not a late-night chat past midnight). */
export const FRESH_NEW_DAY_GAP_MS = 1 * HOUR;

/** The chat opens clean: it was last used a few hours ago, or on another day a while ago. */
export function isFreshView(lastAt: number | undefined, now: number): boolean {
  if (lastAt === undefined || !Number.isFinite(lastAt) || lastAt > now) return false;
  const gap = now - lastAt;
  if (gap >= FRESH_GAP_MS) return true;
  return gap >= FRESH_NEW_DAY_GAP_MS && startOfDay(lastAt) !== startOfDay(now);
}

/**
 * What the chat shows when it opens, from the time of the newest exchange the model remembers
 * (the saved chat state, read without a database query): clean, or the usual last exchanges.
 */
export function openingView(lastAt: number | undefined, now: number): 'fresh' | 'recent' {
  return isFreshView(lastAt, now) ? 'fresh' : 'recent';
}

/**
 * The opening view once the newest saved message is known too: the saved chat state can be empty
 * or stale (cleared, absorbed into the summary), so the newest message on disk also counts.
 */
export function openingViewOf(
  stateAt: number | undefined,
  newestMessageAt: number | undefined,
  now: number,
): 'fresh' | 'recent' {
  const times = [stateAt, newestMessageAt].filter((t): t is number => t !== undefined);
  return openingView(times.length ? Math.max(...times) : undefined, now);
}

/** The newest time among turns (undefined when there are none). */
export function lastTurnAt(turns: readonly { at: number }[]): number | undefined {
  let last: number | undefined;
  for (const t of turns) if (last === undefined || t.at > last) last = t.at;
  return last;
}

/** Messages from [from] on (a clean view hides what came before it); null shows all. */
export function visibleFrom<T extends { at: number }>(items: T[], from: number | null): T[] {
  return from === null ? items : items.filter((m) => m.at >= from);
}

/**
 * The heading before a message that starts a new day ("Yesterday", "Mon 3 Nov"): the key of each
 * such message. The first message gets one unless it is from today.
 */
export function dayHeadings(
  items: { key: string; at: number }[],
  now: number = Date.now(),
): Map<string, string> {
  const out = new Map<string, string>();
  let prev: number | undefined;
  const today = new Date(now);
  for (const it of items) {
    const day = startOfDay(it.at);
    if (day !== prev && !(prev === undefined && day === startOfDay(today)))
      out.set(it.key, dayHeading(it.at, today));
    prev = day;
  }
  return out;
}

/** The day word in the phone's language ("Yesterday", "Hier"), a date for older days. */
function dayWord(at: number, now: number): string {
  const days = Math.round((startOfDay(now) - startOfDay(at)) / 86_400_000);
  if (days === 0 || days === 1) {
    try {
      const w = new Intl.RelativeTimeFormat(dateLocale(), { numeric: 'auto' }).format(-days, 'day');
      return w.charAt(0).toLocaleUpperCase() + w.slice(1);
    } catch {
      // no Intl relative words: the English ones below
    }
  }
  return dayHeading(at, new Date(now));
}

/**
 * The divider between the earlier conversation and this one: a rule with when the earlier chat
 * ended ("Yesterday, 18:21", "Mon 8 Dec, 16:05", "Today, 14:10"). Null when nothing came before
 * [sessionStart] (or the chat has not been opened to it).
 */
export function sessionDivider(
  items: readonly { at: number }[],
  sessionStart: number | null,
  now: number,
): { at: number; label: string } | null {
  if (sessionStart === null) return null;
  let prev: number | undefined;
  for (const m of items)
    if (m.at < sessionStart && (prev === undefined || m.at > prev)) prev = m.at;
  if (prev === undefined) return null;
  const clock = new Date(prev).toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  });
  return { at: sessionStart, label: `${dayWord(prev, now)}, ${clock}` };
}

/** The divider at the top of an Off the record view: "Off the record · 14:10". */
export function offRecordDivider(at: number): string {
  const clock = new Date(at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  return t('Off the record · {time}', { time: clock });
}

/** The message a recalled exchange shows as: the answer (the question when it has no answer). */
export function messageOfMoment(msgs: ChatMessage[], momentId: number): ChatMessage | undefined {
  return (
    msgs.find((m) => m.momentId === momentId && m.role === 'assistant') ??
    msgs.find((m) => m.momentId === momentId)
  );
}

/**
 * Keeps the view where it is when earlier messages appear above it ("Earlier conversation", older
 * history on pull-down). [hold] with the offset and content height before; when the content has
 * grown, [settle] gives the offset that shows exactly what was on screen: the user scrolls up
 * themselves to read what came before. (The list's own maintainVisibleContentPosition anchored
 * on the "Earlier conversation" row at the top, which carried the view to the oldest message.)
 */
export class ScrollAnchor {
  private held: { y: number; h: number } | null = null;
  hold(y: number, contentHeight: number) {
    this.held = { y, h: contentHeight };
  }
  get active() {
    return this.held !== null;
  }
  cancel() {
    this.held = null;
  }
  /** The offset to scroll to now that the content is [contentHeight] tall; null: nothing to do yet. */
  settle(contentHeight: number): number | null {
    const held = this.held;
    if (!held || contentHeight === held.h) return null;
    this.held = null;
    return Math.max(0, held.y + (contentHeight - held.h));
  }
}

/** Pages of history fetched at most for one jump (a year of chat is far fewer). */
export const MAX_JUMP_PAGES = 40;

/**
 * Older exchanges, page by page, until the one saved as [momentId] is among them: the messages to
 * put before [have] (not already there), and whether it was found. [page] gives the exchanges
 * saved before a time, oldest first; empty means there is nothing older.
 */
export async function loadUntilMoment(
  momentId: number,
  have: ChatMessage[],
  page: (before?: number) => Promise<ChatMessage[]>,
  maxPages = MAX_JUMP_PAGES,
): Promise<{ found: boolean; older: ChatMessage[] }> {
  const ids = new Set(have.map((m) => m.id));
  let older: ChatMessage[] = [];
  let found = !!messageOfMoment(have, momentId);
  let before = oldestMomentAt(have);
  for (let i = 0; !found && i < maxPages; i++) {
    if (before === undefined) before = Number.MAX_SAFE_INTEGER;
    const h = await page(before);
    const fresh = h.filter((m) => !ids.has(m.id));
    if (!h.length || !fresh.length) break;
    for (const m of fresh) ids.add(m.id);
    older = [...fresh, ...older];
    found = !!messageOfMoment(fresh, momentId);
    before = Math.min(...fresh.map((m) => m.at));
  }
  return { found, older };
}

const oldestMomentAt = (msgs: ChatMessage[]): number | undefined => {
  let oldest: number | undefined;
  for (const m of msgs)
    if (m.momentId != null && (oldest === undefined || m.at < oldest)) oldest = m.at;
  return oldest;
};

/** A line of the chat history search: the exchange and where the words matched. */
export type ChatHit = { momentId: number; at: number; question: string; answer: string };

const QA = /^Q: ([\s\S]*?)\nA: ([\s\S]*)$/;

/** A saved exchange ("Q: …\nA: …") as a search hit; undefined for anything else. */
export function chatHitOf(row: { id: number; at: number; text: string }): ChatHit | undefined {
  const m = QA.exec(row.text);
  return m
    ? { momentId: row.id, at: row.at, question: m[1].trim(), answer: m[2].trim() }
    : undefined;
}

/** A short quote from [text], about [max] characters, cut at a word and ended with "…". */
export function quoteOf(text: string, max = 110): string {
  const t = text
    .replace(/[*_`#>]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const space = cut.lastIndexOf(' ');
  return `${cut.slice(0, space > max * 0.6 ? space : max).trimEnd()}…`;
}

/** The part of [text] around the first of [words] it holds, as a search result's snippet. */
export function snippetAround(text: string, words: string[], max = 120): string {
  const t = text.replace(/\s+/g, ' ').trim();
  const lower = t.toLowerCase();
  const at = words.map((w) => lower.indexOf(w.toLowerCase())).filter((i) => i >= 0)[0];
  if (at === undefined || t.length <= max) return quoteOf(t, max);
  const start = Math.max(0, at - 30);
  const s = t.slice(start, start + max);
  return `${start > 0 ? '…' : ''}${s.trim()}${start + max < t.length ? '…' : ''}`;
}

/** The chat's one jump channel: a quoted line under an answer asks, the chat screen scrolls. */
type JumpListener = (momentId: number) => void;
let jumpListener: JumpListener | null = null;

export function onJumpRequest(l: JumpListener): () => void {
  jumpListener = l;
  return () => {
    if (jumpListener === l) jumpListener = null;
  };
}

/** Asks the chat to scroll to (and mark) the exchange saved as [momentId]; false: no chat open. */
export function requestJump(momentId: number): boolean {
  if (!jumpListener) return false;
  jumpListener(momentId);
  return true;
}
