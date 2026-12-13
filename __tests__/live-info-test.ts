import {
  alertRows,
  alertsUrl,
  daysBack,
  inUnitedStates,
  parseAlerts,
  parseQuakes,
  parseTrending,
  quakeRows,
  quakesNearUrl,
  trendingRows,
  trendingUrl,
} from '@/web/live-info-logic';
import { DEFAULT_FEEDS, MAX_FEEDS, withDefaultFeeds } from '@/web/news-logic';
import { convertClock, holidaysTool, clockPlaces, sunMoonTool } from '@/engine/info-tools';

jest.mock('@/engine/region', () => ({ currentRegion: () => ({ country: 'GB', admin1: null }) }));

describe('trending (Wikimedia most-read articles)', () => {
  const json = {
    items: [
      {
        articles: [
          { article: 'Main_Page', views: 9_000_000, rank: 1 },
          { article: 'Special:Search', views: 800_000, rank: 2 },
          { article: 'Taylor_Swift', views: 500_000, rank: 3 },
          { article: '-', views: 400_000, rank: 4 },
          { article: 'Mars', views: 300_000, rank: 5 },
        ],
      },
    ],
  };

  it('asks for a UTC day of one language and keeps only subjects', () => {
    expect(trendingUrl(new Date(Date.UTC(2026, 11, 12)))).toBe(
      'https://wikimedia.org/api/rest_v1/metrics/pageviews/top/en.wikipedia/all-access/2026/12/12',
    );
    const list = parseTrending(json);
    expect(list.map((t) => t.title)).toEqual(['Taylor Swift', 'Mars']);
    expect(list[0].url).toBe('https://en.wikipedia.org/wiki/Taylor_Swift');
    expect(trendingRows(list, daysBack(new Date(Date.UTC(2026, 11, 13)), 1))).toContain(
      '2026-12-12',
    );
    expect(parseTrending(null)).toEqual([]);
  });
});

describe('severe weather alerts (api.weather.gov)', () => {
  const feature = (event: string, severity: string) => ({
    properties: {
      event,
      severity,
      areaDesc: 'Cook, IL',
      headline: `${event} issued`,
      ends: '2026-12-13T18:00:00-06:00',
    },
  });

  it('keeps the position to 1 km and asks only inside the US', () => {
    expect(alertsUrl(41.87812, -87.62981)).toBe(
      'https://api.weather.gov/alerts/active?point=41.88,-87.63',
    );
    expect(inUnitedStates(41.88, -87.63)).toBe(true);
    expect(inUnitedStates(21.3, -157.8)).toBe(true);
    expect(inUnitedStates(51.5, -0.12)).toBe(false);
    expect(inUnitedStates(48.85, 2.35)).toBe(false);
  });

  it('puts the worst first and never says someone is safe', () => {
    const list = parseAlerts({
      features: [feature('Wind Advisory', 'Minor'), feature('Tornado Warning', 'Extreme')],
    });
    expect(list.map((a) => a.event)).toEqual(['Tornado Warning', 'Wind Advisory']);
    expect(alertRows(list, 'Chicago')).toContain('Tornado Warning | Extreme');
    const none = alertRows([], null);
    expect(none).toContain('no active weather alert');
    expect(none).toContain('do not tell the user they are safe');
  });
});

describe('earthquakes (earthquake.usgs.gov)', () => {
  const geo = {
    features: [
      {
        properties: {
          mag: 4.6,
          place: '10 km N of Town',
          time: 1_000,
          url: 'https://earthquake.usgs.gov/e1',
          tsunami: 0,
        },
      },
      {
        properties: {
          mag: 5.1,
          place: 'Offshore',
          time: 5_000,
          url: 'https://earthquake.usgs.gov/e2',
          tsunami: 1,
        },
      },
      { properties: { place: 'no magnitude', time: 9_000 } },
    ],
  };

  it('asks for a box round a position kept to about 11 km', () => {
    const u = new URL(quakesNearUrl(35.6895, 139.6917, new Date(Date.UTC(2026, 11, 13))));
    expect(u.host).toBe('earthquake.usgs.gov');
    expect(u.searchParams.get('latitude')).toBe('35.7');
    expect(u.searchParams.get('maxradiuskm')).toBe('500');
  });

  it('lists the newest first and says nothing found plainly', () => {
    const list = parseQuakes(geo);
    expect(list.map((q) => q.mag)).toEqual([5.1, 4.6]);
    const now = new Date(5_000 + 3 * 3_600_000);
    expect(quakeRows(list, 'Tokyo', now)).toContain('M5.1 | Offshore | 3 h ago | yes');
    expect(quakeRows([], null, now)).toContain('lists no earthquake');
  });
});

describe('default news feeds', () => {
  it('come after the user’s own, once each, and never past the limit', () => {
    const mine = 'https://example.org/feed.xml';
    const all = withDefaultFeeds([mine, 'not a url', DEFAULT_FEEDS[0]]);
    expect(all[0]).toBe(mine);
    expect(new Set(all).size).toBe(all.length);
    expect(all.length).toBeLessThanOrEqual(MAX_FEEDS);
    expect(DEFAULT_FEEDS.every((f) => f.startsWith('https://'))).toBe(true);
    const ten = Array.from({ length: MAX_FEEDS }, (_, i) => `https://e${i}.org/f`);
    expect(withDefaultFeeds(ten)).toEqual(ten);
  });
});

describe('offline tools', () => {
  const now = new Date(2026, 11, 13, 12, 0);

  it('holidays: next ones for the phone’s country, and a named one', () => {
    const next = holidaysTool({}, now);
    expect(next.kind === 'reply' && next.text).toContain('Christmas Day: Friday 25 December 2026');
    const named = holidaysTool({ country: 'United States', name: 'Thanksgiving' }, now);
    expect(named.kind === 'reply' && named.text).toBe(
      'Thanksgiving is on Thursday 25 November 2027.',
    );
    const none = holidaysTool({ country: 'Japan' }, now);
    expect(none.kind === 'reply' && none.text).toContain("don't have the public holidays of Japan");
  });

  it('sun and moon: a place is needed for the sun, not the moon', () => {
    const moon = sunMoonTool({ what: 'moon' }, now, null);
    expect(moon.kind === 'reply' && moon.text).toMatch(/The moon today is a/);
    const no = sunMoonTool({ what: 'sun' }, now, null);
    expect(no.kind === 'reply' && no.text).toContain('I need a place');
    const sun = sunMoonTool({ what: 'sun', day: 'tomorrow' }, now, {
      pos: { lat: 51.5, lon: -0.12 },
      label: null,
    });
    expect(sun.kind === 'reply' && sun.text).toMatch(
      /Sunrise on Monday 14 December is at .* and sunset at /,
    );
  });

  it('a clock time is moved between zones, with the day', () => {
    const t = new Date(Date.UTC(2026, 0, 15, 12));
    expect(convertClock('3pm', 'London', 'Tokyo', t)).toBe(
      '15:00 in London is 00:00 the next day in Tokyo.',
    );
    expect(convertClock('9:30', 'New York', 'London', t)).toBe(
      '09:30 in New York is 14:30 in London.',
    );
    expect(convertClock('3pm in London', '', 'Tokyo', t)).toBe(
      convertClock('3pm', 'London', 'Tokyo', t),
    );
    const q1 = 'If it is 4pm in London, what time is it in Tokyo?';
    expect(clockPlaces(q1, '4pm', 'London')).toEqual({ from: 'london', to: 'tokyo' });
    expect(clockPlaces(q1, '4pm', 'Tokyo')).toEqual({ from: 'london', to: 'tokyo' });
    expect(
      clockPlaces('What time is it in Tokyo when it is 4pm in New York?', '4pm', 'Tokyo'),
    ).toEqual({
      from: 'new york',
      to: 'tokyo',
    });
    expect(clockPlaces('What time is it in Tokyo?', '4pm', 'Tokyo')).toBeNull();
    expect(convertClock('3pm', 'London', 'Nowhereville', t)).toBeNull();
    expect(convertClock('lunchtime', 'London', 'Tokyo', t)).toBeNull();
  });
});
