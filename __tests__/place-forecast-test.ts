/**
 * A forecast is for the place the person named, or says why there is none (fix/place-forecast;
 * phone, 22 Dec: a walk in a named town got the forecast for the town the phone was in). Also a
 * storage trouble's rows. Every request and place use here is made up; the pack is the app's own.
 */
import { setGeoPack } from '@/engine/geo';
import { packFindAll, parseGeoPack } from '@/engine/geo-pack';
import { placeFor, placeLabel } from '@/engine/location-logic';
import { answerLocation, countryOf, namedPlace } from '@/engine/location';
import { needArgs, SETTLED_NOTE } from '@/engine/fill-call';
import { toolByName } from '@/engine/tools-logic';
import { storageRowsText } from '@/integrations/extras-logic';
import { parseWeatherQuestion, weatherPhrase } from '@/web/weather-logic';

declare const __dirname: string;

const mockSettings = { locationMemory: true, offTheRecord: false, webLookup: true };
let mockHere: { lat: number; lon: number; accuracyM: number; at: number } | null = null;
let mockAsked: { lat: number; lon: number }[] = [];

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
  getForecast: async (lat: number, lon: number) => {
    mockAsked.push({ lat, lon });
    return {
      steps: Array.from({ length: 30 }, (_, h) => ({
        time: new Date(2026, 10, 26, h).toISOString(),
        data: {
          instant: { details: { air_temperature: 5, wind_speed: 2 } },
          next_1_hours: {
            summary: { symbol_code: 'cloudy' },
            details: { precipitation_amount: 0 },
          },
        },
      })),
    };
  },
}));
jest.mock('expo-network', () => ({
  getNetworkStateAsync: async () => ({ isConnected: true, isInternetReachable: true }),
}));
jest.mock('@/memory/places-store', () => ({
  addFix: async () => true,
  fixesBetween: async () => [],
  listPlaces: async () => [],
  pruneFixes: async () => 0,
}));

const fs = jest.requireActual<{ readFileSync: (p: string) => Uint8Array }>('fs');
const g = parseGeoPack(
  new Uint8Array(
    fs.readFileSync(
      `${__dirname}/../modules/sidekick-native/android/src/main/assets/geo/places500.bin`,
    ),
  ),
);
const find = (n: string, near?: boolean) => packFindAll(g, n, near);
const now = new Date(2026, 10, 26, 9, 0);

beforeEach(() => {
  setGeoPack(g);
  mockAsked = [];
  // Leeds.
  mockHere = { lat: 53.8, lon: -1.55, accuracyM: 20, at: Date.now() };
});

describe('the tool’s own words carry the place whole', () => {
  it('a place of any script and any number of words is read back as written, with the day', () => {
    expect(parseWeatherQuestion(weatherPhrase('Hexham', 'Sunday'))).toMatchObject({
      town: 'Hexham',
      when: 0,
      named: true,
    });
    expect(parseWeatherQuestion(weatherPhrase('Tromsø', 'tomorrow'))).toMatchObject({
      town: 'Tromsø',
      when: 'tomorrow',
    });
    expect(parseWeatherQuestion(weatherPhrase('Stratford upon Avon', 'on Friday'))).toMatchObject({
      town: 'Stratford upon Avon',
      when: 5,
    });
    expect(parseWeatherQuestion(weatherPhrase('京都', ''))).toMatchObject({ town: '京都' });
  });

  it('no place: none is read, whatever the day words hold', () => {
    expect(parseWeatherQuestion(weatherPhrase('', 'in two days'))?.named).toBeUndefined();
    expect(parseWeatherQuestion(weatherPhrase('  ', 'tomorrow'))).toMatchObject({
      town: null,
      when: 'tomorrow',
    });
  });

  it('a day the argument step left in the request’s language is still that day', () => {
    expect(parseWeatherQuestion(weatherPhrase('Bamberg', 'Samstag'))?.when).toBe(6);
    expect(parseWeatherQuestion(weatherPhrase('Rennes', 'demain'))?.when).toBe('tomorrow');
    expect(parseWeatherQuestion(weatherPhrase('Oviedo', 'el jueves'))?.when).toBe(4);
  });
});

describe('the place a person named (placeFor)', () => {
  it('a town by its whole name, case and accents apart, labelled with its country', () => {
    for (const [said, label] of [
      ['Hexham', 'Hexham, GB'],
      ['hexham', 'Hexham, GB'],
      ['Malaga', 'Málaga, ES'],
      ['Zwolle', 'Zwolle, NL'],
      ['the Hague', 'The Hague, NL'],
    ])
      expect(placeFor(said, find, 'GB')).toMatchObject({ label });
  });

  it('a made-up place, a region and a slip of the keyboard are asked about, never guessed', () => {
    expect(placeFor('Zorbleton', find, 'GB')).toEqual({
      ask: 'I don’t know a place called Zorbleton. Say a town there or near it.',
    });
    const slip = placeFor('Shefield', find, 'GB');
    expect(slip).toEqual({
      ask: 'I don’t know a place called Shefield. Did you mean Sheffield, GB?',
    });
    // A region is no town of the list: nothing is shown for a town that shares a word with it.
    const region = placeFor('Yorkshire Dales', find, 'GB');
    expect('ask' in region && region.ask).toMatch(/^I don’t know a place called Yorkshire Dales\./);
  });

  it('two places are asked about, with both named', () => {
    const two = placeFor('Leeds or York', find, 'GB');
    expect(two).toEqual({
      ask: 'I can show the forecast for one place at a time: Leeds, GB or York, GB?',
    });
    expect('ask' in placeFor('Rennes, Nantes', find, 'GB')).toBe(true);
  });

  it('one name in the phone’s country and, bigger, abroad: the one at home, and the other is said', () => {
    expect(placeFor('Perth', find, 'GB')).toMatchObject({
      label: 'Perth, GB',
      also: 'There is also Perth, AU: say “Perth, AU” for that one.',
    });
    // Abroad the biggest is the one meant; at home the home one is, when it is the biggest.
    expect(placeFor('Perth', find, 'FR')).toMatchObject({ label: 'Perth, AU' });
    expect(placeFor('Perth', find, 'AU')).toMatchObject({ label: 'Perth, AU' });
    expect(placeFor('Perth, AU', find, 'GB', countryOf)).toMatchObject({ label: 'Perth, AU' });
    expect(placeFor('Perth, Australia', find, 'GB', countryOf)).toMatchObject({
      label: 'Perth, AU',
    });
    expect(countryOf('Vereinigtes Königreich')).toBe('GB');
    expect(countryOf('Cumbria')).toBeNull();
  });

  it('the label is the place’s own name', () => {
    const p = find('keswick')[0];
    expect(placeLabel(p)).toBe('Keswick, GB');
    expect(namedPlace('Keswick')).toMatchObject({ label: 'Keswick, GB' });
  });
});

describe('the forecast for a named place', () => {
  it('is for that place, and says so', async () => {
    const r = await answerLocation(weatherPhrase('Keswick', 'today'), {
      now,
      asked: 'is it dry enough today for a walk in Keswick?',
    });
    expect(r?.text).toMatch(/in Keswick, GB/);
    expect(r?.card).toMatchObject({ type: 'weather', place: 'Keswick, GB' });
    // Keswick, not Leeds where the phone is.
    expect(mockAsked[0].lat).toBeCloseTo(54.6, 1);
    expect(mockAsked[0].lon).toBeCloseTo(-3.13, 1);
  });

  it('a place that cannot be found gets no forecast at all', async () => {
    for (const [place, asked] of [
      ['Zorbleton', 'Is Friday warm enough for the beach in Zorbleton?'],
      ['Shefield', 'Will it rain in Shefield tomorrow?'],
      ['Leeds or York', 'Wetter in Leeds or York on Saturday?'],
      ['Schwarzwald', 'Wie wird das Wetter im Schwarzwald am Sonntag?'],
    ]) {
      const r = await answerLocation(weatherPhrase(place, 'Saturday'), { now, asked });
      expect(r?.card).toBeUndefined();
      expect(r?.text).toMatch(/I don’t know a place called|one place at a time/);
    }
    expect(mockAsked).toEqual([]);
    // The offline queue and a setting's card keep only the tool's words: as strict.
    const later = await answerLocation(weatherPhrase('Zorbleton', 'tomorrow'), { now });
    expect(later?.text).toMatch(/I don’t know a place called Zorbleton/);
  });

  it('no place named, or the argument step’s own word for here: where the phone is, named', async () => {
    const none = await answerLocation(weatherPhrase('', 'today'), {
      now,
      asked: 'Should I hang the washing out today?',
    });
    expect(none?.text).toMatch(/in Leeds/);
    const here = await answerLocation(weatherPhrase('current location', 'today'), {
      now,
      asked: 'Do I need a coat today?',
    });
    expect(here?.card).toMatchObject({ place: 'Leeds' });
    expect(mockAsked.every((p) => p.lat === 53.8)).toBe(true);
  });
});

describe('a settled pick the argument step declined', () => {
  it('code reads the day only, so the place is asked for once more', () => {
    expect(needArgs(toolByName('weather')!, 'Is Saturday any good for a walk in Hexham?', now))
      // The place is the model's to read: code has no words for one.
      .toEqual({ day: 'Saturday' });
    expect(SETTLED_NOTE).toMatch(/depends on what it reads/);
  });
});

describe('a storage trouble’s rows', () => {
  it('hold the figures and where the phone lists what takes the space', () => {
    const android = storageRowsText(21.4e9, 64e9, 'android');
    expect(android).toMatch(/^Phone storage: 21 GB free of 64 GB \(33% free\)\n/);
    expect(android).toMatch(/Settings > Storage/);
    expect(storageRowsText(3.2e9, 128e9, 'ios')).toMatch(
      /3\.2 GB free of 128 GB \(3% free\)\n.*iPhone Storage/,
    );
  });
});

describe('the argument step asked again after declining a settled pick', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { fillCall } = require('@/engine/fill-call') as typeof import('@/engine/fill-call');
  const q = 'Is Saturday any good for a walk in Hexham?';
  const run = (replies: string[], sure = true) => {
    const prompts: string[] = [];
    return fillCall(q, 'weather', {
      now,
      ...(sure ? { sure: true } : {}),
      ask: async (p: string) => {
        prompts.push(p);
        return replies[prompts.length - 1] ?? '';
      },
    }).then((r) => ({ r, prompts }));
  };

  it('keeps the place the request names, however the reply is shaped', async () => {
    const a = await run([
      '{"none":true}',
      '{"tool_name":"weather","place":"Hexham","day":"Saturday"}',
    ]);
    expect(a.r).toMatchObject({ tool: 'weather', args: { place: 'Hexham', day: 'Saturday' } });
    expect(a.prompts).toHaveLength(2);
    expect(a.prompts[1]).toContain(SETTLED_NOTE);
    const b = await run(['{"none":true}', '{"arguments":{"place":"Hexham"}}']);
    // The day code read stays when the reply has none.
    expect(b.r).toMatchObject({ tool: 'weather', args: { place: 'Hexham', day: 'Saturday' } });
  });

  it('a second decline leaves what code read; a pick not settled is declined as before', async () => {
    const a = await run(['{"none":true}', '{"none":true}']);
    expect(a.r).toMatchObject({ tool: 'weather', args: { day: 'Saturday' } });
    const b = await run(['{"none":true}'], false);
    expect(b.r).toMatchObject({ tool: 'none' });
    expect(b.prompts).toHaveLength(1);
    // No decline: no pass more.
    const c = await run(['{"place":"Hexham","day":"Saturday"}']);
    expect(c.prompts).toHaveLength(1);
  });
});
