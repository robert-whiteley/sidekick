import { setGeoPack } from '@/engine/geo';
import { humanSourceUrl } from '@/web/source-link';
import { answerLocation, nearbyPlaces, positionFor, wordsIn } from '@/engine/location';
import { _resetLocationTrack, noteFix, onPlaceChange } from '@/engine/location-track';

declare const __dirname: string;

const mockFixes: {
  at: number;
  lat: number;
  lon: number;
  accM: number | null;
  speedMs?: number | null;
  source?: string;
}[] = [];
const mockPlaces: { id: number; name: string; lat: number; lon: number; radiusM: number }[] = [];
const mockSettings = {
  locationMemory: true,
  offTheRecord: false,
  webLookup: false,
  retentionDays: 0,
};
let mockHere: { lat: number; lon: number; accuracyM: number; at: number } | null = null;

jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: {
    hasLocationPermission: () => true,
    lastLocation: () => mockHere,
    kvGet: () => null,
    kvSet: () => {},
  },
}));
jest.mock('@/engine/settings', () => ({ getSettings: () => mockSettings }));
jest.mock('@/engine/hands-free', () => ({ carConnected: () => false }));
jest.mock('@/engine/places', () => ({
  askLocationPermission: async () => true,
  currentRegion: () => ({ country: 'GB', admin1: null }),
  placeName: () => 'Leeds, GB',
}));
jest.mock('@/web/weather', () => ({
  online: async () => true,
  forecastUnreachable: () => false,
  getForecast: async () => ({
    steps: Array.from({ length: 30 }, (_, h) => ({
      time: new Date(2026, 10, 26, h).toISOString(),
      data: {
        instant: { details: { air_temperature: 5 + h / 6, wind_speed: 2 } },
        next_1_hours: { summary: { symbol_code: 'cloudy' }, details: { precipitation_amount: 0 } },
      },
    })),
  }),
}));
jest.mock('expo-network', () => ({
  getNetworkStateAsync: async () => ({ isConnected: true, isInternetReachable: true }),
}));
jest.mock('@/memory/places-store', () => ({
  addFix: async (f: (typeof mockFixes)[number]) => {
    mockFixes.push(f);
    return true;
  },
  fixesBetween: async (from: number, to: number) =>
    mockFixes.filter((f) => f.at >= from && f.at < to).sort((a, b) => a.at - b.at),
  namedPlaces: async () => [...mockPlaces],
  namePlace: async (name: string, p: { lat: number; lon: number }) => {
    const x = { id: mockPlaces.length + 1, name, lat: p.lat, lon: p.lon, radiusM: 120 };
    mockPlaces.push(x);
    return x;
  },
  deletePlace: async (id: number) => {
    mockPlaces.splice(
      mockPlaces.findIndex((p) => p.id === id),
      1,
    );
  },
  pruneTrack: async () => {},
}));

const gym = { lat: 53.81, lon: -1.53 };
const now = new Date(2026, 10, 26, 16, 30);
const t0 = new Date(2026, 10, 26, 0, 0).getTime();

beforeEach(() => {
  mockFixes.length = 0;
  mockPlaces.length = 0;
  _resetLocationTrack();
  mockSettings.locationMemory = true;
  mockSettings.webLookup = false;
  mockHere = { ...gym, accuracyM: 15, at: Date.now() };
});

it('names a place and answers where am I', async () => {
  expect((await answerLocation('call this place the gym', { now }))?.text).toMatch(
    /Saved this spot as the gym/,
  );
  expect((await answerLocation('where am I?', { now }))?.text).toBe("You're at the gym (Leeds).");
});

it('will not save places off the record', async () => {
  expect((await answerLocation('this is home', { now, offRecord: true }))?.text).toMatch(
    /off the record/,
  );
  expect(mockPlaces).toEqual([]);
});

it('when was I last at a named place, and how long', async () => {
  mockPlaces.push({ id: 1, name: 'the gym', ...gym, radiusM: 120 });
  for (let t = 9 * 3600e3; t <= 10 * 3600e3; t += 15 * 60e3)
    mockFixes.push({ at: t0 + t, ...gym, accM: 10 });
  const last = await answerLocation('when was I last at the gym?', { now });
  expect(last?.text).toBe('You were last at the gym today at 09:00, for 1 h 20 min.');
  const long = await answerLocation('how long was I at the gym today?', { now });
  expect(long?.text).toBe('About 1 h 20 min at the gym today.');
});

it('unknown place names fall through to memory search', async () => {
  expect(await answerLocation('when was I last at zzqx?', { now })).toBeNull();
});

it('where did I park', async () => {
  const car = { lat: 53.8, lon: -1.53 };
  mockFixes.push({ at: t0 + 14 * 3600e3, ...car, accM: 10, source: 'parked' });
  const r = await answerLocation('where did I park?', { now });
  expect(r?.text).toMatch(
    /^Your car is about 1\.1 km south of here, in Leeds \(parked today at 14:00\)\.$/,
  );
});

it('where was I at a time without data', async () => {
  const r = await answerLocation('where was I at 3am?', { now });
  expect(r?.text).toMatch(/I don't know/);
  // Marked empty: the memory notes get a chance to answer first (assistant.ts).
  expect(r?.empty).toBe(true);
  expect((await answerLocation('where am I?', { now }))?.empty).toBeUndefined();
});

it('weather needs online lookup, and names the setting so its Approve card can be offered', async () => {
  const r = await answerLocation('will it rain today?', { now });
  expect(r?.text).toMatch(/Online lookup, which is off/);
  expect(r?.text).not.toMatch(/Settings/);
  expect(r?.needs).toBe('online_lookup');
});

it('the weather comes with a card and a source that is a page a person can open', async () => {
  mockSettings.webLookup = true;
  const r = await answerLocation("what's the weather today", { now });
  expect(r?.card).toMatchObject({ type: 'weather', when: 'Today', unit: 'C', sky: 'cloud' });
  expect(r?.text).toMatch(/^Today in Leeds: cloudy/);
  expect(r?.web?.[0]?.url).toBe('https://www.met.no/en');
  expect(humanSourceUrl(r!.web![0].url)).toBe(r!.web![0].url);
});

it('the places near here are handed to the model as raw rows, with no answer worked out', async () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { parseGeoPack } = require('@/engine/geo-pack') as typeof import('@/engine/geo-pack');
  const fs = jest.requireActual<{ readFileSync: (p: string) => Uint8Array }>('fs');
  setGeoPack(
    parseGeoPack(
      new Uint8Array(
        fs.readFileSync(
          `${__dirname}/../modules/sidekick-native/android/src/main/assets/geo/places500.bin`,
        ),
      ),
    ),
  );
  // Bloxham, a village near Banbury.
  mockHere = { lat: 52.0205, lon: -1.3735, accuracyM: 10, at: Date.now() };
  const near = await nearbyPlaces();
  if (!('data' in near)) throw new Error('no rows');
  const rows = near.data.split('\n').filter((l) => l.startsWith('- '));
  // Every row is name | distance | direction | people, nearest first.
  for (const r of rows) expect(r).toMatch(/^- .+ \| [\d.]+ k?m \| [a-z-]+ \| [\d,]+$/);
  expect(rows[0]).toMatch(/^- Bloxham \| /);
  expect(rows.find((r) => r.startsWith('- Banbury | 5.2 km | north-east | '))).toBeTruthy();
  expect(rows.find((r) => r.startsWith('- Oxford | 31 km | south | '))).toBeTruthy();
  // The rows are data: no sentence says which is "the nearest town" or "the nearest city".
  expect(near.data).not.toMatch(/nearest (town|city) is|You're in/);
  // The old canned question no longer has an answer in code.
  expect(await answerLocation('what is the nearest city', { now })).toBeNull();
  // No place list: said in the rows' place, for the model.
  setGeoPack(null);
  const none = await nearbyPlaces();
  expect('data' in none && none.data).toMatch(/no rows/);
  // No fix: said plainly, nothing for the model.
  mockHere = null;
  expect(await nearbyPlaces()).toEqual({
    text: "I can't get your location right now. Is location turned on?",
  });
});

it('location memory off: history questions say so, where am I still works', async () => {
  mockSettings.locationMemory = false;
  expect((await answerLocation('where did I park', { now }))?.text).toMatch(
    /Location memory is off/,
  );
  expect((await answerLocation('where am I', { now }))?.text).toMatch(/You're in Leeds/);
});

it('reports entering and leaving named places', async () => {
  mockPlaces.push({ id: 1, name: 'the gym', ...gym, radiusM: 120 });
  const seen: string[] = [];
  onPlaceChange((e) => seen.push(`${e.type}:${e.place.name}`));
  await noteFix({ at: 1, ...gym });
  await noteFix({ at: 2, lat: 53.9, lon: -1.5 });
  expect(seen).toEqual(['enter:the gym', 'leave:the gym']);
});

it('a place the model made up for "near me" means where the phone is; a named unknown one does not', async () => {
  mockHere = { lat: 53.8, lon: -1.55, accuracyM: 20, at: Date.now() };
  const here = await positionFor('here', 'was there an earthquake near me this week?');
  expect('pos' in here && here.pos.lat).toBe(53.8);
  expect(await positionFor('Zzyzxville', 'sunset in Zzyzxville?')).toEqual({
    text: "I don't know a place called Zzyzxville. Try a bigger town nearby.",
  });
  expect(wordsIn('São Paulo', 'sunrise in sao paulo tomorrow')).toBe(true);
  expect(wordsIn('here', 'was there an earthquake')).toBe(false);
  // No spaces between words: 京都 stands in the request, 東京 does not.
  expect(wordsIn('京都', '今夜の京都は寒いですか?')).toBe(true);
  expect(wordsIn('東京', '今夜の京都は寒いですか?')).toBe(false);
});
