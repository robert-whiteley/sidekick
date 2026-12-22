/**
 * Things worth acting on in a screen's text: dates and times, addresses, tracking numbers, phone
 * numbers, email addresses, web links. Found by patterns in code (no model), shown as cards or
 * buttons, and acted on only after the user taps (a calendar event is a draft card; a link, a
 * call or a map opens in its own app on the tap). The service only read the text: this file never
 * touches the phone. Tests: __tests__/screen-extract-test.ts.
 */
import { hourIn, marksIn, momentsIn, plainText } from '@/memory/moment-words';

export type ExtractKind = 'date' | 'address' | 'tracking' | 'phone' | 'email' | 'link';

export type Extracted = {
  kind: ExtractKind;
  /** As written on the screen. */
  text: string;
  /** date: the moment (ms); */
  at?: number;
  /** date: no time of day was given. */
  allDay?: boolean;
  /** tracking: the carrier's name. */
  carrier?: string;
  /** What opens it: a tracking page, a maps search, tel:, mailto:, the link itself. */
  url?: string;
  /** The line it was found on, for a title. */
  line: string;
};

const MONTHS: Record<string, number> = {
  jan: 0, january: 0, feb: 1, february: 1, mar: 2, march: 2, apr: 3, april: 3, may: 4,
  jun: 5, june: 5, jul: 6, july: 6, aug: 7, august: 7, sep: 8, sept: 8, september: 8,
  oct: 9, october: 9, nov: 10, november: 10, dec: 11, december: 11,
}; // prettier-ignore

const MON =
  '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const WEEKDAY = '(?:mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)[a-z]*\\.?';
const TIME = '(\\d{1,2})(?::(\\d{2}))?\\s*(am|pm|a\\.m\\.|p\\.m\\.)?';

const DAY_FIRST = new RegExp(
  `(?:${WEEKDAY},?\\s+)?\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MON}\\b\\.?(?:,?\\s+(\\d{4}))?`,
  'i',
);
const MONTH_FIRST = new RegExp(
  `(?:${WEEKDAY},?\\s+)?\\b${MON}\\b\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:,?\\s+(\\d{4}))?`,
  'i',
);
const ISO = /\b(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?\b/;
const NUMERIC = /\b(\d{1,2})[/.](\d{1,2})[/.](\d{2,4})\b/;
const TIME_AFTER = new RegExp(`(?:\\bat\\s+|,\\s*|\\s)${TIME}`, 'i');

function clockOn(line: string, from: number): { h: number; m: number } | null {
  const rest = line.slice(from, from + 40);
  // "at 3pm", ", 15:30", " 3:30 pm": the first plausible time right after the date.
  const m = TIME_AFTER.exec(rest);
  if (!m || m.index > 12) return null;
  let h = Number(m[1]);
  const min = m[2] ? Number(m[2]) : 0;
  const ap = m[3]?.toLowerCase().replace(/\./g, '');
  // A bare number with no colon and no am/pm is a day or a year, not a time.
  if (!m[2] && !ap) return null;
  if (min > 59) return null;
  if (ap === 'pm' && h < 12) h += 12;
  if (ap === 'am' && h === 12) h = 0;
  return h <= 23 ? { h, m: min } : null;
}

/** The year a day without one means: this year, or the next when that day has already passed. */
function yearFor(month: number, day: number, now: Date): number {
  const y = now.getFullYear();
  const startOfToday = new Date(y, now.getMonth(), now.getDate()).getTime();
  return new Date(y, month, day).getTime() < startOfToday ? y + 1 : y;
}

/** Dates on one line, each with the time of day that follows it, if any. */
export function datesInLine(line: string, now: Date): Extracted[] {
  const found: Extracted[] = [];
  const add = (
    idx: number,
    len: number,
    y: number,
    mo: number,
    d: number,
    h?: number,
    mi?: number,
  ) => {
    if (mo < 0 || mo > 11 || d < 1 || d > 31) return;
    const date = new Date(y, mo, d, h ?? 0, mi ?? 0);
    if (date.getMonth() !== mo) return;
    let h2 = h;
    let m2 = mi;
    if (h2 === undefined) {
      const c = clockOn(line, idx + len);
      if (c) {
        h2 = c.h;
        m2 = c.m;
      }
    }
    const at = new Date(y, mo, d, h2 ?? 0, m2 ?? 0).getTime();
    found.push({
      kind: 'date',
      text: line.slice(idx, idx + len),
      at,
      allDay: h2 === undefined,
      line,
    });
  };
  let m = DAY_FIRST.exec(line);
  if (m && MONTHS[m[2].toLowerCase()] !== undefined) {
    const mo = MONTHS[m[2].toLowerCase()];
    const d = Number(m[1]);
    add(m.index, m[0].length, m[3] ? Number(m[3]) : yearFor(mo, d, now), mo, d);
  }
  m = MONTH_FIRST.exec(line);
  if (
    m &&
    MONTHS[m[1].toLowerCase()] !== undefined &&
    !found.some((f) => overlaps(line, f.text, m!))
  ) {
    const mo = MONTHS[m[1].toLowerCase()];
    const d = Number(m[2]);
    add(m.index, m[0].length, m[3] ? Number(m[3]) : yearFor(mo, d, now), mo, d);
  }
  m = ISO.exec(line);
  if (m) {
    add(
      m.index,
      m[0].length,
      Number(m[1]),
      Number(m[2]) - 1,
      Number(m[3]),
      m[4] ? Number(m[4]) : undefined,
      m[5] ? Number(m[5]) : undefined,
    );
  }
  m = NUMERIC.exec(line);
  if (m && !ISO.test(line)) {
    // Day first (UK and most of the world) unless the first number can only be a month.
    let a = Number(m[1]);
    let b = Number(m[2]);
    let y = Number(m[3]);
    if (y < 100) y += 2000;
    if (b > 12 && a <= 12) [a, b] = [b, a];
    add(m.index, m[0].length, y, b - 1, a);
  }
  return found.length ? found : datesInAnyLanguage(line, now);
}

/**
 * A date written with its month's name in another language of the app or the phone's own
 * ("18. Dezember um 15:30 Uhr", "le 18 décembre à 15h30", "12月18日 15時"), for a line the
 * English patterns above found no date in (docs/ENGLISH-ONLY-AUDIT.md M24): the month names and
 * the hour marks are the platform's (moment-words.ts), and the clock is one written right beside
 * the date. Only a day of a month: a weekday or "tomorrow" on a screen is not offered as a date.
 */
function datesInAnyLanguage(line: string, now: Date): Extracted[] {
  const plain = plainText(line);
  // Positions are in the plain text; the words are the line's own where the two line up.
  const words = (a: number, b: number) => (plain.length === line.length ? line : plain).slice(a, b);
  const out: Extracted[] = [];
  const marks = marksIn(line);
  for (const m of momentsIn(line, now)) {
    const date = marks.find((k) => k.kind === 'date' && k.a >= m.a && k.b <= m.b);
    if (!date || m.day === null) continue;
    const others = marks.filter(
      (k) => k !== date && (k.kind === 'weekday' || k.kind === 'relative' || k.kind === 'date'),
    );
    // A second day in the same moment's words: not one date.
    if (others.some((k) => k.a >= m.a && k.b <= m.b)) continue;
    const d = new Date(m.day);
    if (date.kind === 'date' && d.getDate() !== date.date) continue;
    const h = m.clock ? (m.half ? hourIn(m.clock, m.half) : m.clock.h) : undefined;
    out.push({
      kind: 'date',
      text: words(date.a, date.b),
      at: new Date(d.getFullYear(), d.getMonth(), d.getDate(), h ?? 0, m.clock?.m ?? 0).getTime(),
      allDay: h === undefined,
      line,
    });
  }
  return out.slice(0, 1);
}

const overlaps = (line: string, text: string, m: RegExpExecArray) =>
  line.indexOf(text) < m.index + m[0].length && line.indexOf(text) + text.length > m.index;

// --- Tracking numbers ---

type Carrier = { name: string; re: RegExp; url: (n: string) => string };

const CARRIERS: Carrier[] = [
  {
    name: 'UPS',
    re: /\b1Z[0-9A-Z]{16}\b/,
    url: (n) => `https://www.ups.com/track?tracknum=${n}`,
  },
  {
    name: 'Royal Mail',
    re: /\b[A-Z]{2}\d{9}GB\b/,
    url: (n) => `https://www.royalmail.com/track-your-item#/tracking-results/${n}`,
  },
  {
    name: 'Amazon',
    re: /\bTBA\d{12}\b/,
    url: () => 'https://www.amazon.com/progress-tracker/package',
  },
  {
    name: 'USPS',
    re: /\b9[2-5]\d{18,24}\b/,
    url: (n) => `https://tools.usps.com/go/TrackConfirmAction?tLabels=${n}`,
  },
  {
    name: 'DHL',
    re: /\b(?:JJD|JVGL)\d{10,20}\b|\b\d{10}\b(?=[^\n]*\bDHL\b)|\bDHL\b[^\n]*?\b(\d{10})\b/,
    url: (n) => `https://www.dhl.com/gb-en/home/tracking.html?tracking-id=${n}`,
  },
  {
    name: 'FedEx',
    re: /\b(?:\d{15}|\d{12})\b(?=[^\n]*\bFedEx\b)|\bFedEx\b[^\n]*?\b(\d{12,15})\b/i,
    url: (n) => `https://www.fedex.com/fedextrack/?trknbr=${n}`,
  },
  {
    name: 'Evri',
    re: /\bH[0-9A-Z]{15}\b(?=[^\n]*\bEvri\b)|\bEvri\b[^\n]*?\b(H[0-9A-Z]{15})\b/i,
    url: (n) => `https://www.evri.com/track-a-parcel/${n}`,
  },
];

/** Tracking numbers on a line: a carrier's own format, or a long number after "tracking". */
export function trackingInLine(line: string): Extracted[] {
  const out: Extracted[] = [];
  for (const c of CARRIERS) {
    const m = c.re.exec(line);
    if (!m) continue;
    const n = (m[1] ?? m[0]).replace(/\s+/g, '');
    const digits = /\d{10,}|^[A-Z0-9]{12,}$/.test(n) ? n : null;
    if (!digits) continue;
    out.push({ kind: 'tracking', text: n, carrier: c.name, url: c.url(n), line });
    return out;
  }
  const g = /\btrack(?:ing)?(?:\s+(?:number|no\.?|id|code))?\s*[:#]?\s*([A-Z0-9]{9,30})\b/i.exec(
    line,
  );
  if (g && /\d{6,}/.test(g[1]))
    out.push({
      kind: 'tracking',
      text: g[1],
      carrier: 'parcel',
      url: `https://parcelsapp.com/en/tracking/${g[1]}`,
      line,
    });
  return out;
}

// --- Phone numbers, email, links ---

const PHONE = /(?<![\w/.-])(\+?\d[\d\s().-]{7,18}\d)(?![\w])/;

/** A phone number: 8 to 15 digits, not a date, a card, a price or a tracking number. */
export function phoneInLine(line: string): Extracted[] {
  const m = PHONE.exec(line);
  if (!m) return [];
  const raw = m[1].trim();
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 8 || digits.length > 15) return [];
  // Dates and times written with digits and separators, and long unbroken runs (cards, orders).
  if (/^\d{1,4}[/.-]\d{1,2}[/.-]\d{1,4}$/.test(raw) || /^\d{4}-\d{2}-\d{2}/.test(raw)) return [];
  if (!/[\s().+-]/.test(raw) && digits.length > 11) return [];
  if (/^0{4,}/.test(digits)) return [];
  return [
    { kind: 'phone', text: raw, url: `tel:${raw.startsWith('+') ? '+' : ''}${digits}`, line },
  ];
}

const EMAIL = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/;
const URL_RE = /\bhttps?:\/\/[^\s<>"')]+[^\s<>"').,;!?]/i;

export const emailInLine = (line: string): Extracted[] => {
  const m = EMAIL.exec(line);
  return m ? [{ kind: 'email', text: m[0], url: `mailto:${m[0]}`, line }] : [];
};

export const linkInLine = (line: string): Extracted[] => {
  const m = URL_RE.exec(line);
  return m ? [{ kind: 'link', text: m[0], url: m[0], line }] : [];
};

// --- Addresses ---

const UK_POSTCODE = /\b[A-Z]{1,2}\d[A-Z\d]?\s?\d[A-Z]{2}\b/;
const US_ZIP = /\b[A-Z]{2}\s+\d{5}(?:-\d{4})?\b/;
const STREET =
  /\b\d{1,5}[A-Za-z]?\s+(?:[A-Z][\w'’-]*\s+){1,4}(?:street|st|road|rd|avenue|ave|lane|ln|drive|dr|close|court|ct|way|place|pl|boulevard|blvd|square|terrace|crescent|gardens|grove|hill|park|row)\b\.?/i;

/**
 * An address: a street line (number, name, street word) or a line with a postcode or ZIP. Joined
 * with the line after it when that one carries the postcode or the town.
 */
export function addressesIn(lines: string[]): Extracted[] {
  const out: Extracted[] = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (l.length > 140) continue;
    const street = STREET.test(l);
    const code = UK_POSTCODE.test(l) || US_ZIP.test(l);
    if (!street && !code) continue;
    // A line that is only a price or a date with a number in front is not a street.
    let text = l.trim();
    if (
      street &&
      !code &&
      lines[i + 1] &&
      lines[i + 1].length < 70 &&
      (UK_POSTCODE.test(lines[i + 1]) || US_ZIP.test(lines[i + 1]))
    )
      text = `${text}, ${lines[++i].trim()}`;
    else if (
      !street &&
      code &&
      i > 0 &&
      STREET.test(lines[i - 1]) === false &&
      lines[i - 1].length < 70 &&
      /^\d/.test(lines[i - 1].trim())
    )
      text = `${lines[i - 1].trim()}, ${text}`;
    out.push({
      kind: 'address',
      text,
      url: `geo:0,0?q=${encodeURIComponent(text)}`,
      line: l,
    });
  }
  return out;
}

// --- Everything ---

export type ExtractLimits = { perKind: number };
const DEFAULT_LIMITS: ExtractLimits = { perKind: 4 };

/** Everything worth acting on, each kind at most [perKind] times, dates in the future first. */
export function extractFromScreen(
  text: string,
  now: Date,
  limits: ExtractLimits = DEFAULT_LIMITS,
): Extracted[] {
  const lines = text
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  const all: Extracted[] = [];
  for (const l of lines) {
    all.push(...datesInLine(l, now), ...trackingInLine(l), ...emailInLine(l), ...linkInLine(l));
    // A phone number is not looked for in a line that is a tracking number or a date.
    if (!all.some((e) => e.line === l && (e.kind === 'tracking' || e.kind === 'date')))
      all.push(...phoneInLine(l));
  }
  all.push(...addressesIn(lines));
  const seen = new Set<string>();
  const counts = new Map<ExtractKind, number>();
  const unique = all.filter((e) => {
    const key = `${e.kind}:${e.text.toLowerCase()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const t = now.getTime();
  unique.sort((a, b) => {
    if (a.kind === 'date' && b.kind === 'date') {
      const fa = (a.at ?? 0) >= t - 86_400_000 ? 0 : 1;
      const fb = (b.at ?? 0) >= t - 86_400_000 ? 0 : 1;
      return fa - fb || (a.at ?? 0) - (b.at ?? 0);
    }
    return 0;
  });
  return unique.filter((e) => {
    const n = (counts.get(e.kind) ?? 0) + 1;
    counts.set(e.kind, n);
    return n <= limits.perKind;
  });
}

/**
 * Words on a line past which it is running text (an article, a long message), not a label: the
 * words around a date in it are a piece of a sentence, never a title (phone, 15 Dec: over an
 * encyclopedia page the event card was titled with two words from the middle of a sentence).
 */
export const TITLE_LINE_WORDS = 12;
/** Most words a title made from a line keeps. */
const TITLE_WORDS = 8;
export const SCREEN_EVENT_TITLE = 'Event from my screen';

/** A title for a calendar event made from the line a date was on, without the date itself. */
export function eventTitle(e: Extracted): string {
  const words = (t: string) => t.split(/\s+/).filter(Boolean).length;
  if (words(e.line) > TITLE_LINE_WORDS) return SCREEN_EVENT_TITLE;
  const t = e.line
    .replace(e.text, ' ')
    .replace(/\b\d{1,2}(?::\d{2})?\s*(?:am|pm)\b/gi, ' ')
    .replace(/(?:\s+(?:on|at|from|until|by|due|date|time|when|where|the))+[:\s]*$/i, ' ')
    .replace(/[|•·–—-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[:,\s]+|[:,\s]+$/g, '');
  return (t.length >= 3 && words(t) <= TITLE_WORDS ? t : SCREEN_EVENT_TITLE).slice(0, 80);
}

export const KIND_LABEL: Record<ExtractKind, string> = {
  date: 'Dates and times',
  address: 'Addresses',
  tracking: 'Tracking numbers',
  phone: 'Phone numbers',
  email: 'Email addresses',
  link: 'Links',
};

/**
 * The reply's words: what was found, grouped, in plain text (the buttons that act on them are
 * [extractLinks]). Empty string when nothing was found.
 */
export function extractSummary(items: Extracted[], now: Date): string {
  if (!items.length) return '';
  const when = (e: Extracted) => {
    const d = new Date(e.at ?? 0);
    const day = d.toLocaleDateString('en-GB', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric',
    });
    return e.allDay
      ? day
      : `${day}, ${d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`;
  };
  const parts: string[] = [];
  for (const kind of Object.keys(KIND_LABEL) as ExtractKind[]) {
    const mine = items.filter((e) => e.kind === kind);
    if (!mine.length) continue;
    parts.push(
      `${KIND_LABEL[kind]}:\n${mine
        .map(
          (e) =>
            `- ${kind === 'date' ? when(e) : kind === 'tracking' ? `${e.text} (${e.carrier})` : e.text}`,
        )
        .join('\n')}`,
    );
  }
  return `On your screen:\n\n${parts.join('\n\n')}`;
}

export type ExtractLink = { label: string; open: string };

/**
 * One button per thing (the tap is the user's yes): the address in Maps, the tracking page, a
 * call (the phone app's dialler, which still waits for the green button), an email, a link.
 * Dates are not here: the first future one is a calendar draft card (see [dateToIntent]).
 */
export function extractLinks(items: Extracted[]): ExtractLink[] {
  const label = (e: Extracted) => (e.text.length > 24 ? `${e.text.slice(0, 23)}…` : e.text);
  return items
    .filter((e) => e.kind !== 'date' && e.url)
    .slice(0, 8)
    .map((e) => ({
      label:
        e.kind === 'address'
          ? `Show on map: ${label(e)}`
          : e.kind === 'tracking'
            ? `Track ${e.carrier} ${label(e)}`
            : e.kind === 'phone'
              ? `Call ${label(e)}`
              : e.kind === 'email'
                ? `Write to ${label(e)}`
                : `Open ${label(e)}`,
      open: `url:${e.url}`,
    }));
}

/** The calendar draft for a date found on the screen: an hour long, or all day. */
export function dateToIntent(e: Extracted) {
  const start = e.at ?? 0;
  return {
    type: 'event' as const,
    title: eventTitle(e),
    start,
    end: e.allDay ? start + 86_400_000 : start + 3_600_000,
    allDay: !!e.allDay,
    location: '',
  };
}

/** The first date that has not passed (a day of grace for today without a time), or null. */
export function nextDate(items: Extracted[], now: Date): Extracted | null {
  const t = now.getTime();
  return (
    items.find(
      (e) => e.kind === 'date' && (e.allDay ? (e.at ?? 0) + 86_400_000 > t : (e.at ?? 0) > t),
    ) ?? null
  );
}

/** Only these address forms are ever opened from an extracted button. */
export const SAFE_OPEN = /^url:(?:https?:\/\/|tel:|mailto:|geo:)/i;
