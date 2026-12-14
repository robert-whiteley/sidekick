/**
 * The offline live-information tools (public holidays, sun and moon, a clock time in another time
 * zone) and the online ones' outcomes (trending, alerts). Offline ones are answered by code from
 * rules and maths, never by the model. Tested in __tests__/info-tools-test.ts.
 */
import { MONTH_FIRST_COUNTRIES, readDate } from '@/integrations/date-words';
import {
  countryFor,
  dayText,
  findHoliday,
  HOLIDAY_CAVEAT,
  holidayLines,
  holidaysIn,
  upcoming,
  type Country,
} from '@/integrations/holidays-logic';
import { timeInParts, ZONES, zoneOffsetMinutes } from '@/integrations/quick-answers';
import { clock, dayLength, moonOn, sunTimes } from '@/integrations/sky-logic';
import type { WebSource } from '@/web/lookup-logic';
import { wordsIn } from './location-logic';
import { currentRegion } from './region';

const str = (v: unknown) => (typeof v === 'string' ? v : '');

export type InfoOutcome =
  | { kind: 'reply'; text: string }
  | { kind: 'answer'; data: string; web?: WebSource[] }
  | { kind: 'needs_online'; text: string };

const say = (text: string): InfoOutcome => ({ kind: 'reply', text });

// ---------------------------------------------------------------- public holidays

function homeCountry(): Country | null {
  try {
    return countryFor(currentRegion().country ?? '');
  } catch {
    return null;
  }
}

export function holidaysTool(
  a: Record<string, unknown>,
  now: Date,
  question?: string | null,
): InfoOutcome {
  const named = str(a.country).trim();
  // A country the question never said is the model's word for "here" (as positionFor).
  const said = named && (!question || countryFor(named) || wordsIn(named, question)) ? named : '';
  const country = said ? countryFor(said) : homeCountry();
  if (!country)
    return say(
      said
        ? `I don't have the public holidays of ${said} on this phone. I have the United States, the United Kingdom, Ireland, Canada, Australia, New Zealand, Germany, France, Spain, Italy and the Netherlands.`
        : 'Which country? I have the United States, the United Kingdom, Ireland, Canada, Australia, New Zealand, Germany, France, Spain, Italy and the Netherlands.',
    );
  const year = typeof a.year === 'number' ? Math.round(a.year) : undefined;
  const name = str(a.name).trim();
  const note = `${HOLIDAY_CAVEAT}${country.note ? ` (${country.name}: ${country.note}.)` : ''}`;
  if (name) {
    const h = findHoliday(country, name, now, year);
    if (!h)
      return say(
        `${country.name[0].toUpperCase()}${country.name.slice(1)} has no public holiday called ${name} that I know of. ${note}`,
      );
    return say(`${h.name} is on ${dayText(h.date)} ${h.date.getFullYear()}.`);
  }
  if (year) {
    return say(
      `Public holidays in ${country.name}, ${year}:\n${holidayLines(holidaysIn(country, year))}\n${note}`,
    );
  }
  return say(
    `Next public holidays in ${country.name}:\n${holidayLines(upcoming(country, now, 4), true)}\n${note}`,
  );
}

// ---------------------------------------------------------------- sun and moon

export type Here = { pos: { lat: number; lon: number }; label: string | null };

/** The day asked, as a date; today when nothing is said or the words name no date. */
function dayAsked(said: string, now: Date): Date {
  if (!said.trim()) return now;
  let monthFirst = false;
  try {
    monthFirst = MONTH_FIRST_COUNTRIES.has((currentRegion().country ?? '').toUpperCase());
  } catch {
    // No region: day first.
  }
  const r = readDate(said, now, 'future', monthFirst);
  // Words that name no date ("tonight", "this evening") mean the day the phone is on.
  return r && r.kind === 'date' ? r.date : now;
}

export function sunMoonTool(a: Record<string, unknown>, now: Date, here: Here | null): InfoOutcome {
  const day = dayAsked(str(a.day), now);
  const dayName = day.toDateString() === now.toDateString() ? 'today' : `on ${dayText(day)}`;
  if (a.what === 'moon') {
    const noon = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 12);
    const m = moonOn(noon);
    const on = (d: Date) => dayText(d);
    return say(
      `The moon ${dayName} is a ${m.phase}, about ${m.lit}% lit. The next full moon is around ${on(m.nextFull)} and the next new moon around ${on(m.nextNew)}.`,
    );
  }
  if (!here) return say('I need a place for that. Say a town, or allow location.');
  const zone = here.label ? ZONES[here.label.toLowerCase()] : undefined;
  const t = sunTimes(day.getFullYear(), day.getMonth(), day.getDate(), here.pos.lat, here.pos.lon);
  const where = here.label ? ` in ${here.label}` : '';
  if (t.kind === 'up') return say(`The sun doesn't set${where} ${dayName}.`);
  if (t.kind === 'down') return say(`The sun doesn't rise${where} ${dayName}.`);
  // A town named by the user may be in another zone than the phone: its own when known, else the phone's.
  const note = here.label && !zone ? " (in your phone's time zone)" : '';
  return say(
    `Sunrise${where} ${dayName} is at ${clock(t.rise, zone)} and sunset at ${clock(t.set, zone)}${note}, a day of ${dayLength(t.rise, t.set)}.`,
  );
}

// ---------------------------------------------------------------- a clock time in another zone

const CLOCK = /^(\d{1,2})(?::(\d{2}))?\s*([ap])\.?m?\.?$/i;
const CLOCK24 = /^(\d{1,2}):(\d{2})$/;

/** "3pm", "15:30" as minutes after midnight, or null. */
export function clockMinutes(said: string): number | null {
  const s = said.trim().toLowerCase();
  const m = CLOCK.exec(s);
  if (m) {
    const h = Number(m[1]);
    if (h < 1 || h > 12) return null;
    return ((h % 12) + (m[3] === 'p' ? 12 : 0)) * 60 + Number(m[2] ?? 0);
  }
  const k = CLOCK24.exec(s);
  if (k && Number(k[1]) < 24 && Number(k[2]) < 60) return Number(k[1]) * 60 + Number(k[2]);
  return null;
}

const hhmm = (mins: number) =>
  `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;

/**
 * The two places of "4pm in London, what time in Tokyo": the one that follows the clock time in the
 * request is the place that time belongs to, the other is where it is wanted. The model's own
 * arguments put the two the wrong way round on the phone, so the request's order decides. Null when
 * the request does not name two known places or the clock time is not in it.
 */
export function clockPlaces(
  question: string,
  at: string,
  place: string,
): { from: string; to: string } | null {
  const q = question.toLowerCase();
  const found: { name: string; at: number }[] = [];
  for (const k of Object.keys(ZONES)) {
    const m = new RegExp(`(^|[^a-z])(${k.replace(/[.*+?^${}()|[\\]\\]/g, '\\$&')})(?![a-z])`).exec(
      q,
    );
    if (m) found.push({ name: k, at: m.index + m[1].length });
  }
  // "new york" also holds "york": keep the longest of nested names.
  const zones = found.filter(
    (f) =>
      !found.some(
        (o) =>
          o !== f &&
          o.name.includes(f.name) &&
          o.at <= f.at &&
          o.at + o.name.length >= f.at + f.name.length,
      ),
  );
  const t = q.indexOf(at.trim().toLowerCase());
  if (zones.length < 2 || t < 0) return null;
  const after = zones.filter((z) => z.at >= t).sort((x, y) => x.at - y.at);
  if (!after.length) return null;
  const from = after[0].name;
  const wanted = place.trim().toLowerCase().replace(/^the /, '');
  const to =
    wanted && wanted !== from && ZONES[wanted] ? wanted : zones.find((z) => z.name !== from)?.name;
  return to ? { from, to } : null;
}

/** "3pm in London, in Tokyo": the clock time there, with a day shift. Null: not computable. */
export function convertClock(at: string, fromPlace: string, to: string, now: Date): string | null {
  // The clock time may carry its own place ("3pm in London"): split it off when no place is given apart.
  let from = fromPlace;
  const own = !from.trim() ? /^(.+?)\s+(?:in|at|for)\s+(?:the\s+)?(.+)$/i.exec(at.trim()) : null;
  if (own && ZONES[own[2].trim().toLowerCase().replace(/^the /, '')]) {
    at = own[1];
    from = own[2];
  }
  const mins = clockMinutes(at);
  const key = (p: string) => p.trim().toLowerCase().replace(/^the /, '');
  const zoneTo = ZONES[key(to)];
  const zoneFrom = from.trim() ? ZONES[key(from)] : undefined;
  if (mins === null || !zoneTo || (from.trim() && !zoneFrom)) return null;
  const offTo = zoneOffsetMinutes(zoneTo, now);
  const offFrom = zoneFrom ? zoneOffsetMinutes(zoneFrom, now) : -now.getTimezoneOffset();
  if (offTo === null || offFrom === null) return null;
  const there = mins + (offTo - offFrom);
  const shift = Math.floor(there / 1440);
  const t = hhmm(((there % 1440) + 1440) % 1440);
  const day = shift > 0 ? ' the next day' : shift < 0 ? ' the day before' : '';
  const name = (p: string) => p.trim().replace(/\b\w/g, (c) => c.toUpperCase());
  return `${hhmm(mins)} ${from.trim() ? `in ${name(from)}` : 'here'} is ${t}${day} in ${name(to)}.`;
}

// ---------------------------------------------------------------- a place named in another language

/** The zone table's key for [place]: its own, or the same without accents or a leading "the". */
export function zonePlace(place: string): string | null {
  const p = place.trim().toLowerCase().replace(/^the /, '');
  if (ZONES[p]) return p;
  const plain = p.normalize('NFD').replace(/\p{M}/gu, '');
  return ZONES[plain] ? plain : null;
}

/** What the model is asked to turn a place's name into, so the zone table (English names) finds it. */
export const englishPlacePrompt = (place: string) =>
  `Give the English name of this place, a city or a country: ${place.trim()}\nReply with the name only.`;

/** The zone table's key in the model's reply ("New York."), or null. */
export function englishPlace(reply: string): string | null {
  const first = reply.split('\n')[0].replace(/["“”.!*]/g, '');
  return zonePlace(first);
}

/** The time in a zone table place as rows for the answer, which writes it in the question's language. */
export function timeInData(place: string, now: Date): string | null {
  const t = timeInParts(place, now);
  return t
    ? `Time now in ${t.place}: ${t.time}${t.day ? ` on ${t.day}` : ''} (${t.ahead}).\n`
    : null;
}
