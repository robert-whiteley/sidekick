/**
 * Places and their opening hours from OpenStreetMap, through a public Overpass API instance
 * (ADR 19 says which one and why its terms allow this app). Pure: the query, the reading of the
 * reply, distances, and the rows the model answers from; places.ts sends the request.
 *
 * What leaves the phone: a small box around the point asked about (the phone's place or a named
 * town, rounded to about 100 m) and the kind of place or the name asked for. Nothing else: no
 * question, no account, the app's own User-Agent (net.ts). OSM data is ODbL: every answer shows
 * "© OpenStreetMap contributors" with its link.
 *
 * Tested in __tests__/places-logic-test.ts.
 */
import type { WebSource } from './lookup-logic';
import {
  hoursAt,
  hoursOnDay,
  parseOpeningHours,
  type EvalContext,
  type HoursState,
  type OpeningHours,
} from './opening-hours-logic';

/** The public Overpass instance used (ADR 19). */
export const OVERPASS_HOST = 'overpass.private.coffee';
export const OVERPASS_URL = 'https://overpass.private.coffee/api/interpreter';
/** The credit ODbL asks for, and its link. */
export const OSM_CREDIT = '© OpenStreetMap contributors';
export const OSM_COPYRIGHT_URL = 'https://www.openstreetmap.org/copyright';
const OSM_SITE = 'https://www.openstreetmap.org';

/** The server's own time limit (seconds), inside the app's wait. */
export const QUERY_TIMEOUT_S = 10;
/** Most places asked for in one reply. */
const MAX_RESULTS = 60;
/** Kinds of place: a box this far each way, then a wider one if the first finds nothing. */
export const KIND_RADII_M = [2500, 12000];
/** A named place: around a named town or the phone. */
export const NAME_RADIUS_M = 12000;

/**
 * Kinds of place the tool's argument offers (the model chooses one in any language), each with
 * the OpenStreetMap tags that mark it. These are tag values, not words matched in a request.
 */
export const PLACE_KINDS: Record<string, [string, string][]> = {
  pharmacy: [
    ['amenity', 'pharmacy'],
    ['healthcare', 'pharmacy'],
  ],
  supermarket: [['shop', 'supermarket']],
  convenience: [['shop', 'convenience']],
  bakery: [['shop', 'bakery']],
  butcher: [['shop', 'butcher']],
  cafe: [['amenity', 'cafe']],
  restaurant: [['amenity', 'restaurant']],
  fast_food: [['amenity', 'fast_food']],
  ice_cream: [['amenity', 'ice_cream']],
  bar: [
    ['amenity', 'bar'],
    ['amenity', 'pub'],
  ],
  hospital: [['amenity', 'hospital']],
  doctor: [
    ['amenity', 'doctors'],
    ['amenity', 'clinic'],
  ],
  dentist: [['amenity', 'dentist']],
  vet: [['amenity', 'veterinary']],
  post_office: [['amenity', 'post_office']],
  bank: [['amenity', 'bank']],
  atm: [['amenity', 'atm']],
  fuel: [['amenity', 'fuel']],
  ev_charging: [['amenity', 'charging_station']],
  parking: [['amenity', 'parking']],
  toilets: [['amenity', 'toilets']],
  library: [['amenity', 'library']],
  museum: [['tourism', 'museum']],
  gallery: [['tourism', 'gallery']],
  attraction: [['tourism', 'attraction']],
  cinema: [['amenity', 'cinema']],
  theatre: [['amenity', 'theatre']],
  park: [['leisure', 'park']],
  playground: [['leisure', 'playground']],
  gym: [['leisure', 'fitness_centre']],
  swimming_pool: [['leisure', 'swimming_pool']],
  hotel: [
    ['tourism', 'hotel'],
    ['tourism', 'guest_house'],
    ['tourism', 'hostel'],
  ],
  police: [['amenity', 'police']],
  train_station: [['railway', 'station']],
  hairdresser: [['shop', 'hairdresser']],
  hardware: [
    ['shop', 'hardware'],
    ['shop', 'doityourself'],
  ],
  clothes: [['shop', 'clothes']],
  electronics: [
    ['shop', 'electronics'],
    ['shop', 'mobile_phone'],
  ],
  books: [['shop', 'books']],
  florist: [['shop', 'florist']],
  alcohol: [['shop', 'alcohol']],
  laundry: [
    ['shop', 'laundry'],
    ['shop', 'dry_cleaning'],
  ],
  car_repair: [['shop', 'car_repair']],
  bicycle: [['shop', 'bicycle']],
  place_of_worship: [['amenity', 'place_of_worship']],
  marketplace: [['amenity', 'marketplace']],
};

export type LatLon = { lat: number; lon: number };

/** About 100 m: enough for "nearest", and the same box for everyone in that block (cache, privacy). */
export const roundPos = (p: LatLon): LatLon => ({
  lat: Math.round(p.lat * 1000) / 1000,
  lon: Math.round(p.lon * 1000) / 1000,
});

/** South, west, north, east of a box [radiusM] each way around [p]. */
export function bbox(p: LatLon, radiusM: number): [number, number, number, number] {
  const dLat = radiusM / 111_320;
  const dLon = radiusM / (111_320 * Math.max(0.05, Math.cos((p.lat * Math.PI) / 180)));
  const r = (x: number) => Math.round(x * 1000) / 1000;
  return [
    r(Math.max(-90, p.lat - dLat)),
    r(Math.max(-180, p.lon - dLon)),
    r(Math.min(90, p.lat + dLat)),
    r(Math.min(180, p.lon + dLon)),
  ];
}

/**
 * A name made safe for an Overpass regular expression in a quoted string: letters, digits,
 * spaces and apostrophes kept (any script), anything else matches any one character.
 */
export function nameRegex(name: string): string {
  return name
    .normalize('NFC')
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[^\p{L}\p{N}\p{M} ']/gu, '.')
    .replace(/'/g, '.')
    .slice(0, 60);
}

export type PlaceAsk = {
  kind?: string;
  name?: string;
  /** The question's own language when the phone can tell it (a name said in it is `name:<lang>`). */
  lang?: string | null;
};

/** The tags a place's name is looked for in: indexed keys only, so the server answers fast. */
export function nameKeys(lang?: string | null): string[] {
  const keys = ['name', 'name:en', 'official_name', 'alt_name', 'brand'];
  if (lang && /^[a-z]{2,3}$/.test(lang) && lang !== 'en') keys.splice(1, 0, `name:${lang}`);
  return keys;
}

/** The Overpass QL for a kind of place or a name, in a box. Null when there is nothing to ask. */
export function overpassQuery(ask: PlaceAsk, box: [number, number, number, number]): string | null {
  const b = box.join(',');
  const parts: string[] = [];
  const name = ask.name ? nameRegex(ask.name) : '';
  const tags = ask.kind ? PLACE_KINDS[ask.kind] : undefined;
  const nameSels = name ? nameKeys(ask.lang).map((k) => `["${k}"~"${name}",i]`) : [''];
  if (tags) {
    for (const [k, v] of tags)
      for (const n of nameSels) parts.push(`nwr["${k}"="${v}"]${n}(${b});`);
  } else if (name) for (const n of nameSels) parts.push(`nwr${n}(${b});`);
  if (!parts.length) return null;
  return `[out:json][timeout:${QUERY_TIMEOUT_S}];(${parts.join('')});out tags center ${MAX_RESULTS};`;
}

export function overpassUrl(query: string): string {
  return `${OVERPASS_URL}?data=${encodeURIComponent(query)}`;
}

export type Place = {
  id: string;
  name: string;
  pos: LatLon;
  tags: Record<string, string>;
};

/** The places in an Overpass JSON reply (anything malformed is left out). */
export function parseOverpass(json: unknown): Place[] | null {
  if (!json || typeof json !== 'object') return null;
  const els = (json as { elements?: unknown }).elements;
  if (!Array.isArray(els)) return null;
  // A query the server stopped (out of time or memory) says so in a remark: a failure, not an
  // empty map.
  const remark = (json as { remark?: unknown }).remark;
  if (!els.length && typeof remark === 'string' && /error/i.test(remark)) return null;
  const out: Place[] = [];
  for (const e of els) {
    if (!e || typeof e !== 'object') continue;
    const o = e as {
      type?: unknown;
      id?: unknown;
      lat?: unknown;
      lon?: unknown;
      center?: { lat?: unknown; lon?: unknown };
      tags?: unknown;
    };
    const type = o.type === 'node' || o.type === 'way' || o.type === 'relation' ? o.type : null;
    const lat = typeof o.lat === 'number' ? o.lat : o.center?.lat;
    const lon = typeof o.lon === 'number' ? o.lon : o.center?.lon;
    if (!type || typeof o.id !== 'number' || typeof lat !== 'number' || typeof lon !== 'number')
      continue;
    const tags: Record<string, string> = {};
    if (o.tags && typeof o.tags === 'object')
      for (const [k, v] of Object.entries(o.tags as Record<string, unknown>))
        if (typeof v === 'string') tags[k] = v.slice(0, 300);
    out.push({ id: `${type}/${o.id}`, name: tags.name ?? '', pos: { lat, lon }, tags });
  }
  return out;
}

/** Metres between two points. */
export function distanceM(a: LatLon, b: LatLon): number {
  const R = 6_371_000;
  const toRad = (x: number) => (x * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

const COMPASS = [
  'north',
  'north-east',
  'east',
  'south-east',
  'south',
  'south-west',
  'west',
  'north-west',
];
export function direction(a: LatLon, b: LatLon): string {
  const toRad = (x: number) => (x * Math.PI) / 180;
  const y = Math.sin(toRad(b.lon - a.lon)) * Math.cos(toRad(b.lat));
  const x =
    Math.cos(toRad(a.lat)) * Math.sin(toRad(b.lat)) -
    Math.sin(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.cos(toRad(b.lon - a.lon));
  const deg = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
  return COMPASS[Math.round(deg / 45) % 8];
}

export function distanceText(m: number): string {
  if (m < 1000) return `${Math.max(10, Math.round(m / 10) * 10)} m`;
  return `${(m / 1000).toFixed(m < 10_000 ? 1 : 0)} km`;
}

const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const two = (n: number) => String(n).padStart(2, '0');
/** "Mon 21 Dec 14:05": for the model's rows, which it puts in the person's language. */
export function whenText(d: Date): string {
  return `${WD[d.getDay()]} ${d.getDate()} ${MON[d.getMonth()]} ${two(d.getHours())}:${two(d.getMinutes())}`;
}
const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();
function changeText(d: Date, from: Date): string {
  const t = `${two(d.getHours())}:${two(d.getMinutes())}`;
  return sameDay(d, from) ? t : `${WD[d.getDay()]} ${t}`;
}

/** The state at [at] in words for the rows. */
export function stateText(s: HoursState, at: Date): string {
  const note = s.comment ? ` (note on the map: "${s.comment}")` : '';
  if (s.open === null) return `not known from the map${note}`;
  if (s.open) {
    if (s.openEnd) return `open, no closing time given${note}`;
    if (!s.closes) return `open, round the clock${note}`;
    return `open, closes ${changeText(s.closes, at)}${note}`;
  }
  return s.opens
    ? `closed, opens ${changeText(s.opens, at)}`
    : 'closed, not open in the week ahead';
}

function kindOf(tags: Record<string, string>): string {
  for (const k of [
    'amenity',
    'shop',
    'tourism',
    'leisure',
    'healthcare',
    'office',
    'craft',
    'historic',
    'railway',
  ])
    if (tags[k]) return tags[k].replace(/_/g, ' ');
  return '';
}

function addressOf(tags: Record<string, string>): string {
  const street = [tags['addr:housenumber'], tags['addr:street']].filter(Boolean).join(' ');
  return [street, tags['addr:city']].filter(Boolean).join(', ');
}

export type Found = Place & { distance: number; state: HoursState | null };

/**
 * The places sorted by distance from [from], each with its state at [at]; the first [n], and also
 * the nearest place open at [at] when none of those is.
 */
export function rankPlaces(
  places: Place[],
  from: LatLon,
  at: Date,
  ctx: EvalContext,
  n = 5,
  named = false,
): Found[] {
  // Asked by name: the place itself (a museum, a shop) before what only shares its name (a bus
  // stop, a street, a bicycle dock), and one with its hours mapped first.
  const rank = (p: Place) =>
    named ? (kindOf(p.tags) && !p.tags.highway ? 0 : 2) + (p.tags.opening_hours ? 0 : 1) : 0;
  const seen = new Set<string>();
  const all = places
    .filter((p) => {
      // A shop mapped as a point and as its building: once.
      const key = `${p.name}|${Math.round(p.pos.lat * 2000)}|${Math.round(p.pos.lon * 2000)}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .map((p) => {
      const raw = p.tags.opening_hours;
      const h = raw ? parseOpeningHours(raw) : null;
      return { ...p, distance: distanceM(from, p.pos), state: h ? hoursAt(h, at, ctx) : null };
    })
    .sort((a, b) => rank(a) - rank(b) || a.distance - b.distance);
  const top = all.slice(0, n);
  if (!top.some((p) => p.state?.open === true)) {
    const open = all.find((p) => p.state?.open === true);
    if (open) top.push(open);
  }
  return top;
}

export type RowsInput = {
  found: Found[];
  from: LatLon;
  /** The town named, or null for the phone's own place. */
  town: string | null;
  at: Date;
  /** The time asked about is now (not a time the person named). */
  now: boolean;
  ctx: EvalContext;
};

/** How many places get their whole week in the rows (each line is read on the phone). */
const WEEK_ROWS = 3;

/** Seven days from [from]: "Mon 09:00-18:00; Tue …; Sun closed" (days the tag can't tell left out). */
export function weekText(h: OpeningHours, from: Date, ctx: EvalContext): string | null {
  const out: string[] = [];
  for (let k = 0; k < 7; k++) {
    const d = new Date(from.getFullYear(), from.getMonth(), from.getDate() + k);
    const day = hoursOnDay(h, d, ctx);
    if (day) out.push(`${WD[d.getDay()]} ${day}`);
  }
  return out.length ? out.join('; ') : null;
}

/** The rows the model answers from. */
export function placeRows(r: RowsInput): string {
  const where = r.town ? `around the centre of ${r.town}` : 'near the phone';
  const head =
    `Places from OpenStreetMap ${where}, nearest first (hours are as mapped by volunteers and can be out of date; ` +
    `${r.now ? 'now' : 'time asked about'}: ${whenText(r.at)}):`;
  const lines = r.found.map((p, i) => {
    const bits = [p.name || '(no name on the map)'];
    const kind = kindOf(p.tags);
    if (kind) bits.push(kind);
    bits.push(`${distanceText(p.distance)} ${direction(r.from, p.pos)}`);
    const addr = addressOf(p.tags);
    if (addr) bits.push(addr);
    const raw = p.tags.opening_hours;
    let hours: string;
    if (!raw) hours = 'no opening hours on the map';
    else if (!p.state) hours = `opening hours as written on the map: "${raw}"`;
    else {
      const h = parseOpeningHours(raw);
      // The week from the day asked about, for the first few: a question about another day is
      // answered from it even when the time asked about was not filled in.
      const week = h && i < WEEK_ROWS ? weekText(h, r.at, r.ctx) : null;
      const day = h && !week ? hoursOnDay(h, r.at, r.ctx) : null;
      hours =
        `at that time: ${stateText(p.state, r.at)}` +
        (week ? `; by day: ${week}` : day ? `; hours on ${WD[r.at.getDay()]}: ${day}` : '') +
        `; as mapped: "${raw}"`;
    }
    const phone = p.tags.phone ?? p.tags['contact:phone'];
    return `${i + 1}. ${bits.join(', ')}. ${hours}.${phone ? ` Phone: ${phone}.` : ''}`;
  });
  return `${head}\n${lines.join('\n')}\n`;
}

/** The credit and the places' own map pages, under the answer. */
export function placeSources(found: Found[]): WebSource[] {
  const credit: WebSource = {
    name: 'OpenStreetMap',
    title: OSM_CREDIT,
    url: OSM_COPYRIGHT_URL,
    text: 'Map data from OpenStreetMap, available under the Open Database License (ODbL).',
    licence: 'ODbL',
  };
  const pages = found.slice(0, 3).map((p) => ({
    name: 'OpenStreetMap',
    title: p.name || kindOf(p.tags) || 'Place',
    url: `${OSM_SITE}/${p.id}`,
    text: [p.name, kindOf(p.tags), p.tags.opening_hours].filter(Boolean).join(' · '),
    licence: 'ODbL',
  }));
  return [credit, ...pages];
}
