/**
 * "The nearest town", "the nearest city", "what's near here": the location tool hands the model
 * raw rows of the places around (name, distance, direction, people) and the model answers.
 * Code does not decide what a town or a city is: there is no population cut-off in that path.
 * (The rows themselves are checked in location-answer-test.ts and geo-pack-test.ts.)
 */
import { nearbyPart } from '@/engine/location';
import { toolByName } from '@/engine/tools-logic';

declare const __dirname: string;

jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: { kvGet: () => null, kvSet: () => {}, hasLocationPermission: () => true },
}));
jest.mock('@op-engineering/op-sqlite', () => ({ open: jest.fn() }));
jest.mock('@/engine/hands-free', () => ({ carConnected: () => false }));
jest.mock('@/engine/places', () => ({
  askLocationPermission: async () => true,
  currentRegion: () => ({ country: 'GB', admin1: null }),
  placeName: () => null,
}));
jest.mock('@/memory/places-store', () => ({}));

const fs = jest.requireActual<{ readFileSync: (p: string, e: string) => string }>('fs');
const src = (f: string) => fs.readFileSync(`${__dirname}/../src/engine/${f}`, 'utf8');

/** The source of one top-level function, from its name to the next top-level declaration. */
function body(file: string, name: string): string {
  const s = src(file);
  const a = s.indexOf(`function ${name}(`);
  if (a < 0) throw new Error(`${name} is not in ${file}`);
  const next = s.slice(a + 1).search(/\n(export |async |function |const |\/\*\*)/);
  return s.slice(a, next < 0 ? undefined : a + 1 + next);
}

it('the tool has one value for every "nearest" question, with no size in it', () => {
  const q = toolByName('location')!.args.question;
  expect(q.values).toContain('nearest_places');
  expect(q.values?.filter((v) => /town|city|village/.test(v))).toEqual([]);
});

it('the output is rows: one line per place with its distance, direction and people', () => {
  const here = { lat: 52.0205, lon: -1.3735 };
  const part = nearbyPart(here, [
    { name: 'Bloxham', lat: 52.0205, lon: -1.3735, km: 0.1, people: 3400 },
    { name: 'Banbury', lat: 52.0629, lon: -1.3398, km: 5.2, people: 47000 },
    { name: 'Oxford', lat: 51.752, lon: -1.2577, km: 31, people: 170000 },
  ]);
  const lines = part.split('\n');
  expect(lines.filter((l) => l.startsWith('- '))).toEqual([
    '- Bloxham | 100 m | north | 3,400',
    '- Banbury | 5.2 km | north-east | 47,000',
    '- Oxford | 31 km | south | 170,000',
  ]);
  // Nothing is concluded for the model: no row is called a town or a city, none is picked.
  expect(part).not.toMatch(/\b(is a|is the nearest|nearest (town|city) is)\b/);
  expect(lines.at(-2)).toMatch(/^The first rows are the closest places of any size/);
});

it('no population cut-off decides anything in that code path', () => {
  // No size constant, and no helper that filters places by a size, anywhere in the engine.
  for (const f of ['geo-pack.ts', 'location.ts', 'location-logic.ts', 'tools.ts', 'geo.ts'])
    expect({ f, hit: /MIN_PEOPLE|nearestBySize|TOWN_|CITY_|minPeople/.exec(src(f))?.[0] }).toEqual({
      f,
      hit: undefined,
    });
  // The functions that choose and print the rows compare places only with each other: no
  // number of people is written in them (no figure of four or more digits, no size compared
  // with a constant).
  for (const [file, name] of [
    ['geo-pack.ts', 'placesNear'],
    ['location.ts', 'nearbyPart'],
    ['location.ts', 'nearbyPlaces'],
  ]) {
    const code = body(file, name).replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    expect({ name, hit: /\b\d[\d_]{3,}\b/.exec(code)?.[0] }).toEqual({ name, hit: undefined });
    expect({ name, hit: /(pop\[[^\]]*\]|people)\s*[<>]=?\s*\d/.exec(code)?.[0] }).toEqual({
      name,
      hit: undefined,
    });
  }
  // The rows are chosen by distance, and by a place having more people than every nearer one.
  expect(body('geo-pack.ts', 'placesNear')).toMatch(/g\.pop\[x\.i\] > biggest/);
});
