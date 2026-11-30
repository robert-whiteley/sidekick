import {
  parseGeoPack,
  packFind,
  packNearest,
  packRegion,
  placesNear,
  popPeople,
  popSteps,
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

test('the places near a point: the closest ones, then each bigger than all nearer ones', () => {
  // Bloxham (a village near Banbury).
  const bloxham = { lat: 52.0205, lon: -1.3735 };
  const rows = placesNear(g, bloxham);
  expect(rows.length).toBeGreaterThan(6);
  expect(rows.length).toBeLessThanOrEqual(16);
  expect(rows[0].name).toBe('Bloxham');
  // Nearest first.
  for (let i = 1; i < rows.length; i++) expect(rows[i].km).toBeGreaterThanOrEqual(rows[i - 1].km);
  // After the closest six, every row has more people than all rows before it.
  for (let i = 6; i < rows.length; i++)
    expect(rows[i].people).toBeGreaterThan(Math.max(...rows.slice(0, i).map((r) => r.people)));
  const names = rows.map((r) => r.name);
  // So the nearest place of any size meant is in the rows: the town, the city, the big cities.
  expect(names).toEqual(expect.arrayContaining(['Banbury', 'Oxford', 'London']));
  const banbury = rows.find((r) => r.name === 'Banbury')!;
  expect(banbury.km).toBeGreaterThan(3);
  expect(banbury.km).toBeLessThan(8);
  // Raw figures: the people living there, as the pack keeps them (a log scale, two figures).
  expect(banbury.people).toBeGreaterThan(30_000);
  expect(banbury.people).toBeLessThan(70_000);
  // In a city, the first row is the city itself.
  const leeds = placesNear(g, { lat: 53.7965, lon: -1.5478 });
  expect(leeds[0].name).toBe('Leeds');
  expect(leeds[0].km).toBeLessThan(2);
  // Nothing within reach in mid-ocean.
  expect(placesNear(g, { lat: 40, lon: -40 })).toEqual([]);
  expect(popSteps(0)).toBe(0);
  expect(popSteps(1023)).toBe(80);
  expect(popPeople(80)).toBe(1000);
  expect(popPeople(popSteps(47_000))).toBeGreaterThan(44_000);
  expect(popPeople(popSteps(47_000))).toBeLessThan(50_000);
});
