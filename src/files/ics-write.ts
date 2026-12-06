/**
 * A calendar file (.ics, RFC 5545) and a contacts file (.vcf, vCard 3.0) from a table of events
 * or people (engine/save-as.ts). The model writes the table (which event, when; whose number);
 * code writes the file exactly: date arithmetic, escaping and line folding. Any calendar or
 * contacts app imports them. Pure.
 */

/** Text in a property value: backslash, semicolon, comma and line breaks escaped. */
const esc = (s: string) =>
  s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

/** Lines folded at 75 bytes (a space starts each continuation), never inside a character. */
export function fold(line: string): string {
  const out: string[] = [];
  let cur = '';
  let bytes = 0;
  for (const ch of line) {
    const n = new TextEncoder().encode(ch).length;
    if (bytes + n > (out.length ? 74 : 75)) {
      out.push(cur);
      cur = '';
      bytes = 0;
    }
    cur += ch;
    bytes += n;
  }
  out.push(cur);
  return out.join('\r\n ');
}

/** A small stable id from text (FNV-1a), so the same event imported twice is one event. */
function hash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

export type When = { y: number; m: number; d: number; hh?: number; mm?: number };

const WHEN =
  /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ,]+(\d{1,2})[:.h](\d{2})(?::\d{2})?\s*([ap])?\.?m?\.?)?$/i;

/** "2026-03-14" (a whole day) or "2026-03-14 18:30" (also "6:30 pm"); null when it isn't one. */
export function parseWhen(raw: string): When | null {
  const m = WHEN.exec(raw.trim());
  if (!m) return null;
  const [y, mo, d] = [+m[1], +m[2], +m[3]];
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return null;
  if (m[4] == null) return { y, m: mo, d };
  let hh = +m[4];
  const mm = +m[5];
  const half = m[6]?.toLowerCase();
  if (half === 'p' && hh < 12) hh += 12;
  if (half === 'a' && hh === 12) hh = 0;
  if (hh > 23 || mm > 59) return null;
  return { y, m: mo, d, hh, mm };
}

const p2 = (n: number) => String(n).padStart(2, '0');
const dateOf = (w: When) => `${w.y}${p2(w.m)}${p2(w.d)}`;
const stamp = (w: When) => `${dateOf(w)}T${p2(w.hh ?? 0)}${p2(w.mm ?? 0)}00`;

/** [w] moved by whole minutes, on the calendar (no time zone: the phone's own clock time). */
function plus(w: When, minutes: number): When {
  const t = new Date(Date.UTC(w.y, w.m - 1, w.d, w.hh ?? 0, (w.mm ?? 0) + minutes));
  const out: When = { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
  return w.hh == null ? out : { ...out, hh: t.getUTCHours(), mm: t.getUTCMinutes() };
}

export type CalendarEvent = {
  title: string;
  start: When;
  end?: When | null;
  place?: string;
  notes?: string;
};

/** The header cell that names each field, in any order; unknown columns are left out. */
function columns(head: string[], names: Record<string, RegExp>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [key, re] of Object.entries(names)) {
    const i = head.findIndex((h) => re.test(h.trim()));
    if (i >= 0) out[key] = i;
  }
  return out;
}

/** The columns the calendar shape asks the model for (make-file.ts). */
const EVENT_COLS = {
  title: /^(title|event|name|what|summary)$/i,
  start: /^(start|date|when|from|begins?)$/i,
  end: /^(end|to|until|ends?)$/i,
  place: /^(place|location|where)$/i,
  notes: /^(notes?|details?|description)$/i,
};

/** Whether a table is a table of events: it has a column for when they start. */
export function eventColumns(head: string[]): boolean {
  const c = columns(head, EVENT_COLS);
  return c.start != null && c.title != null;
}

/** The table's rows as events; rows whose start isn't a date are counted, not guessed. */
export function eventsOf(rows: string[][]): { events: CalendarEvent[]; skipped: number } {
  const c = columns(rows[0] ?? [], EVENT_COLS);
  const events: CalendarEvent[] = [];
  let skipped = 0;
  for (const r of rows.slice(1)) {
    const cell = (k: string) => (c[k] == null ? '' : (r[c[k]] ?? '').trim());
    if (!r.some((x) => x.trim())) continue;
    const start = parseWhen(cell('start'));
    if (!start) {
      skipped++;
      continue;
    }
    events.push({
      title: cell('title') || 'Event',
      start,
      end: parseWhen(cell('end')),
      place: cell('place'),
      notes: cell('notes'),
    });
  }
  return { events, skipped };
}

/**
 * The calendar file. Times are written as the clock time said, with no time zone ("floating"),
 * so 18:30 is 18:30 on the phone that imports it. An event without an end lasts an hour; a
 * whole-day event ends the next day (DTEND is the day after the last, RFC 5545).
 */
export function toIcs(events: CalendarEvent[], now = new Date()): string {
  const made = `${now.toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`;
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Sidekick//Calendar file//EN'];
  events.forEach((e, i) => {
    const allDay = e.start.hh == null;
    let end = e.end ?? null;
    // An end that is a day only, for a timed start, or before the start: not used.
    if (end && (end.hh == null) !== allDay) end = null;
    if (end && stamp(end) < stamp(e.start)) end = null;
    if (allDay) end = plus(end ?? e.start, 24 * 60);
    else end = end && stamp(end) > stamp(e.start) ? end : plus(e.start, 60);
    lines.push(
      'BEGIN:VEVENT',
      `UID:${hash(`${e.title}|${stamp(e.start)}|${i}`)}-${stamp(e.start)}@sidekick`,
      `DTSTAMP:${made}`,
      allDay ? `DTSTART;VALUE=DATE:${dateOf(e.start)}` : `DTSTART:${stamp(e.start)}`,
      allDay ? `DTEND;VALUE=DATE:${dateOf(end)}` : `DTEND:${stamp(end)}`,
      `SUMMARY:${esc(e.title)}`,
    );
    if (e.place) lines.push(`LOCATION:${esc(e.place)}`);
    if (e.notes) lines.push(`DESCRIPTION:${esc(e.notes)}`);
    lines.push('END:VEVENT');
  });
  lines.push('END:VCALENDAR');
  return `${lines.map(fold).join('\r\n')}\r\n`;
}

export type ContactCard = {
  name: string;
  phones: string[];
  emails: string[];
  company?: string;
  role?: string;
  address?: string;
  website?: string;
  birthday?: string;
  notes?: string;
};

const CONTACT_COLS = {
  name: /^(name|full name|contact|person)$/i,
  phone: /^(phone|phones|mobile|number|tel|telephone)$/i,
  email: /^(e-?mail|emails)$/i,
  company: /^(company|organisation|organization|employer)$/i,
  role: /^(role|job|job title|position)$/i,
  address: /^(address)$/i,
  website: /^(website|web|url|site)$/i,
  birthday: /^(birthday|born|date of birth)$/i,
  notes: /^(notes?|details?)$/i,
};

/** Whether a table is a table of people: it has a name column and a way to reach them. */
export function contactColumns(head: string[]): boolean {
  const c = columns(head, CONTACT_COLS);
  return c.name != null && (c.phone != null || c.email != null);
}

/** The table's rows as contacts (a cell may hold several numbers or addresses, ";" between). */
export function contactsOf(rows: string[][]): ContactCard[] {
  const c = columns(rows[0] ?? [], CONTACT_COLS);
  const out: ContactCard[] = [];
  for (const r of rows.slice(1)) {
    const cell = (k: string) => (c[k] == null ? '' : (r[c[k]] ?? '').trim());
    const many = (k: string) =>
      cell(k)
        .split(/\s*;\s*/)
        .filter(Boolean);
    const name = cell('name');
    if (!name) continue;
    out.push({
      name,
      phones: many('phone'),
      emails: many('email'),
      company: cell('company'),
      role: cell('role'),
      address: cell('address'),
      website: cell('website'),
      birthday: cell('birthday'),
      notes: cell('notes'),
    });
  }
  return out;
}

/**
 * The contacts file, one card per person. The whole name goes in FN and, unsplit, in N's given
 * name: which word is the family name differs by language, so it is not guessed.
 */
export function toVcf(people: ContactCard[]): string {
  const lines: string[] = [];
  for (const p of people) {
    lines.push('BEGIN:VCARD', 'VERSION:3.0', `N:;${esc(p.name)};;;`, `FN:${esc(p.name)}`);
    if (p.company) lines.push(`ORG:${esc(p.company)}`);
    if (p.role) lines.push(`TITLE:${esc(p.role)}`);
    for (const t of p.phones)
      lines.push(`TEL;TYPE=CELL:${t.replace(/[^\d+*#,;() -]/g, '').trim()}`);
    for (const e of p.emails) lines.push(`EMAIL;TYPE=INTERNET:${esc(e)}`);
    if (p.address) lines.push(`ADR;TYPE=HOME:;;${esc(p.address)};;;;`);
    if (p.website) lines.push(`URL:${p.website.replace(/[\r\n]/g, '')}`);
    const born = p.birthday ? parseWhen(p.birthday) : null;
    if (born) lines.push(`BDAY:${born.y}-${p2(born.m)}-${p2(born.d)}`);
    if (p.notes) lines.push(`NOTE:${esc(p.notes)}`);
    lines.push('END:VCARD');
  }
  return `${lines.map(fold).join('\r\n')}\r\n`;
}
