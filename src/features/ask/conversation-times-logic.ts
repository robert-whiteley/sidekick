/**
 * When things were said, for the "Show conversation" panel (LiveConversation): lines heard close
 * together share one time, a fresh conversation gets a divider with the gap before it ("25 min
 * later"), and a new day gets a heading. Recent times read as "just now" / "2 min ago", older
 * ones as the phone's clock ("14:05" or "2:05 pm"). Conversations break where the notes break
 * them (splitConversations), so the panel and the notes agree. Pure; tested.
 */
import { t } from '@/i18n';
import { dayHeading, dayLabel, startOfDay } from '@/features/memory/timeline-logic';
import { splitConversations } from '@/memory/conversation-note-logic';

/** A line this close to the one before it shares that group's time (a burst of talk). */
export const GROUP_GAP_MS = 2 * 60_000;
/** In talk that never pauses, a fresh time at least this often. */
export const GROUP_SPAN_MS = 5 * 60_000;
/** Younger than this: "just now" / "N min ago"; older: clock time. */
export const RELATIVE_MS = 60 * 60_000;
/** Relative times change at most this often on screen (battery: no faster timer). */
export const TICK_MS = 60_000;

const MIN = 60_000;

export type Row<T> =
  | { kind: 'day'; key: string; label: string }
  | { kind: 'break'; key: string; label: string; a11y: string }
  /** [time]: shown at the start of a group, else null. [spoken]: every line's time, for TalkBack. */
  | { kind: 'line'; key: string; line: T; time: string | null; spoken: string };

/** The phone's clock time: [hour12] from the phone's 24-hour setting, else the locale's own. */
export function clockTime(at: number, hour12?: boolean): string {
  return new Date(at).toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
    ...(hour12 === undefined ? {} : { hour12 }),
  });
}

/** Short time for the screen: "just now", "4 min ago", then "14:05". */
export function shortTime(at: number, now: number, hour12?: boolean): string {
  const age = now - at;
  if (age < MIN) return t('just now');
  if (age < RELATIVE_MS) return t('{n} min ago', { n: Math.floor(age / MIN) });
  return clockTime(at, hour12);
}

/** The same time in words for TalkBack: "4 minutes ago", "at 14:05", "yesterday at 14:05". */
export function spokenTime(at: number, now: number, hour12?: boolean): string {
  const age = now - at;
  if (age < MIN) return t('just now');
  if (age < RELATIVE_MS) {
    const m = Math.floor(age / MIN);
    return m === 1 ? t('1 minute ago') : t('{n} minutes ago', { n: m });
  }
  const clock = clockTime(at, hour12);
  const day = dayLabel(at, new Date(now));
  if (day === 'Today') return t('at {time}', { time: clock });
  if (day === 'Yesterday') return t('yesterday at {time}', { time: clock });
  return t('{day} at {time}', { day: dayHeading(at, new Date(now)), time: clock });
}

/** A gap as the divider says it: "25 min later", "1 h 20 min later" (and in full words). */
export function gapLabel(ms: number): { label: string; spoken: string } {
  const mins = Math.max(1, Math.round(ms / MIN));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  const minutes = (n: number) => (n === 1 ? t('1 minute') : t('{n} minutes', { n }));
  const hours = (n: number) => (n === 1 ? t('1 hour') : t('{n} hours', { n }));
  if (!h)
    return { label: t('{n} min later', { n: m }), spoken: t('{span} later', { span: minutes(m) }) };
  return {
    label: m ? t('{h} h {m} min later', { h, m }) : t('{h} h later', { h }),
    spoken: m
      ? t('{hours} {minutes} later', { hours: hours(h), minutes: minutes(m) })
      : t('{span} later', { span: hours(h) }),
  };
}

/**
 * The panel's rows, oldest first: day headings, conversation dividers and the lines, each line
 * with its group's time (first line of a group only) and its own time in words.
 * Day headings show only when the lines are not all from today (a lone "Today" wastes the
 * small panel); a new day replaces the divider, as the heading already marks the break.
 */
export function conversationRows<T extends { at: number }>(
  lines: T[],
  now: number,
  hour12?: boolean,
): Row<T>[] {
  const rows: Row<T>[] = [];
  if (!lines.length) return rows;
  const today = startOfDay(now);
  const headings = startOfDay(lines[0].at) !== today;
  let day = NaN;
  let prev: T | null = null;
  let groupStart = -Infinity;
  for (const conv of splitConversations(lines)) {
    conv.lines.forEach((l, i) => {
      const d = startOfDay(l.at);
      let fresh = false;
      if (d !== day) {
        if (headings || !Number.isNaN(day)) {
          rows.push({ kind: 'day', key: `day-${d}`, label: dayHeading(l.at, new Date(now)) });
        }
        day = d;
        fresh = true;
      } else if (i === 0 && prev) {
        const gap = gapLabel(l.at - prev.at);
        rows.push({
          kind: 'break',
          key: `break-${l.at}`,
          label: gap.label,
          a11y: t('New conversation, {gap}', { gap: gap.spoken }),
        });
        fresh = true;
      }
      if (fresh || !prev || l.at - prev.at >= GROUP_GAP_MS || l.at - groupStart >= GROUP_SPAN_MS) {
        groupStart = l.at;
        fresh = true;
      }
      rows.push({
        kind: 'line',
        key: `line-${l.at}`,
        line: l,
        time: fresh ? shortTime(l.at, now, hour12) : null,
        spoken: spokenTime(l.at, now, hour12),
      });
      prev = l;
    });
  }
  return rows;
}

/**
 * When the times on screen should next be redrawn: in [TICK_MS] while any line still reads as
 * "N min ago", else null (every line shows its clock time), so no timer runs at all.
 */
export function nextTickIn(lines: { at: number }[], now: number): number | null {
  return lines.some((l) => now - l.at < RELATIVE_MS) ? TICK_MS : null;
}
