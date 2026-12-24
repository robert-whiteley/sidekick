// The words of a search are read by the model before they leave (query-check-test.ts): not here.
import { clearPlacesCache, findPlaces } from '@/engine/osm-places';

jest.mock('@/engine/query-check', () => ({
  mayAsk: async () => true,
  mayOffer: async () => true,
  mayFind: async () => true,
  stoppedReply: () => '',
}));

const mockFetchJson = jest.fn();
const mockIsOnline = jest.fn(async () => true);
jest.mock('@/web/lookup', () => ({
  fetchJson: (...a: unknown[]) => mockFetchJson(...a),
  isOnline: () => mockIsOnline(),
}));
let mockOnline = true;
jest.mock('@/engine/online-access', () => ({ onlineAllowed: () => mockOnline }));
jest.mock('@/engine/region', () => ({ currentRegion: () => ({ country: 'GB', admin1: null }) }));
let mockPermitted = true;
jest.mock('@/engine/location-track', () => ({ hasLocationPermission: () => mockPermitted }));
const mockPositionFor = jest.fn(async () => ({
  pos: { lat: 51.50123, lon: -0.12345 },
  label: 'X',
}));
jest.mock('@/engine/location', () => ({
  findTown: (n: string) => (n === 'Leeds' ? { name: 'Leeds', lat: 53.8, lon: -1.55 } : null),
  wordsIn: (n: string, q: string) => q.includes(n),
  positionFor: (...a: unknown[]) => mockPositionFor(...(a as [])),
}));

const now = new Date(2026, 11, 21, 10, 0);
const reply = {
  elements: [
    {
      type: 'node',
      id: 1,
      lat: 51.502,
      lon: -0.123,
      tags: { name: 'Chemist', amenity: 'pharmacy', opening_hours: 'Mo-Sa 09:00-18:00' },
    },
  ],
};

beforeEach(() => {
  mockFetchJson.mockReset();
  mockPositionFor.mockClear();
  clearPlacesCache();
  mockOnline = true;
  mockPermitted = true;
});

describe('the places tool', () => {
  it('answers from OpenStreetMap with the credit, sending only a rounded box and the tags', async () => {
    mockFetchJson.mockResolvedValue(reply);
    const r = await findPlaces({ kind: 'pharmacy' }, 'zzquestion words', now);
    expect('data' in r && r.data).toContain('Chemist');
    expect('web' in r && r.web[0].url).toBe('https://www.openstreetmap.org/copyright');
    const url = decodeURIComponent(String(mockFetchJson.mock.calls[0][0]));
    expect(url).toMatch(/^https:\/\/overpass\.private\.coffee\/api\/interpreter\?data=/);
    // Three decimals at most: the phone's exact position never leaves.
    expect(url).not.toMatch(/\d\.\d{4}/);
    expect(url).not.toContain('zzquestion');
  });

  it('asks again with a wider box only when the first finds nothing', async () => {
    mockFetchJson.mockResolvedValueOnce({ elements: [] }).mockResolvedValueOnce(reply);
    const r = await findPlaces({ kind: 'pharmacy' }, 'q', now);
    expect('data' in r).toBe(true);
    expect(mockFetchJson).toHaveBeenCalledTimes(2);
  });

  it('keeps replies for an hour: asking again sends nothing', async () => {
    mockFetchJson.mockResolvedValue(reply);
    await findPlaces({ kind: 'pharmacy' }, 'q', now);
    await findPlaces({ kind: 'pharmacy' }, 'q', now);
    expect(mockFetchJson).toHaveBeenCalledTimes(1);
  });

  it('falls back to the usual lookup when the server fails or nothing is mapped', async () => {
    mockFetchJson.mockResolvedValue(null);
    expect(await findPlaces({ kind: 'pharmacy' }, 'q', now)).toEqual({ lookup: true });
    clearPlacesCache();
    mockFetchJson.mockResolvedValue({ elements: [] });
    expect(await findPlaces({ name: 'Nowhere Hall' }, 'q', now)).toEqual({ lookup: true });
  });

  it('nothing to look for: the usual lookup', async () => {
    expect(await findPlaces({ kind: 'spaceport' }, 'q', now)).toEqual({ lookup: true });
    expect(mockFetchJson).not.toHaveBeenCalled();
  });

  it('Online lookup off: says so with the usual offer, sends nothing', async () => {
    mockOnline = false;
    const r = await findPlaces({ kind: 'pharmacy' }, 'q', now);
    expect('needsOnline' in r && r.needsOnline).toBe(true);
    expect(mockFetchJson).not.toHaveBeenCalled();
  });

  it('a named town is searched around its centre, not the phone', async () => {
    mockFetchJson.mockResolvedValue(reply);
    const r = await findPlaces({ kind: 'pharmacy', near: 'Leeds' }, 'pharmacy in Leeds', now);
    expect(mockPositionFor).not.toHaveBeenCalled();
    expect('data' in r && r.data).toContain('around the centre of Leeds');
    expect(decodeURIComponent(String(mockFetchJson.mock.calls[0][0]))).toContain('53.');
  });

  it('a kind of place with the town filled as its name: the town is where to look', async () => {
    mockFetchJson.mockResolvedValue(reply);
    const r = await findPlaces({ kind: 'library', name: 'Leeds' }, 'library question', now);
    expect('data' in r && r.data).toContain('around the centre of Leeds');
    expect(decodeURIComponent(String(mockFetchJson.mock.calls[0][0]))).not.toContain('Leeds');
  });

  it('a town the phone does not know, said in the question: the usual lookup', async () => {
    expect(
      await findPlaces({ kind: 'museum', near: 'Smalltown' }, 'museum in Smalltown', now),
    ).toEqual({ lookup: true });
  });

  it('a place by name without location allowed: no prompt, the usual lookup', async () => {
    mockPermitted = false;
    expect(await findPlaces({ name: 'British Museum' }, 'q', now)).toEqual({ lookup: true });
    expect(mockPositionFor).not.toHaveBeenCalled();
  });

  it('the time asked about is used for open or closed', async () => {
    mockFetchJson.mockResolvedValue(reply);
    const sunday = new Date(2026, 11, 27, 11, 0).getTime();
    const r = await findPlaces({ kind: 'pharmacy', when: sunday }, 'q', now);
    expect('data' in r && r.data).toContain('closed, opens Mon 09:00');
    expect('data' in r && r.data).toContain('time asked about: Sun 27 Dec 11:00');
  });
});
