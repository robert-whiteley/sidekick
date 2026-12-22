/**
 * Live smoke check of the places tool's source (src/web/places-logic.ts, ADR 19): the public
 * Overpass server is asked as the app asks it (the app-only User-Agent, a small box, a kind or a
 * name), the reply must parse into places, and the opening_hours tags found are read with the
 * app's own reader (src/web/opening-hours-logic.ts) to measure how many it covers. Exits 1 if a
 * query fails. Run: npx tsx scripts/open-sources/places-smoke.ts (open-sources-smoke.yml runs it:
 * dev sandboxes cannot reach the host). Requests are spaced well inside the server's guidance.
 */
import { USER_AGENT } from '../../src/web/lookup-logic';
import { parseOpeningHours } from '../../src/web/opening-hours-logic';
import {
  bbox,
  KIND_RADII_M,
  NAME_RADIUS_M,
  overpassQuery,
  overpassUrl,
  parseOverpass,
  placeRows,
  rankPlaces,
  roundPos,
  type PlaceAsk,
} from '../../src/web/places-logic';

const CASES: { label: string; pos: { lat: number; lon: number }; ask: PlaceAsk }[] = [
  {
    label: 'London, a museum by name',
    pos: { lat: 51.5074, lon: -0.1278 },
    ask: { name: 'British Museum' },
  },
  { label: 'Berlin, pharmacies', pos: { lat: 52.52, lon: 13.405 }, ask: { kind: 'pharmacy' } },
  {
    label: 'Paris, supermarkets',
    pos: { lat: 48.8566, lon: 2.3522 },
    ask: { kind: 'supermarket' },
  },
  { label: 'Tokyo, cafes', pos: { lat: 35.6812, lon: 139.7671 }, ask: { kind: 'cafe' } },
  {
    label: 'Madrid, a museum by its Spanish name',
    pos: { lat: 40.4168, lon: -3.7038 },
    ask: { name: 'Museo del Prado', lang: 'es' },
  },
  { label: 'New York, fuel', pos: { lat: 40.758, lon: -73.9855 }, ask: { kind: 'fuel' } },
];

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  let failed = 0;
  let tags = 0;
  let read = 0;
  const unread: string[] = [];
  for (const c of CASES) {
    const r = c.ask.name ? NAME_RADIUS_M : KIND_RADII_M[0];
    const q = overpassQuery(c.ask, bbox(roundPos(c.pos), r))!;
    const url = overpassUrl(q);
    const t0 = Date.now();
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
      });
      const ms = Date.now() - t0;
      const body = await res.text();
      let json: unknown = null;
      try {
        json = JSON.parse(body);
      } catch {
        json = null;
      }
      const places = res.ok ? parseOverpass(json) : null;
      console.log(`\n${c.label}: HTTP ${res.status} in ${ms} ms, ${places?.length ?? 'no'} places`);
      if (!places) {
        failed++;
        console.log(
          `  ${res.headers.get('content-type')}: ${body.replace(/\s+/g, ' ').slice(0, 900)}`,
        );
      } else {
        for (const p of places) {
          const oh = p.tags.opening_hours;
          if (!oh) continue;
          tags++;
          if (parseOpeningHours(oh)) read++;
          else if (unread.length < 40) unread.push(oh);
        }
        const at = new Date();
        const found = rankPlaces(places, c.pos, at, {}, 5, !!c.ask.name);
        console.log(placeRows({ found, from: c.pos, town: null, at, now: true, ctx: {} }));
      }
    } catch (e) {
      failed++;
      console.log(`\n${c.label}: FAILED ${String(e)}`);
    }
    await sleep(10_000);
  }
  console.log(`\nopening_hours read: ${read} of ${tags}`);
  for (const u of unread) console.log(`  not read: ${u}`);
  console.log(`\n${CASES.length - failed} of ${CASES.length} queries answered`);
  if (failed) process.exit(1);
}

void main();
