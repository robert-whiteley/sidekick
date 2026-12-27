/**
 * Location memory: questions about where the user is / was, places they named, visits, parking.
 * Pure functions; tested in __tests__/location-logic-test.ts. The data comes from
 * src/memory/places-store.ts (location track + named places, in the encrypted database).
 */
import { haversineM, type LatLon } from './place-logic';

/** One recorded position. `source`: 'fix' (a location update), 'parked' (car Bluetooth went). */
export type Fix = LatLon & {
  at: number;
  accM: number | null;
  speedMs?: number | null;
  source?: string;
};

/** A place the user named ("home", "the gym"). */
export type NamedPlace = LatLon & { id: number; name: string; radiusM: number };

/** A stay of ≥ MIN_VISIT_MS at one spot. */
export type Visit = LatLon & { from: number; to: number };

/** A spot visited on several days that the user hasn't named. */
export type FrequentPlace = LatLon & {
  visits: number;
  days: number;
  nightMs: number;
  totalMs: number;
};

export const NAMED_RADIUS_M = 120;
/** Fixes within this distance of a stay's first fix belong to the same stay. */
export const STAY_RADIUS_M = 150;
export const MIN_VISIT_MS = 10 * 60_000;
/**
 * The phone sends a fix only after moving (or every 15 min while listening): a fix stands for
 * where the user was until the next one, but no longer than this (then Sidekick wasn't running).
 */
export const FIX_VALID_MS = 20 * 60_000;
/** A frequent place: visits on at least this many different days. */
export const FREQUENT_DAYS = 3;
/** Faster than this between fixes (≈ 29 km/h) counts as driving. */
export const DRIVING_MS = 8;

const MIN = 60_000;
const HOUR = 3_600_000;

// --- Geometry ---

/** Compass direction from a to b ("north-west"). */
export function bearingWord(a: LatLon, b: LatLon): string {
  const rad = (d: number) => (d * Math.PI) / 180;
  const y = Math.sin(rad(b.lon - a.lon)) * Math.cos(rad(b.lat));
  const x =
    Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) -
    Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(rad(b.lon - a.lon));
  const deg = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
  const names = [
    'north',
    'north-east',
    'east',
    'south-east',
    'south',
    'south-west',
    'west',
    'north-west',
  ];
  return names[Math.round(deg / 45) % 8];
}

/** "80 m", "1.2 km", "15 km". */
export function distanceText(m: number): string {
  if (m < 1000) return `${Math.max(10, Math.round(m / 10) * 10)} m`;
  if (m < 10_000) return `${(m / 1000).toFixed(1)} km`;
  return `${Math.round(m / 1000)} km`;
}

/** The named place [p] is inside (closest first), or null. Accuracy widens the circle (≤ 100 m). */
export function placeAt(
  p: LatLon & { accM?: number | null },
  places: NamedPlace[],
): NamedPlace | null {
  let best: NamedPlace | null = null;
  let bestD = Infinity;
  for (const x of places) {
    const d = haversineM(p, x);
    if (d <= x.radiusM + Math.min(p.accM ?? 0, 100) && d < bestD) [best, bestD] = [x, d];
  }
  return best;
}

/** "home" → "home"; "the gym" → "the gym"; "Gym" → "Gym". As said after "at". */
export function atPhrase(name: string): string {
  return /^(home)$/i.test(name) ? 'home' : name;
}

// --- Stays and places ---

/** Stays of ≥ 10 minutes from fixes (sorted by time), each fix valid until the next one (≤ 20 min). */
export function visitsFrom(fixes: Fix[], minMs = MIN_VISIT_MS): Visit[] {
  const out: Visit[] = [];
  const pts = fixes.filter((f) => f.source !== 'parked').sort((a, b) => a.at - b.at);
  let i = 0;
  while (i < pts.length) {
    const anchor = pts[i];
    let j = i;
    let sumLat = anchor.lat;
    let sumLon = anchor.lon;
    while (
      j + 1 < pts.length &&
      haversineM(anchor, pts[j + 1]) <= STAY_RADIUS_M &&
      pts[j + 1].at - pts[j].at <= FIX_VALID_MS
    ) {
      j++;
      sumLat += pts[j].lat;
      sumLon += pts[j].lon;
    }
    const next = pts[j + 1];
    const end = Math.min(pts[j].at + FIX_VALID_MS, next ? next.at : Infinity);
    const n = j - i + 1;
    if (end - anchor.at >= minMs)
      out.push({ lat: sumLat / n, lon: sumLon / n, from: anchor.at, to: end });
    i = j + 1;
  }
  return out;
}

const dayKey = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};

/** Time of [v] between midnight and 06:00 (where the user sleeps = probably home). */
function nightMs(v: Visit): number {
  let ms = 0;
  for (let t = v.from; t < v.to; t += 10 * MIN) {
    const h = new Date(t).getHours();
    if (h < 6) ms += Math.min(10 * MIN, v.to - t);
  }
  return ms;
}

/** Spots visited on ≥ 3 different days that aren't inside a named place, most visited first. */
export function frequentPlaces(visits: Visit[], named: NamedPlace[]): FrequentPlace[] {
  const groups: { lat: number; lon: number; vs: Visit[] }[] = [];
  for (const v of visits) {
    if (placeAt(v, named)) continue;
    const g = groups.find((x) => haversineM(x, v) <= STAY_RADIUS_M);
    if (g) {
      g.vs.push(v);
      g.lat = g.vs.reduce((s, x) => s + x.lat, 0) / g.vs.length;
      g.lon = g.vs.reduce((s, x) => s + x.lon, 0) / g.vs.length;
    } else groups.push({ lat: v.lat, lon: v.lon, vs: [v] });
  }
  return groups
    .map((g) => ({
      lat: g.lat,
      lon: g.lon,
      visits: g.vs.length,
      days: new Set(g.vs.map((v) => dayKey(v.from))).size,
      nightMs: g.vs.reduce((s, v) => s + nightMs(v), 0),
      totalMs: g.vs.reduce((s, v) => s + v.to - v.from, 0),
    }))
    .filter((g) => g.days >= FREQUENT_DAYS)
    .sort((a, b) => b.days - a.days || b.totalMs - a.totalMs);
}

/** The frequent place where most nights are spent (≥ 2 h of night time in total), or null. */
export function likelyHome(frequent: FrequentPlace[]): FrequentPlace | null {
  const best = [...frequent].sort((a, b) => b.nightMs - a.nightMs)[0];
  return best && best.nightMs >= 2 * HOUR ? best : null;
}

/**
 * Where the car was left: the latest 'parked' mark (car Bluetooth disconnected), or else the first
 * fix after the last stretch faster than 29 km/h. Null if neither.
 */
export function parkedSpot(fixes: Fix[]): Fix | null {
  const pts = [...fixes].sort((a, b) => a.at - b.at);
  const marks = pts.filter((f) => f.source === 'parked');
  let lastDriveEnd: Fix | null = null;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    if (a.source === 'parked' || b.source === 'parked') continue;
    const dt = (b.at - a.at) / 1000;
    const speed = b.speedMs ?? (dt > 0 ? haversineM(a, b) / dt : 0);
    if (speed >= DRIVING_MS && dt <= 15 * 60) {
      // The car stops at the next fix that is slow.
      const stop = pts.slice(i + 1).find((c) => c.source !== 'parked' && (c.speedMs ?? 0) < 2);
      lastDriveEnd = stop ?? b;
    }
  }
  const mark = marks[marks.length - 1] ?? null;
  if (mark && (!lastDriveEnd || mark.at >= lastDriveEnd.at - 5 * MIN)) return mark;
  return lastDriveEnd ?? mark;
}

/** Where the user was at [t]: the fix before it (≤ 20 min old) or, failing that, one ≤ 10 min after. */
export function fixAt(fixes: Fix[], t: number): Fix | null {
  let before: Fix | null = null;
  let after: Fix | null = null;
  for (const f of fixes) {
    if (f.source === 'parked') continue;
    if (f.at <= t && (!before || f.at > before.at)) before = f;
    if (f.at > t && (!after || f.at < after.at)) after = f;
  }
  if (before && t - before.at <= FIX_VALID_MS) return before;
  if (after && after.at - t <= 10 * MIN) return after;
  return null;
}

/** Time spent inside [place] during [from, to), from stays. */
export function timeAt(visits: Visit[], place: NamedPlace, from: number, to: number): number {
  let ms = 0;
  for (const v of visits) {
    if (haversineM(v, place) > place.radiusM + 50) continue;
    ms += Math.max(0, Math.min(v.to, to) - Math.max(v.from, from));
  }
  return ms;
}

/** "2 h 15 min", "40 min". */
export function durationText(ms: number): string {
  const m = Math.round(ms / MIN);
  if (m < 60) return `${Math.max(1, m)} min`;
  const h = Math.floor(m / 60);
  return m % 60 ? `${h} h ${m % 60} min` : `${h} h`;
}

// --- Enter / leave events ---

export type PlaceEvent = { type: 'enter' | 'leave'; place: NamedPlace; at: number };

/** Events from moving from the place [prev] (id or null) to [now]'s place. */
export function placeEvents(
  prevId: number | null,
  now: NamedPlace | null,
  places: NamedPlace[],
  at: number,
): PlaceEvent[] {
  if ((now?.id ?? null) === prevId) return [];
  const out: PlaceEvent[] = [];
  const prev = places.find((p) => p.id === prevId);
  if (prev) out.push({ type: 'leave', place: prev, at });
  if (now) out.push({ type: 'enter', place: now, at });
  return out;
}

// --- Questions ---

export type LocationQuestion =
  | { kind: 'name'; name: string }
  | { kind: 'forget'; name: string | null }
  | { kind: 'whereNow' }
  | { kind: 'whereAt'; at: number; label: string }
  | { kind: 'parked' }
  | { kind: 'lastAt'; name: string }
  | { kind: 'howLong'; name: string }
  | { kind: 'placesIn' };

/** Kinds of place people name themselves in "this is my …". */
const PLACE_NOUN =
  /^(home|house|flat|apartment|office|work|workplace|gym|school|college|uni|university|studio|shop|garage|garden|allotment|cabin|caravan|hotel|airbnb|desk|clinic|surgery|church|mosque|temple|club|pub|local|cafe|café|bar|parking spot|parking space|car park|(?:[a-z']+ )?(?:house|home|place|flat|office|work|school|gym|room))$/i;

function cleanName(s: string): string {
  return s
    .trim()
    .replace(/[.!?]+$/, '')
    .replace(/^(?:called|named)\s+/i, '')
    .replace(/\s+/g, ' ');
}

/** "my home" → "home", "the gym" → "the gym" (kept), "my mum's house" → "mum's house". */
export function normalisePlaceName(s: string): string {
  return cleanName(s).replace(/^my\s+/i, '');
}

/** Is it a question about location that this module answers? */
export function parseLocationQuestion(q: string, now: Date): LocationQuestion | null {
  const s = q.trim().replace(/\s+/g, ' ');
  const l = s.toLowerCase().replace(/[’]/g, "'");

  let m =
    /^(?:please )?(?:call|name|save|mark|remember|label) (?:this place|this spot|where i am|this|here)(?: as| place as)? (.{2,40})$/i.exec(
      s,
    ) ?? /^(?:this place is called|this place is|here is|this is) (.{2,40})$/i.exec(s);
  if (m) {
    const name = normalisePlaceName(m[1]);
    const placeWord = /^(?:this is|here is) /i.test(s) ? PLACE_NOUN.test(name) : true;
    if (name && placeWord && !/\b(it|that|a|an)$/i.test(name)) return { kind: 'name', name };
  }
  m =
    /^(?:please )?(?:forget|delete|remove) (?:this place|this spot|here|the place(?: called)? (.{2,40}))$/i.exec(
      s,
    );
  if (m) return { kind: 'forget', name: m[1] ? normalisePlaceName(m[1]) : null };

  if (
    /\b(where('s| is) my car|where did i (park|leave (my|the) car)|where have i parked|where('s| is) the car( parked)?|find my car)\b/.test(
      l,
    )
  )
    return { kind: 'parked' };

  if (
    /\b(where am i|where are we|what('s| is) my (location|address)|what (town|city|place|area|street|road) (am i|are we|is this)( in| on)?|which (town|city|street|road) (am i|are we|is this)( in| on)?|where('s| is) (this|here))\b/.test(
      l,
    )
  )
    return { kind: 'whereNow' };

  m =
    /\bwhen (?:was|were) (?:i|we) (?:last |most recently )?(?:at|in) (.{2,40}?)\??$/i.exec(s) ??
    /\bwhen did (?:i|we) (?:last )?(?:go to|visit|leave|get to|arrive at) (.{2,40}?)( last)?\??$/i.exec(
      s,
    );
  if (m) return { kind: 'lastAt', name: normalisePlaceName(m[1].replace(/\s+last$/i, '')) };

  m =
    /\bhow long (?:was|were|have) (?:i|we) (?:been )?(?:at|in) (.{2,40}?)(?: (?:today|yesterday|this week|last week|this morning|on \w+day))?\??$/i.exec(
      s,
    );
  if (m) return { kind: 'howLong', name: normalisePlaceName(m[1]) };

  if (
    /\b(where (have|did) (i|we) (been|go|went)|what places (did|have) (i|we)|places i('ve| have)? (been|went|visited))\b/.test(
      l,
    )
  )
    return { kind: 'placesIn' };

  if (/\bwhere (was|were) (i|we)\b/.test(l) && !/\bwhen\b/.test(l)) {
    const t = pointInTime(l, now);
    if (t) return { kind: 'whereAt', ...t };
  }
  return null;
}

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

/**
 * A moment in time said in words: "at 3pm yesterday", "on Tuesday at noon", "at 15:30",
 * "2 hours ago", "this morning" (its middle). Null if none. Never in the future.
 */
export function pointInTime(q: string, now: Date): { at: number; label: string } | null {
  const s = q.toLowerCase();
  const day = new Date(now);
  day.setHours(0, 0, 0, 0);
  let dayLabel = '';
  let dayGiven = false;
  if (/\byesterday\b|\blast night\b/.test(s)) {
    day.setDate(day.getDate() - 1);
    dayLabel = 'yesterday';
    dayGiven = true;
  } else {
    const wd = WEEKDAYS.findIndex((w) => new RegExp(`\\b${w}\\b`).test(s));
    if (wd >= 0) {
      let back = (now.getDay() - wd + 7) % 7;
      if (back === 0) back = 7;
      day.setDate(day.getDate() - back);
      dayLabel = `on ${WEEKDAYS[wd][0].toUpperCase()}${WEEKDAYS[wd].slice(1)}`;
      dayGiven = true;
    } else if (/\btoday\b/.test(s)) dayGiven = true;
  }

  const ago = /\b(an?|\d+|a couple of|a few) (minute|hour)s? ago\b/.exec(s);
  if (ago) {
    const n =
      ({ a: 1, an: 1, 'a couple of': 2, 'a few': 3 } as Record<string, number>)[ago[1]] ??
      Number(ago[1]);
    const at = now.getTime() - n * (ago[2] === 'hour' ? HOUR : MIN);
    return { at, label: `${n} ${ago[2]}${n === 1 ? '' : 's'} ago` };
  }

  let h: number | null = null;
  let min = 0;
  let ampm: string | undefined;
  const clock =
    /\b(?:at|around|about|by) (\d{1,2})(?:[:.](\d{2}))? ?(am|pm|a\.m\.|p\.m\.|o'clock)?\b/.exec(
      s,
    ) ?? /\b(\d{1,2})(?:[:.](\d{2}))? ?(am|pm|a\.m\.|p\.m\.)\b/.exec(s);
  if (clock) {
    h = Number(clock[1]);
    min = Number(clock[2] ?? 0);
    ampm = clock[3]?.replace(/\./g, '');
    if (h > 23 || min > 59) h = null;
  } else if (/\b(noon|midday|lunchtime|lunch time)\b/.test(s)) h = /lunch/.test(s) ? 13 : 12;
  else if (/\bmidnight\b/.test(s)) h = 0;
  else if (/\bmorning\b/.test(s)) h = 9;
  else if (/\bafternoon\b/.test(s)) h = 15;
  else if (/\b(evening|tonight|last night)\b/.test(s)) h = 20;
  if (h === null) return null;

  const at = (hour: number) => day.getTime() + hour * HOUR + min * MIN;
  let hour = h;
  if (ampm === 'pm' && h < 12) hour = h + 12;
  else if (ampm === 'am' && h === 12) hour = 0;
  else if (!ampm && clock && h >= 1 && h <= 11) {
    // "at 3": today, the latest of 03:00 / 15:00 that has passed; on another day, 1–6 means pm.
    if (dayGiven && day.getTime() < now.getTime() - 24 * HOUR + 1) hour = h < 7 ? h + 12 : h;
    else if (dayLabel === 'yesterday') hour = h < 7 ? h + 12 : h;
    else hour = at(h + 12) <= now.getTime() ? h + 12 : h;
  }
  let t = at(hour);
  let label = dayLabel;
  if (t > now.getTime() && !dayGiven) {
    t -= 24 * HOUR;
    label = 'yesterday';
  }
  if (t > now.getTime()) return null;
  const hh = new Date(t);
  const time = `${String(hh.getHours()).padStart(2, '0')}:${String(hh.getMinutes()).padStart(2, '0')}`;
  return { at: t, label: `at ${time}${label ? ` ${label}` : ''}` };
}

/** Finds the named place the question means ("the gym" ↔ "gym"), or null. */
export function findPlace(name: string, places: NamedPlace[]): NamedPlace | null {
  const key = (s: string) =>
    s
      .toLowerCase()
      .replace(/^(the|my) /, '')
      .replace(/[^a-z0-9' ]/g, '')
      .trim();
  const k = key(name);
  return (
    places.find((p) => key(p.name) === k) ??
    places.find((p) => k.includes(key(p.name)) && key(p.name).length >= 3) ??
    null
  );
}

/** "14:05", "yesterday at 14:05", "on Tue 3 Dec at 14:05". */
export function whenText(t: number, now: Date): string {
  const d = new Date(t);
  const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  if (t >= start.getTime()) return `today at ${time}`;
  if (t >= start.getTime() - 24 * HOUR) return `yesterday at ${time}`;
  if (t >= start.getTime() - 6 * 24 * HOUR)
    return `on ${WEEKDAYS[d.getDay()][0].toUpperCase()}${WEEKDAYS[d.getDay()].slice(1)} at ${time}`;
  return `on ${d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} at ${time}`;
}

// --- Speed and heading as context for what the camera saw (live-video plan 2.2 #15) ---

/** Fixes this close to a moment tell how the phone was moving then. */
export const MOTION_REACH_MS = 5 * MIN;
/** Less than this between the first and last fix: no heading (GPS wander). */
const HEADING_MIN_M = 30;

/**
 * How the phone was moving around [t], from the location fixes (maths only): "about 5 km/h,
 * heading north-east", "not moving", or null when there are too few fixes. Numbers, not
 * activities: the model reads "5 km/h" as walking itself.
 */
export function motionText(fixes: Fix[], t: number): string | null {
  const near = fixes
    .filter((f) => f.source !== 'parked' && Math.abs(f.at - t) <= MOTION_REACH_MS)
    .sort((a, b) => a.at - b.at);
  if (!near.length) return null;
  const reported = near.map((f) => f.speedMs).filter((s): s is number => s != null && s >= 0);
  const a = near[0];
  const b = near[near.length - 1];
  const dist = near.length > 1 ? haversineM(a, b) : 0;
  const dt = (b.at - a.at) / 1000;
  let speed: number | null = null;
  if (reported.length) speed = [...reported].sort((x, y) => x - y)[Math.floor(reported.length / 2)];
  else if (dt >= 20) speed = dist / dt;
  if (speed == null) return null;
  const kmh = Math.round(speed * 3.6);
  if (kmh < 1) return 'not moving';
  const heading = dist >= HEADING_MIN_M ? `, heading ${bearingWord(a, b)}` : '';
  return `about ${kmh} km/h${heading}`;
}

/** Scripts written with no spaces between words: kana, Chinese characters, Thai. */
const NO_SPACES = /[\u0e00-\u0e7f\u3040-\u30ff\u3400-\u9fff]/;

/**
 * Whether every word of `name` is a whole word of `text` (case and accents ignored); in a script
 * with no spaces, whether it stands in the text. Read by whole words, a Japanese city was "not
 * said", and its forecast was the phone's own town's.
 */
export function wordsIn(name: string, text: string): boolean {
  const words = (x: string) =>
    x
      .normalize('NFKD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .filter(Boolean);
  const have = new Set(words(text));
  const want = words(name);
  const all = words(text).join(' ');
  return (
    want.length > 0 && want.every((w) => have.has(w) || (NO_SPACES.test(w) && all.includes(w)))
  );
}

// --- A place the person named ---

/** A place as the pack has it (geo-pack.ts NamedPlace), kept apart so this file stays pure. */
export type PlaceRow = {
  name: string;
  lat: number;
  lon: number;
  country: string | null;
  pop: number;
};

export type PlaceFor =
  | {
      place: PlaceRow;
      label: string;
      /** Said with the answer: a bigger place of the same name abroad, and how to ask for it. */
      also?: string;
    }
  | { ask: string };

/** "Keswick, GB": a named place is always shown with its country, so which one is never a guess. */
export const placeLabel = (p: PlaceRow) => (p.country ? `${p.name}, ${p.country}` : p.name);

/** The most words of a longer text that are tried as one place's name. */
const NAME_WORDS = 3;
/** The shortest stretch of a longer text tried as a place's name (shorter ones are joining words). */
const PART_MIN = 4;

/**
 * The place a forecast (or another answer about a place) is for, when the person named one: the
 * place whose whole name they said, or words that say why none is shown. A place the person
 * named is never answered with another one: not the phone's own town, not a place whose name is
 * only close, not one of two (phone, 22 Dec: a walk in a named town got the forecast for the
 * town the phone was in). So:
 * - one place has that whole name, or the biggest of several in one country: that place;
 * - "Name, country" (a country's code, or its name in any of [countryOf]'s languages): the one
 *   there;
 * - the same name in the phone's own country ([home]) and, bigger, abroad: the one at home (a
 *   town named with no country is mostly one's own country's), shown with its country like every
 *   named place, and the answer says there is the other and how to ask for it;
 * - no place of that name: asked, naming what the words may mean (a name one letter away, or
 *   the places named inside a longer text: two places, a town with its county), never guessed.
 * [find] is the pack's whole-name search (packFindAll); nothing here knows any language's words.
 */
export function placeFor(
  said: string,
  find: (name: string, near?: boolean) => PlaceRow[],
  home: string | null,
  countryOf: (words: string) => string | null = () => null,
): PlaceFor {
  const name = said.replace(/\s+/g, ' ').trim();
  const comma = name.lastIndexOf(',');
  const cc = comma > 0 ? countryOf(name.slice(comma + 1).trim()) : null;
  const there = cc ? find(name.slice(0, comma).trim()).filter((p) => p.country === cc) : [];
  if (there.length) return { place: there[0], label: placeLabel(there[0]) };
  const all = find(name);
  if (all.length) {
    const best = all[0];
    const mine = home ? all.find((p) => p.country === home) : undefined;
    if (mine && mine.country !== best.country)
      return {
        place: mine,
        label: placeLabel(mine),
        also: `There is also ${placeLabel(best)}: say “${placeLabel(best)}” for that one.`,
      };
    return { place: best, label: placeLabel(best) };
  }
  // No place has the whole text as its name: the places named inside it, longest stretch first.
  const words = name.split(/[^\p{L}\p{N}'’.-]+/u).filter(Boolean);
  const inside: PlaceRow[] = [];
  for (let i = 0; i < words.length;) {
    let took = 0;
    for (let n = Math.min(NAME_WORDS, words.length - i); n >= 1 && !took; n--) {
      const part = words.slice(i, i + n).join(' ');
      if (n === words.length || part.length < PART_MIN) continue;
      const hit = find(part);
      const p = hit.find((x) => x.country === home) ?? hit[0];
      if (p && !inside.some((x) => placeLabel(x) === placeLabel(p))) inside.push(p);
      if (p) took = n;
    }
    i += took || 1;
  }
  const unknown = `I don’t know a place called ${name}.`;
  if (inside.length > 1)
    return {
      ask: `I can show the forecast for one place at a time: ${inside
        .slice(0, 3)
        .map(placeLabel)
        .join(' or ')}?`,
    };
  const close = inside[0] ?? find(name, true)[0];
  return {
    ask: close
      ? `${unknown} Did you mean ${placeLabel(close)}?`
      : `${unknown} Say a town there or near it.`,
  };
}

// --- A place the argument step wrote: a name, or an ordinary word ---

/**
 * One narrow question about the place a forecast call was filled with: whether, in the message,
 * it is the name of a place on a map or an ordinary word for a kind of spot. The argument step
 * writes "garden", "Park", "terraza" or "spiaggia" as the place for about a quarter of made-up
 * questions that name a spot and no town (6 of 24, in six languages; probe, 22 Dec), and the
 * offline list has a village for many such words (Jardin, Tuin, Strand, Wald, Berg, Home): a
 * forecast for one of those is another place's, and "I don't know a place called garden" is no
 * answer. Code cannot tell them apart in any language (German writes every noun with a capital),
 * so the model reads it: one letter. Asked only where it can change the answer (placeInDoubt).
 * The worked cases are made up.
 */
export const PLACE_NAME_SYSTEM =
  'You read one message sent to a phone assistant and one word or phrase taken from it. You do not answer the message.\n' +
  'A: in the message it is the name of a place on a map: a town, city, village, island, region or country, also one you have never heard of or one that is misspelt.\n' +
  'B: it is an ordinary word for a kind of spot or for where the person is (a garden, a balcony, a park, the beach, the woods, the office, home, outside, here), or no place at all.\n' +
  'One letter.\n\n' +
  (
    [
      ['Is it dry enough to cut the grass in Thirsk on Friday?', 'Thirsk', 'A'],
      ['Can we eat in the yard this evening?', 'yard', 'B'],
      ['Wird es morgen am See windig?', 'See', 'B'],
      ['¿Lloverá el domingo en Ribadeo?', 'Ribadeo', 'A'],
      ['Fera-t-il beau demain à la campagne ?', 'campagne', 'B'],
      ['Che tempo fa domani a Zambrotta di Sopra?', 'Zambrotta di Sopra', 'A'],
    ] as const
  )
    .map(([m, w, x]) => `Message: "${m}"\nWords: "${w}"\nLetter: ${x}`)
    .join('\n\n');

export const placeNamePrompt = (question: string, place: string) =>
  `Message: "${question.slice(0, 400)}"\nWords: "${place.slice(0, 80)}"\nLetter:`;

/** The letter: true (A: a name), false (B: an ordinary word), null when it was neither. */
export function parsePlaceName(text: string): boolean | null {
  const m = /^\W*([AB])\b/i.exec(text.trim());
  return m ? m[1].toUpperCase() === 'A' : null;
}

/** A place of this many people or more is taken as named without asking (placeInDoubt). */
export const SURE_PLACE_PEOPLE = 50_000;

/**
 * Whether the narrow question (PLACE_NAME_SYSTEM) is worth asking about a filled place: its words
 * are the request's own (a word the argument step made up for "here" is settled by code), and it
 * is either no place of the list or a small one (a big town's name is seldom an everyday word,
 * and asking about every named city would be a pass on the common path).
 */
export function placeInDoubt(place: string, question: string, people: number | null): boolean {
  return (
    !!place.trim() && wordsIn(place, question) && (people === null || people < SURE_PLACE_PEOPLE)
  );
}

// --- A town by its name in the person's language ---

/**
 * The offline list has one name a town ("Milan", "Köln"), so a town said by its name in another
 * language was not found ("Mailand"), or was a village abroad of that very name (the list has a
 * Londres in Argentina and a Burdeos in the Philippines). The model knows these names: one line,
 * asked only when the list has no such place or only a small one abroad (nameInDoubt). What it
 * writes is only a hint: code takes a town the list has under it, in that country, and big
 * enough to have a name in other languages (ownNamed). The worked cases are made up.
 */
export const OWN_NAME_SYSTEM =
  'You read one message and the name of a place in it. The name may be the one people use in the language of the message. Write one line about that same place:\n' +
  'its correct spelling in the language of the message | its English name | its name in its own country | its two-letter country code\n' +
  'Write only NONE when it is not a town or city (a region, a mountain, a lake) or you do not know a town of that name. Never write another town that is near it or sounds like it.\n\n' +
  (
    [
      ['Schneit es heute in Prag?', 'Prag', 'Prag | Prague | Praha | CZ'],
      ['Is it dry in Thirsk on Friday?', 'Thirsk', 'Thirsk | Thirsk | Thirsk | GB'],
      ['Che tempo fa a Zambrotta di Sopra?', 'Zambrotta di Sopra', 'NONE'],
      ['¿Hace frío en Pekín?', 'Pekín', 'Pekín | Beijing | Beijing | CN'],
      ['Fait-il beau en Toscane ?', 'Toscane', 'NONE'],
      ['Will it rain in Manchestr?', 'Manchestr', 'Manchester | Manchester | Manchester | GB'],
      ['Regent het in Wenen?', 'Wenen', 'Wenen | Vienna | Wien | AT'],
      ['¿Hace viento en Nuremberg?', 'Nuremberg', 'Nuremberg | Nuremberg | Nürnberg | DE'],
    ] as const
  )
    .map(([m, w, x]) => `Message: "${m}"\nName: "${w}"\nLine: ${x}`)
    .join('\n\n');

export const ownNamePrompt = (question: string, place: string) =>
  `Message: "${question.slice(0, 400)}"\nName: "${place.slice(0, 80)}"\nLine:`;

/** Whether OWN_NAME_SYSTEM is worth asking: no place of that name, or only a small one abroad. */
export const nameInDoubt = (best: PlaceRow | undefined, home: string | null, people: number) =>
  !best || (best.country !== home && people < SURE_PLACE_PEOPLE);

/**
 * The town the line (OWN_NAME_SYSTEM) names, when the list has it in that country with
 * SURE_PLACE_PEOPLE or more; null keeps the place as the person said it. Also null when the line
 * spells the said name differently: that is a slip, which is asked about ("Did you mean …"),
 * never put right unasked (placeFor).
 */
export function ownNamed(
  said: string,
  line: string,
  find: (name: string, country: string) => PlaceRow[],
  peopleOf: (p: PlaceRow) => number,
  same: (a: string, b: string) => boolean,
): PlaceRow | null {
  const [spelt, english, own, code] = line
    .trim()
    .split('\n')[0]
    .split('|')
    .map((x) => x.trim());
  if (!code || !/^[A-Z]{2}$/.test(code) || !same(spelt, said)) return null;
  for (const name of [english, own]) {
    const p = find(name, code)[0];
    if (p && peopleOf(p) >= SURE_PLACE_PEOPLE) return p;
  }
  return null;
}
