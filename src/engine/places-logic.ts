/**
 * Places near the phone, from the offline places packs (knowledge-packs.ts, one per country; built
 * from the Overture Maps places theme by scripts/build-places-pack.py): the search box around a
 * position, the ranking of what the full-text search found by how well it matches and how far it
 * is, and the reply. Pure: no files, no location lookup.
 *
 * Opening hours are not in the data, and there is no routing (docs/research/offline-routing.md):
 * the reply names the distance and direction, and the maps app does the rest when there is one.
 */
import { bearingWord, distanceText } from './location-logic';
import { haversineM } from './place-logic';
import type { LatLon } from './place-logic';

export type PlaceRow = {
  name: string;
  kind: string;
  lat: number;
  lon: number;
  addr: string;
  phone: string;
  web: string;
  /** The full-text score (bm25: lower, more negative, is better). */
  rank: number;
};

/** Search radii in metres: the nearest ring that holds enough matches is used. */
export const RADII_M = [2000, 8000, 30000];

/** The latitude and longitude box around [at] that holds every point within [radiusM] of it. */
export function searchBox(at: LatLon, radiusM: number) {
  const dLat = radiusM / 111_320;
  const dLon = radiusM / (111_320 * Math.max(0.05, Math.cos((at.lat * Math.PI) / 180)));
  return {
    minLat: at.lat - dLat,
    maxLat: at.lat + dLat,
    minLon: at.lon - dLon,
    maxLon: at.lon + dLon,
  };
}

/** How much a kilometre costs in the ranking: a match 3 km away must be clearly better to win. */
const KM_COST = 0.35;

/**
 * The best [max] places: the match first, the distance second. With no position (location is off)
 * only the match counts.
 */
export function rankPlaces(rows: PlaceRow[], at: LatLon | null, max = 5) {
  return rows
    .map((r) => {
      const m = at ? haversineM(at, r) : null;
      return { r, m, score: r.rank + (m === null ? 0 : (m / 1000) * KM_COST) };
    })
    .sort((a, b) => a.score - b.score)
    .slice(0, max)
    .map((x) => ({ ...x.r, meters: x.m }));
}

export type Found = PlaceRow & { meters: number | null };

/** One place as a line: "Blue Bean Cafe, coffee shop, 300 m north-east: 1 High St, Oxford; +44 …". */
export function placeLine(p: Found, at: LatLon | null): string {
  const where = p.meters === null || !at ? '' : `, ${distanceText(p.meters)} ${bearingWord(at, p)}`;
  const facts = [p.addr, p.phone, p.web].filter(Boolean).join('; ');
  return `${p.name}, ${p.kind}${where}${facts ? `: ${facts}` : ''}`;
}

/** The spoken and shown reply for [found] places; null when there are none. */
export function placesReply(found: Found[], at: LatLon | null): string | null {
  if (!found.length) return null;
  const head = at
    ? 'Closest on this phone (offline places data, Overture Maps):'
    : 'Found on this phone (offline places data, Overture Maps; there is no recent location, so these are not sorted by distance):';
  return `${head}\n${found.map((p, i) => `${i + 1}. ${placeLine(p, at)}`).join('\n')}\nOpening hours are not in this data.`;
}
