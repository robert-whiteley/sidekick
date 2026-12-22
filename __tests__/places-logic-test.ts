import { isOverpass } from '@/web/rate-limit';
import {
  bbox,
  direction,
  distanceText,
  nameKeys,
  nameRegex,
  OSM_COPYRIGHT_URL,
  OVERPASS_HOST,
  OVERPASS_URL,
  overpassQuery,
  overpassUrl,
  parseOverpass,
  PLACE_KINDS,
  placeRows,
  placeSources,
  rankPlaces,
  roundPos,
  type Place,
} from '@/web/places-logic';

const here = { lat: 51.5, lon: -0.12 };
// Mon 21 Dec 2026, 10:00 local.
const mon10 = new Date(2026, 11, 21, 10, 0);

const place = (id: number, name: string, dLat: number, tags: Record<string, string>): Place => ({
  id: `node/${id}`,
  name,
  pos: { lat: here.lat + dLat, lon: here.lon },
  tags: { name, ...tags },
});

describe('places: what is sent', () => {
  it('the host is the one URL, and the rate window knows it', () => {
    expect(OVERPASS_URL).toBe(`https://${OVERPASS_HOST}/api/interpreter`);
    expect(isOverpass(overpassUrl('[out:json];'))).toBe(true);
    expect(isOverpass('https://overpass-api.de/api/interpreter')).toBe(false);
  });

  it('rounds the position to about 100 m and boxes it', () => {
    expect(roundPos({ lat: 51.507412, lon: -0.127758 })).toEqual({ lat: 51.507, lon: -0.128 });
    const [s, w, n, e] = bbox(here, 2500);
    expect(n - s).toBeCloseTo(0.045, 2);
    expect(e - w).toBeGreaterThan(n - s);
  });

  it('asks for a kind by its OpenStreetMap tags, in the box only', () => {
    const q = overpassQuery({ kind: 'pharmacy' }, [1, 2, 3, 4])!;
    expect(q).toContain('nwr["amenity"="pharmacy"](1,2,3,4);');
    expect(q).toContain('nwr["healthcare"="pharmacy"](1,2,3,4);');
    expect(q).toMatch(/^\[out:json\]\[timeout:\d+\];/);
    expect(q).toMatch(/out tags center \d+;$/);
  });

  it('asks for a name in the map’s name tags and the question’s language, case-insensitive', () => {
    const q = overpassQuery({ name: 'Museo del Prado', lang: 'es' }, [1, 2, 3, 4])!;
    expect(q).toContain('nwr["name"~"Museo del Prado",i](1,2,3,4);');
    expect(q).toContain('nwr["name:es"~"Museo del Prado",i](1,2,3,4);');
    expect(q).toContain('nwr["brand"~"Museo del Prado",i](1,2,3,4);');
    // Indexed keys only: no key expression, which makes the server read every tag in the box.
    expect(q).not.toContain('[~');
    expect(nameKeys(null)).not.toContain('name:null');
    expect(nameKeys('en').filter((k) => k === 'name:en')).toHaveLength(1);
    expect(nameKeys('x"]')).toEqual(nameKeys(null));
  });

  it('a kind and a name together narrow the kind', () => {
    const q = overpassQuery({ kind: 'cafe', name: 'Blue Door' }, [1, 2, 3, 4])!;
    expect(q).toContain('nwr["amenity"="cafe"]["name"~"Blue Door",i](1,2,3,4);');
  });

  it('nothing to ask: no query', () => {
    expect(overpassQuery({}, [1, 2, 3, 4])).toBeNull();
    expect(overpassQuery({ kind: 'spaceport' }, [1, 2, 3, 4])).toBeNull();
  });

  it('a name cannot break out of its quotes or the expression', () => {
    expect(nameRegex('Joe\'s "Bar" (old) .*')).toBe('Joe.s .Bar. .old. ..');
    expect(nameRegex('Café Ümlaut 東京')).toBe('Café Ümlaut 東京');
    expect(nameRegex('x'.repeat(100))).toHaveLength(60);
  });

  it('every kind maps to tags', () => {
    for (const tags of Object.values(PLACE_KINDS)) {
      expect(tags.length).toBeGreaterThan(0);
      for (const [k, v] of tags) expect(`${k}=${v}`).toMatch(/^[a-z_:]+=[a-z_]+$/);
    }
  });
});

describe('places: reading the reply', () => {
  it('reads nodes and the centres of ways, and skips the malformed', () => {
    const got = parseOverpass({
      elements: [
        { type: 'node', id: 1, lat: 51.5, lon: -0.1, tags: { name: 'A', opening_hours: '24/7' } },
        { type: 'way', id: 2, center: { lat: 51.6, lon: -0.2 }, tags: { name: 'B' } },
        { type: 'node', id: 3 },
        { type: 'area', id: 4, lat: 1, lon: 1 },
        null,
      ],
    });
    expect(got?.map((p) => p.id)).toEqual(['node/1', 'way/2']);
    expect(got?.[1].pos).toEqual({ lat: 51.6, lon: -0.2 });
    expect(parseOverpass({ remark: 'runtime error' })).toBeNull();
    expect(parseOverpass({ elements: [], remark: 'runtime error: Query timed out' })).toBeNull();
    expect(parseOverpass(null)).toBeNull();
    expect(parseOverpass({ elements: [] })).toEqual([]);
  });

  it('nearest first, with the state at the time asked, and an open one if none near is', () => {
    const places = [
      place(1, 'Far Open', 0.05, { amenity: 'pharmacy', opening_hours: 'Mo-Su 08:00-20:00' }),
      place(2, 'Near Shut', 0.001, { amenity: 'pharmacy', opening_hours: 'Sa 09:00-12:00' }),
      place(3, 'Mid Shut', 0.01, { amenity: 'pharmacy', opening_hours: 'Su 10:00-12:00' }),
    ];
    const found = rankPlaces(places, here, mon10, {}, 2);
    expect(found.map((p) => p.name)).toEqual(['Near Shut', 'Mid Shut', 'Far Open']);
    expect(found[0].state?.open).toBe(false);
    expect(found[2].state?.open).toBe(true);
  });

  it('asked by name: the place itself, with its hours, before what shares its name', () => {
    const places = [
      place(1, 'Grand Museum', 0.001, { highway: 'bus_stop' }),
      place(2, 'Grand Museum', 0.02, { tourism: 'museum', opening_hours: 'Mo-Su 10:00-17:00' }),
      place(3, 'Grand Museum Shop', 0.005, { shop: 'gift' }),
    ];
    expect(rankPlaces(places, here, mon10, {}, 5, true).map((p) => p.id)).toEqual([
      'node/2',
      'node/3',
      'node/1',
    ]);
    expect(rankPlaces(places, here, mon10, {}, 5).map((p) => p.id)[0]).toBe('node/1');
  });

  it('one shop mapped twice (a point and its building) is listed once', () => {
    const twice = [
      place(1, 'Same', 0.001, { shop: 'bakery' }),
      { ...place(2, 'Same', 0.0011, { shop: 'bakery' }), id: 'way/2' },
    ];
    expect(rankPlaces(twice, here, mon10, {})).toHaveLength(1);
  });

  it('rows give the name, kind, distance, the state and the tag as mapped', () => {
    const found = rankPlaces(
      [
        place(1, 'Corner Chemist', 0.003, {
          amenity: 'pharmacy',
          opening_hours: 'Mo-Fr 09:00-18:00',
          'addr:housenumber': '12',
          'addr:street': 'High Street',
        }),
        place(2, '', 0.004, { amenity: 'pharmacy' }),
        place(3, 'Odd Hours', 0.005, {
          amenity: 'pharmacy',
          opening_hours: 'week 1-26 Mo 09:00-10:00',
        }),
      ],
      here,
      mon10,
      {},
    );
    const rows = placeRows({ found, from: here, town: null, at: mon10, now: true, ctx: {} });
    expect(rows).toContain('Mon 21 Dec 10:00');
    expect(rows).toContain('1. Corner Chemist, pharmacy, 330 m north, 12 High Street.');
    expect(rows).toContain('open, closes 18:00');
    expect(rows).toContain(
      'by day: Mon 09:00-18:00; Tue 09:00-18:00; Wed 09:00-18:00; Thu 09:00-18:00; Fri 09:00-18:00; Sat closed; Sun closed',
    );
    expect(rows).toContain('2. (no name on the map), pharmacy');
    expect(rows).toContain('no opening hours on the map');
    expect(rows).toContain('opening hours as written on the map: "week 1-26 Mo 09:00-10:00"');
    const town = placeRows({ found, from: here, town: 'Leeds', at: mon10, now: false, ctx: {} });
    expect(town).toContain('around the centre of Leeds');
    expect(town).toContain('time asked about');
  });

  it('the OpenStreetMap credit comes first under every answer, then the map pages', () => {
    const found = rankPlaces([place(7, 'A', 0.001, { shop: 'bakery' })], here, mon10, {});
    const src = placeSources(found);
    expect(src[0].url).toBe(OSM_COPYRIGHT_URL);
    expect(src[0].title).toContain('OpenStreetMap');
    expect(src[0].licence).toBe('ODbL');
    expect(src[1].url).toBe('https://www.openstreetmap.org/node/7');
  });

  it('distance and direction in words', () => {
    expect(distanceText(4)).toBe('10 m');
    expect(distanceText(456)).toBe('460 m');
    expect(distanceText(1530)).toBe('1.5 km');
    expect(distanceText(23_400)).toBe('23 km');
    expect(direction(here, { lat: here.lat + 0.01, lon: here.lon })).toBe('north');
    expect(direction(here, { lat: here.lat, lon: here.lon - 0.01 })).toBe('west');
    expect(direction(here, { lat: here.lat - 0.01, lon: here.lon + 0.016 })).toBe('south-east');
  });
});
