/**
 * The places tool: places near the phone or in a town, and their opening hours, from
 * OpenStreetMap through a public Overpass server (ADR 19; the query and the rows are
 * web/places-logic.ts, the hours web/opening-hours-logic.ts). On request only, with Online lookup
 * on, never in the background. What leaves the phone is a small box around the point (rounded to
 * about 100 m) and the kind or name asked for. Replies are kept for an hour, so asking again sends
 * nothing.
 *
 * When OpenStreetMap can't answer (the server fails or is busy, or nothing is mapped there), the
 * question goes on to the usual online lookup, which opens the search window when it can't answer
 * either (ADR 18).
 */
import { countryFor, holidaysIn } from '@/integrations/holidays-logic';
import { sunTimes } from '@/integrations/sky-logic';
import { fetchJson, isOnline } from '@/web/lookup';
import { questionWikiLang } from '@/web/sources-logic';
import type { EvalContext, SunMinutes } from '@/web/opening-hours-logic';
import {
  bbox,
  KIND_RADII_M,
  NAME_RADIUS_M,
  overpassQuery,
  overpassUrl,
  parseOverpass,
  PLACE_KINDS,
  placeRows,
  placeSources,
  rankPlaces,
  roundPos,
  type LatLon,
  type Place,
  type PlaceAsk,
} from '@/web/places-logic';
import type { LiveResult } from './live-info';
import { onlineAllowed } from './online-access';
import { mayFind, stoppedReply } from './query-check';
import { currentRegion } from './region';

/** The answer's rows, words to say, or "ask the usual online lookup instead". */
export type PlacesResult = LiveResult | { lookup: true };

/** The server's limit is 10 s; a little more for the trip there and back. */
const WAIT_MS = 13_000;
const CACHE_MS = 60 * 60_000;
const CACHE_MAX = 40;
const cache = new Map<string, { at: number; places: Place[] }>();

const str = (v: unknown) => (typeof v === 'string' ? v : '');

/** The places in a box, from the hour's cache or the server; null when the server failed. */
async function placesIn(url: string): Promise<Place[] | null> {
  const kept = cache.get(url);
  if (kept && Date.now() - kept.at < CACHE_MS) return kept.places;
  const places = parseOverpass(await fetchJson(url, WAIT_MS));
  if (!places) return null;
  cache.set(url, { at: Date.now(), places });
  if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value!);
  return places;
}

/** For tests. */
export function clearPlacesCache() {
  cache.clear();
}

/** Public holidays of the phone's own country (for a place near the phone only). */
function homeHolidays(): EvalContext['holiday'] {
  let country: ReturnType<typeof countryFor> = null;
  try {
    country = countryFor(currentRegion().country ?? '');
  } catch {
    country = null;
  }
  if (!country) return undefined;
  const c = country;
  return (d) =>
    holidaysIn(c, d.getFullYear()).some(
      (h) => h.date.getMonth() === d.getMonth() && h.date.getDate() === d.getDate(),
    );
}

function sunAt(pos: LatLon): (d: Date) => SunMinutes {
  return (d) => {
    const t = sunTimes(d.getFullYear(), d.getMonth(), d.getDate(), pos.lat, pos.lon);
    if (t.kind !== 'times') return null;
    const mins = (x: Date) => x.getHours() * 60 + x.getMinutes();
    const rise = mins(t.rise);
    const set = mins(t.set);
    return {
      dawn: Math.max(0, rise - 30),
      sunrise: rise,
      sunset: set,
      dusk: Math.min(1439, set + 30),
    };
  };
}

function townKnown(name: string): boolean {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const loc = require('./location') as typeof import('./location');
  return !!loc.findTown(name);
}

/** Where to look: a named town, or the phone (asking for location the usual way). */
async function whereFor(
  near: string,
  named: boolean,
  question: string,
): Promise<{ pos: LatLon; town: string | null } | { text: string } | null> {
  /* eslint-disable @typescript-eslint/no-require-imports */
  const loc = require('./location') as typeof import('./location');
  const track = require('./location-track') as typeof import('./location-track');
  /* eslint-enable @typescript-eslint/no-require-imports */
  if (near) {
    const t = loc.findTown(near);
    if (t) return { pos: t, town: t.name };
    // A town the phone's list doesn't hold: the usual lookup searches the question instead.
    if (loc.wordsIn(near, question)) return null;
  }
  // A place's own name with no location allowed: no prompt for it, the lookup answers.
  if (named && !track.hasLocationPermission()) return null;
  const p = await loc.positionFor('', question);
  return 'text' in p ? p : { pos: p.pos, town: null };
}

export async function findPlaces(
  a: Record<string, unknown>,
  question: string,
  now: Date,
): Promise<PlacesResult> {
  const kind = PLACE_KINDS[str(a.kind)] ? str(a.kind) : undefined;
  let name = str(a.name).trim();
  let near = str(a.near).trim();
  // A kind of place "in <town>" with the town filled as the place's name: the town is where to
  // look (the phone's own place list says it is a town; no words are matched).
  if (kind && name && !near && townKnown(name)) {
    near = name;
    name = '';
  }
  if (!kind && !name) return { lookup: true };
  if (!onlineAllowed())
    return {
      text: 'Places and opening hours need Online lookup, which is off.',
      needsOnline: true,
    };
  if (!(await isOnline()))
    return {
      text: "There's no internet right now, so I can't get that. Ask again when you're back online.",
    };
  if (name && !(await mayFind(name))) return { text: await stoppedReply(question) };
  const where = await whereFor(near, !!name, question);
  if (!where) return { lookup: true };
  if ('text' in where) return { text: where.text };
  const from = roundPos(where.pos);
  const ask: PlaceAsk = {
    ...(kind ? { kind } : {}),
    ...(name ? { name, lang: questionWikiLang(question) } : {}),
  };
  const radii = name ? [NAME_RADIUS_M] : KIND_RADII_M;
  let places: Place[] = [];
  for (const r of radii) {
    const q = overpassQuery(ask, bbox(from, r));
    if (!q) return { lookup: true };
    const got = await placesIn(overpassUrl(q));
    if (got === null) {
      console.log('[places] OpenStreetMap did not answer: the usual lookup instead');
      return { lookup: true };
    }
    places = got;
    if (places.length) break;
  }
  if (!places.length) {
    console.log('[places] nothing mapped there: the usual lookup instead');
    return { lookup: true };
  }
  const at = typeof a.when === 'number' && Number.isFinite(a.when) ? new Date(a.when) : now;
  const ctx: EvalContext = {
    sun: sunAt(from),
    ...(where.town ? {} : { holiday: homeHolidays() }),
  };
  const found = rankPlaces(places, from, at, ctx, 5, !!name);
  console.log(`[places] ${places.length} mapped, ${found.length} given`);
  return {
    data: placeRows({
      found,
      from,
      town: where.town,
      at,
      now: at.getTime() === now.getTime(),
      ctx,
    }),
    web: placeSources(found),
  };
}
