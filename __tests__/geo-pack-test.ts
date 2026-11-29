import {
  CITY_MIN_PEOPLE,
  nearestBySize,
  parseGeoPack,
  packFind,
  packNearest,
  packRegion,
  popSteps,
  TOWN_MIN_PEOPLE,
  utf8,
} from '@/engine/geo-pack';

declare const __dirname: string;
const fs = jest.requireActual<{ readFileSync: (p: string) => Uint8Array }>('fs');
const bytes = new Uint8Array(
  fs.readFileSync(
    `${__dirname}/../modules/sidekick-native/android/src/main/assets/geo/places500.bin`,
  ),
);
const g = parseGeoPack(bytes);

test('the bundled pack has towns and villages', () => {
  expect(g.n).toBeGreaterThan(200_000);
  expect(packNearest(g, { lat: 53.7965, lon: -1.5478 })).toBe('Leeds, GB');
  expect(packNearest(g, { lat: 48.8566, lon: 2.3522 })).toBe('Paris, FR');
  // Bloxham, a village of ~3,500 about 5 km from Banbury: named itself, not the town.
  expect(packNearest(g, { lat: 52.0205, lon: -1.3735 })).toBe('Bloxham, GB');
  // Banbury town centre.
  expect(packNearest(g, { lat: 52.0629, lon: -1.3398 })).toBe('Banbury, GB');
});

test('regions and nothing at sea', () => {
  expect(packRegion(g, { lat: 34.05, lon: -118.24 })).toEqual({ country: 'US', admin1: 'CA' });
  expect(packRegion(g, { lat: 53.7965, lon: -1.5478 }).country).toBe('GB');
  expect(packRegion(g, { lat: 0, lon: -140 })).toEqual({ country: null, admin1: null });
  expect(packNearest(g, { lat: 40, lon: -40 })).toBeNull();
});

test('finding a place by name picks the biggest', () => {
  expect(packFind(g, 'Paris')).toMatchObject({ name: 'Paris', country: 'FR' });
  expect(packFind(g, 'banbury')).toMatchObject({ name: 'Banbury', country: 'GB' });
  expect(packFind(g, 'Zürich')).toMatchObject({ country: 'CH' });
  expect(packFind(g, 'xx')).toBeNull();
  expect(packFind(g, 'Nowhereville Qqq')).toBeNull();
});

test('a pack read from an unaligned buffer still works', () => {
  const shifted = new Uint8Array(bytes.length + 1);
  shifted.set(bytes, 1);
  expect(packNearest(parseGeoPack(shifted.subarray(1)), { lat: 53.7965, lon: -1.5478 })).toBe(
    'Leeds, GB',
  );
});

test('utf8 decoding', () => {
  expect(
    utf8(new Uint8Array([0x5a, 0xc3, 0xbc, 0x72, 0xe2, 0x82, 0xac, 0xf0, 0x9f, 0x98, 0x80])),
  ).toBe('Zür€😀');
  expect(() => parseGeoPack(new Uint8Array(64))).toThrow();
});

test('the nearest town and city, told apart by the population the pack keeps', () => {
  // Bloxham (a village): the nearest town is Banbury; the nearest city is further off.
  const bloxham = { lat: 52.0205, lon: -1.3735 };
  const town = nearestBySize(g, bloxham, TOWN_MIN_PEOPLE)[0];
  expect(town.name).toBe('Banbury');
  expect(town.km).toBeGreaterThan(3);
  expect(town.km).toBeLessThan(8);
  const city = nearestBySize(g, bloxham, CITY_MIN_PEOPLE)[0];
  expect(city.name).not.toBe('Banbury');
  expect(city.name).not.toBe('Bloxham');
  expect(city.km).toBeGreaterThan(town.km);
  expect(city.km).toBeLessThan(60);
  // In a city, the first is the city itself and the next one follows.
  const leeds = nearestBySize(g, { lat: 53.7965, lon: -1.5478 }, CITY_MIN_PEOPLE);
  expect(leeds[0].name).toBe('Leeds');
  expect(leeds[0].km).toBeLessThan(2);
  expect(leeds[1].km).toBeGreaterThan(leeds[0].km);
  // Nothing within reach in mid-ocean.
  expect(nearestBySize(g, { lat: 40, lon: -40 }, TOWN_MIN_PEOPLE)).toEqual([]);
  expect(popSteps(0)).toBe(0);
  expect(popSteps(1023)).toBe(80);
});
