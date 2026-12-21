/**
 * OpenStreetMap's `opening_hours` tag, read and evaluated on the phone: is a place open at a time,
 * when does it close or open next, and what are its hours on a day. Written for Sidekick (the
 * widely used reader, opening_hours.js, is LGPL, so none of it is used: ADR 19).
 *
 * Covers the syntax most places carry (wiki.openstreetmap.org/wiki/Key:opening_hours/specification):
 * `24/7`; rules joined by `;` (a later rule replaces the day), `,` after a time (an added rule) and
 * `||` (a fallback for days no rule before it matched); weekdays and their ranges (`Mo-Fr`, `Fr-Mo`,
 * `Mo,We`), the nth weekday of a month (`Su[1]`, `Mo[-1]`); public holidays (`PH`) through a
 * callback; months, month days and their ranges (`Jan-Mar`, `Dec 24`, `Dec 24-26`, `Dec 24-Jan 02`);
 * years (`2026`, `2026-2027`); times and lists of them (`08:00-12:00,13:00-17:30`), past midnight
 * (`22:00-02:00`, `24:00`), an open end (`17:00+`), sunrise, sunset, dawn and dusk (through a
 * callback); the states `open`, `closed`, `off` and `unknown`; and "comments".
 *
 * Not covered (the parse returns null and the raw tag is given to the model as written): week
 * numbers, Easter, school holidays as a day selector of their own, times with offsets
 * (`sunset-01:00`), repeating times (`10:00-16:00/90`), and anything else unrecognised. A wrong
 * reading is worse than none, so a rule that does not parse fully fails the whole tag.
 *
 * Pure; tested in __tests__/opening-hours-test.ts.
 */

const DAY_MIN = 1440;
const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** A time of day in minutes, or a sun event the caller turns into minutes for a date. */
type TimePoint = number | 'sunrise' | 'sunset' | 'dawn' | 'dusk';
type TimeSpan = { from: TimePoint; to: TimePoint | null; openEnd: boolean };
type State = 'open' | 'closed' | 'unknown';

type Rule = {
  /** How the rule joins the ones before it. */
  join: 'normal' | 'additional' | 'fallback';
  /** Null: every day. */
  days: ((d: Date, ctx: EvalContext) => boolean) | null;
  /** Empty: the whole day. */
  times: TimeSpan[];
  state: State;
  comment?: string;
};

export type OpeningHours = { rules: Rule[]; always: boolean };

/** Sun times for a date in minutes after local midnight (null where the sun does not rise or set). */
export type SunMinutes = { dawn: number; sunrise: number; sunset: number; dusk: number } | null;

export type EvalContext = {
  /** Whether the date is a public holiday where the place is; null: not known. */
  holiday?: (d: Date) => boolean | null;
  sun?: (d: Date) => SunMinutes;
};

// ---------------------------------------------------------------- parsing

/** Splits on `;`, `||` and an added rule's `,` outside quotes. */
function splitRules(text: string): { text: string; join: Rule['join'] }[] {
  const out: { text: string; join: Rule['join'] }[] = [];
  let cur = '';
  let join: Rule['join'] = 'normal';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') quoted = !quoted;
    if (!quoted && c === ';') {
      out.push({ text: cur, join });
      cur = '';
      join = 'normal';
      continue;
    }
    if (!quoted && c === '|' && text[i + 1] === '|') {
      out.push({ text: cur, join });
      cur = '';
      join = 'fallback';
      i++;
      continue;
    }
    // A comma after a time or a state, followed by a day or date selector: an added rule.
    if (!quoted && c === ',') {
      const rest = text.slice(i + 1).trimStart();
      const before = cur.trimEnd();
      const afterTime =
        /(\d\d:\d\d\+?|\+|open|closed|off|unknown|"|sunrise|sunset|dawn|dusk|\))$/i.test(before);
      if (afterTime && SELECTOR_START.test(rest)) {
        out.push({ text: cur, join });
        cur = '';
        join = 'additional';
        continue;
      }
    }
    cur += c;
  }
  if (quoted) throw new Error('unclosed comment');
  out.push({ text: cur, join });
  return out.filter((r) => r.text.trim());
}

const WD = '(Mo|Tu|We|Th|Fr|Sa|Su)';
const MON = '(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)';
const SELECTOR_START = new RegExp(`^(${WD}|PH|SH|${MON}|\\d{4}\\b)`);

const monthIndex = (m: string) => MONTHS.indexOf(m);
const dayIndex = (d: string) => WEEKDAYS.indexOf(d);

type Cursor = { s: string };
function eat(c: Cursor, re: RegExp): RegExpMatchArray | null {
  const m = c.s.match(re);
  if (!m) return null;
  c.s = c.s.slice(m[0].length).trimStart();
  return m;
}

/** "2026" or "2026-2027": the years a rule is for. */
function parseYears(c: Cursor): ((d: Date) => boolean) | null {
  const m = eat(c, /^(\d{4})(?:-(\d{4}))?(?![:\d])/);
  if (!m) return null;
  const a = Number(m[1]);
  const b = m[2] ? Number(m[2]) : a;
  return (d) => d.getFullYear() >= a && d.getFullYear() <= b;
}

/** Months and month days: "Jan-Mar", "Dec 24", "Dec 24-26", "Dec 24-Jan 02", comma lists. */
function parseMonths(c: Cursor): ((d: Date) => boolean) | null {
  const one = new RegExp(
    `^${MON}(?:\\s*(\\d{1,2})(?![:\\d]))?(?:\\s*-\\s*(?:${MON}(?:\\s*(\\d{1,2})(?![:\\d]))?|(\\d{1,2})(?![:\\d])))?`,
  );
  const parts: ((d: Date) => boolean)[] = [];
  for (;;) {
    const m = eat(c, one);
    if (!m) break;
    const m1 = monthIndex(m[1]);
    const d1 = m[2] ? Number(m[2]) : null;
    let m2 = m1;
    let d2: number | null = d1;
    if (m[3]) {
      m2 = monthIndex(m[3]);
      d2 = m[4] ? Number(m[4]) : null;
    } else if (m[5]) {
      d2 = Number(m[5]);
    }
    // A range of whole months, or of days.
    const from = m1 * 100 + (d1 ?? 1);
    const to = m2 * 100 + (d2 ?? 31);
    parts.push((d) => {
      const v = d.getMonth() * 100 + d.getDate();
      return from <= to ? v >= from && v <= to : v >= from || v <= to;
    });
    const save = c.s;
    if (!eat(c, /^,\s*/)) break;
    if (!new RegExp(`^${MON}`).test(c.s)) {
      c.s = save;
      break;
    }
  }
  return parts.length ? (d) => parts.some((p) => p(d)) : null;
}

/** Weekdays, their ranges and nth, and PH / SH: "Mo-Fr,PH", "Su[1]", "Fr-Mo". */
function parseWeekdays(c: Cursor): ((d: Date, ctx: EvalContext) => boolean) | null {
  const item = new RegExp(`^(?:${WD}(?:\\[(-?[1-5])\\])?(?:\\s*-\\s*${WD})?|(PH|SH))`);
  const parts: ((d: Date, ctx: EvalContext) => boolean)[] = [];
  for (;;) {
    const m = eat(c, item);
    if (!m) break;
    if (m[4] === 'PH') {
      parts.push((d, ctx) => ctx.holiday?.(d) === true);
    } else if (m[4] === 'SH') {
      // School holidays are not known on the phone: such a rule never matches.
      parts.push(() => false);
    } else {
      const a = dayIndex(m[1]);
      const b = m[3] ? dayIndex(m[3]) : a;
      const nth = m[2] ? Number(m[2]) : null;
      if (nth !== null && m[3]) throw new Error('nth with a range');
      parts.push((d) => {
        const w = d.getDay();
        const inRange = a <= b ? w >= a && w <= b : w >= a || w <= b;
        if (!inRange) return false;
        if (nth === null) return true;
        if (nth > 0) return Math.ceil(d.getDate() / 7) === nth;
        const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
        return Math.ceil((last - d.getDate() + 1) / 7) === -nth;
      });
    }
    if (!eat(c, /^,\s*/)) break;
  }
  return parts.length ? (d, ctx) => parts.some((p) => p(d, ctx)) : null;
}

const SUN = /^(sunrise|sunset|dawn|dusk)/;
function parsePoint(c: Cursor): TimePoint | null {
  const sun = eat(c, SUN);
  if (sun) {
    // An offset ("sunset-01:00", "(sunset-01:00)") is not covered.
    if (/^[+-]\d/.test(c.s)) throw new Error('sun offset');
    return sun[1] as TimePoint;
  }
  const m = eat(c, /^(\d{1,2}):(\d\d)/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (min > 59 || h > 48) throw new Error('bad time');
  return h * 60 + min;
}

function parseTimes(c: Cursor): TimeSpan[] {
  const out: TimeSpan[] = [];
  for (;;) {
    if (/^\(/.test(c.s)) throw new Error('time with offset');
    const from = parsePoint(c);
    if (from === null) break;
    let to: TimePoint | null = null;
    let openEnd = false;
    if (eat(c, /^-/)) {
      to = parsePoint(c);
      if (to === null) throw new Error('time range end');
      if (/^\//.test(c.s)) throw new Error('repeating time');
    }
    if (eat(c, /^\+/)) openEnd = true;
    if (to === null && !openEnd) throw new Error('a lone time');
    out.push({ from, to, openEnd });
    const save = c.s;
    if (!eat(c, /^,\s*/)) break;
    if (!/^(\d{1,2}:\d\d|sunrise|sunset|dawn|dusk)/.test(c.s)) {
      c.s = save;
      break;
    }
  }
  return out;
}

function parseRule(text: string, join: Rule['join']): Rule {
  const c: Cursor = { s: text.trim() };
  const years = parseYears(c);
  const months = parseMonths(c);
  if (/^week\b/i.test(c.s) || /^easter\b/i.test(c.s)) throw new Error('not covered');
  // "Mo-Fr: 08:00-12:00" is common with a colon after the days.
  const weekdays = parseWeekdays(c);
  eat(c, /^:\s*/);
  const times = parseTimes(c);
  let state: State = 'open';
  const st = eat(c, /^(open|closed|off|unknown)\b/i);
  if (st)
    state =
      st[1].toLowerCase() === 'unknown'
        ? 'unknown'
        : st[1].toLowerCase() === 'open'
          ? 'open'
          : 'closed';
  let comment: string | undefined;
  const cm = eat(c, /^"([^"]*)"/);
  if (cm) {
    comment = cm[1].trim() || undefined;
    // A comment alone says nothing sure about being open.
    if (!st && !times.length) state = 'unknown';
  }
  if (c.s.length) throw new Error(`unread: ${c.s.slice(0, 12)}`);
  if (!years && !months && !weekdays && !times.length && !st && !cm) throw new Error('empty rule');
  const sel = [years, months, weekdays].filter(Boolean) as ((d: Date, x: EvalContext) => boolean)[];
  return {
    join,
    days: sel.length ? (d, x) => sel.every((f) => f(d, x)) : null,
    times,
    state,
    ...(comment ? { comment } : {}),
  };
}

/** The tag read into rules, or null when any part of it is not covered (then use it as written). */
export function parseOpeningHours(raw: string): OpeningHours | null {
  const text = raw.replace(/\s+/g, ' ').trim();
  if (!text) return null;
  if (text === '24/7') return { rules: [], always: true };
  try {
    const rules = splitRules(text).map((r) =>
      r.text.trim() === '24/7'
        ? { join: r.join, days: null, times: [], state: 'open' as State }
        : parseRule(r.text, r.join),
    );
    return { rules, always: false };
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- evaluating

/** A stretch of one day in minutes after its midnight; `to` may run past 24:00. */
type Span = { from: number; to: number; state: State; comment?: string; openEnd?: boolean };

function minutesOf(p: TimePoint, d: Date, ctx: EvalContext): number | null {
  if (typeof p === 'number') return p;
  const sun = ctx.sun?.(d);
  return sun ? sun[p] : null;
}

/** One rule's stretches on a date (the whole day when it gives no times), null if unknowable. */
function ruleSpans(r: Rule, d: Date, ctx: EvalContext): Span[] | null {
  const extra = r.comment ? { comment: r.comment } : {};
  if (!r.times.length) return [{ from: 0, to: DAY_MIN, state: r.state, ...extra }];
  const out: Span[] = [];
  for (const t of r.times) {
    const from = minutesOf(t.from, d, ctx);
    if (from === null) return null;
    let to: number | null;
    if (t.to === null) to = DAY_MIN;
    else {
      to = minutesOf(t.to, d, ctx);
      if (to === null) return null;
      if (to <= from) to += DAY_MIN;
    }
    out.push({ from, to, state: r.state, ...extra, ...(t.openEnd ? { openEnd: true } : {}) });
  }
  return out;
}

/** Takes [cut] out of [spans] (a closed stretch in an added or later rule). */
function subtract(spans: Span[], cut: Span): Span[] {
  const out: Span[] = [];
  for (const s of spans) {
    if (cut.to <= s.from || cut.from >= s.to) {
      out.push(s);
      continue;
    }
    if (s.from < cut.from) out.push({ ...s, to: cut.from });
    if (s.to > cut.to) out.push({ ...s, from: cut.to });
  }
  return out;
}

/** A date's own stretches (not counting the night before's), or null when the tag can't tell. */
function daySpans(h: OpeningHours, d: Date, ctx: EvalContext): Span[] | null {
  if (h.always) return [{ from: 0, to: DAY_MIN, state: 'open' }];
  let spans: Span[] = [];
  let matched = false;
  for (const r of h.rules) {
    if (r.join === 'fallback' && matched) continue;
    if (r.days && !r.days(d, ctx)) continue;
    const own = ruleSpans(r, d, ctx);
    if (own === null) return null;
    if (r.state === 'closed') {
      // "off" for the whole day closes it; with times, only those times close.
      for (const cut of own) spans = subtract(spans, cut);
    } else if (r.join === 'additional') spans = [...spans, ...own];
    else spans = own;
    matched = true;
  }
  return spans;
}

/** Stretches in real time from a day before [from] to [days] days after it, merged. */
function stretches(
  h: OpeningHours,
  from: Date,
  days: number,
  ctx: EvalContext,
): { start: number; end: number; state: State; comment?: string; openEnd?: boolean }[] | null {
  const out: { start: number; end: number; state: State; comment?: string; openEnd?: boolean }[] =
    [];
  for (let k = -1; k <= days; k++) {
    const d = new Date(from.getFullYear(), from.getMonth(), from.getDate() + k);
    const spans = daySpans(h, d, ctx);
    if (spans === null) return null;
    for (const s of spans) {
      if (s.state === 'closed') continue;
      const at = (m: number) =>
        new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, m).getTime();
      out.push({
        start: at(s.from),
        end: at(s.to),
        state: s.state,
        ...(s.comment ? { comment: s.comment } : {}),
        ...(s.openEnd ? { openEnd: true } : {}),
      });
    }
  }
  out.sort((a, b) => a.start - b.start);
  const merged: typeof out = [];
  for (const s of out) {
    const last = merged[merged.length - 1];
    if (last && s.start <= last.end && last.state === s.state && last.comment === s.comment) {
      last.end = Math.max(last.end, s.end);
      if (s.openEnd) last.openEnd = true;
    } else merged.push({ ...s });
  }
  return merged;
}

export type HoursState = {
  /** null: the tag can't tell (unknown state, a sun time not known, a comment only). */
  open: boolean | null;
  /** While open: when it closes (null: open round the clock for the week ahead, or an open end). */
  closes?: Date | null;
  /** While closed: when it opens next within the week ahead (null: not in that week). */
  opens?: Date | null;
  /** The open stretch has no set end ("17:00+"). */
  openEnd?: boolean;
  comment?: string;
};

const LOOK_AHEAD_DAYS = 8;

/** Open or closed at [at], and the next change within about a week. */
export function hoursAt(h: OpeningHours, at: Date, ctx: EvalContext = {}): HoursState {
  const list = stretches(h, at, LOOK_AHEAD_DAYS, ctx);
  if (list === null) return { open: null };
  const t = at.getTime();
  const now = list.find((s) => s.start <= t && t < s.end);
  if (now) {
    const extra = now.comment ? { comment: now.comment } : {};
    if (now.state === 'unknown') return { open: null, ...extra };
    const horizon = new Date(at.getFullYear(), at.getMonth(), at.getDate() + LOOK_AHEAD_DAYS);
    const closes = now.openEnd || now.end >= horizon.getTime() ? null : new Date(now.end);
    return { open: true, closes, ...(now.openEnd ? { openEnd: true } : {}), ...extra };
  }
  const next = list.find((s) => s.start > t && s.state === 'open');
  return { open: false, opens: next ? new Date(next.start) : null };
}

const hhmm = (m: number) =>
  `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/**
 * A day's hours in plain 24-hour times: "08:30-12:00, 13:00-18:00", "closed", "open all day",
 * with "(unknown)" or a comment where the tag says so; null when the tag can't tell.
 */
export function hoursOnDay(h: OpeningHours, d: Date, ctx: EvalContext = {}): string | null {
  const day = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const spans = daySpans(h, day, ctx);
  if (spans === null) return null;
  const shown = spans.filter((s) => s.state !== 'closed').sort((a, b) => a.from - b.from);
  if (!shown.length) return 'closed';
  return shown
    .map((s) => {
      const end = s.to > DAY_MIN ? s.to - DAY_MIN : s.to;
      const whole = s.from === 0 && s.to >= DAY_MIN && !s.openEnd;
      const times = whole
        ? 'open all day'
        : `${hhmm(s.from)}-${s.openEnd ? 'open end' : hhmm(end)}`;
      const said = s.state !== 'unknown' ? times : whole ? 'not known' : `${times} (not known)`;
      return `${said}${s.comment ? ` "${s.comment}"` : ''}`;
    })
    .join(', ');
}
