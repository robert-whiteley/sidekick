/**
 * Live general information, pure parts: what is trending (Wikimedia's most-read articles), and
 * alerts on request (US National Weather Service, USGS earthquakes). Each reply is turned into
 * plain rows the model summarises, and into source links shown under the answer. Nothing is
 * polled in the background: a request is made only when the user asks. Tested in
 * __tests__/live-info-test.ts.
 */
import { clipText, type WebSource } from './lookup-logic';

const str = (v: unknown) => (typeof v === 'string' ? v : '');
type Json = Record<string, unknown>;
const obj = (v: unknown): Json => (v && typeof v === 'object' ? (v as Json) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

// ---------------------------------------------------------------- trending

export const TRENDING_HOST = 'wikimedia.org';
export const MAX_TRENDING = 10;

const pad = (n: number) => String(n).padStart(2, '0');

/** Wikimedia's top-viewed articles for a UTC day: keyless, CC0 data. */
export function trendingUrl(day: Date, lang = 'en'): string {
  return (
    `https://wikimedia.org/api/rest_v1/metrics/pageviews/top/${lang}.wikipedia/all-access/` +
    `${day.getUTCFullYear()}/${pad(day.getUTCMonth() + 1)}/${pad(day.getUTCDate())}`
  );
}

/** The UTC day [back] days before [now]: the figures for a day arrive some hours after it ends. */
export const daysBack = (now: Date, back: number) => new Date(now.getTime() - back * 86_400_000);

/** Pages that are the site's own furniture, not subjects (any namespace has a colon). */
const NOT_A_SUBJECT =
  /^(Main_Page|-|Wikipedia:|Special:|Portal:|Help:|File:|Category:|Talk:|Template:|User:)/;

export type Trending = { title: string; views: number; url: string };

export function parseTrending(json: unknown, lang = 'en', max = MAX_TRENDING): Trending[] {
  const articles = arr(obj(arr(obj(json).items)[0]).articles).map(obj);
  const out: Trending[] = [];
  for (const a of articles) {
    const raw = str(a.article);
    if (!raw || NOT_A_SUBJECT.test(raw)) continue;
    out.push({
      title: raw.replace(/_/g, ' '),
      views: Number(a.views) || 0,
      url: `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(raw)}`,
    });
    if (out.length >= max) break;
  }
  return out;
}

export function trendingRows(list: Trending[], day: Date): string {
  const when = day.toISOString().slice(0, 10);
  return (
    `Most-read Wikipedia articles on ${when} (UTC), most read first. Each row: title | views.\n` +
    list.map((t, i) => `${i + 1}. ${t.title} | ${t.views.toLocaleString('en-GB')}`).join('\n') +
    '\nSay these are what many people read, not why. Name the source (Wikipedia) and the day.\n'
  );
}

export function trendingSources(list: Trending[]): WebSource[] {
  return list.slice(0, 3).map((t) => ({
    name: 'Wikipedia',
    title: t.title,
    url: t.url,
    text: `${t.views.toLocaleString('en-GB')} views`,
    licence: 'CC BY-SA 4.0',
  }));
}

// ---------------------------------------------------------------- US weather alerts

export const ALERTS_HOST = 'api.weather.gov';

/**
 * Rough boxes round the places the National Weather Service covers (the states, Alaska, Hawaii
 * and the territories). Far outside them nothing is asked; the boxes are rough, so a point just
 * over the border may still be asked and the service then answers with no alerts.
 */
const US_BOXES: [south: number, north: number, west: number, east: number][] = [
  [24, 50, -125, -66.5],
  [51, 72, -170, -129],
  [18.5, 22.5, -161, -154],
  [17.5, 18.6, -68, -64],
  [13, 21, 144, 146],
];

export function inUnitedStates(lat: number, lon: number): boolean {
  return US_BOXES.some(([s, n, w, e]) => lat >= s && lat <= n && lon >= w && lon <= e);
}

/** Active alerts at a point, the position kept to about 1 km. */
export function alertsUrl(lat: number, lon: number): string {
  const r = (x: number) => (Math.round(x * 100) / 100).toFixed(2);
  return `https://api.weather.gov/alerts/active?point=${r(lat)},${r(lon)}`;
}

export type WeatherAlert = {
  event: string;
  severity: string;
  area: string;
  headline: string;
  ends?: string;
  sender: string;
};

export function parseAlerts(json: unknown, max = 4): WeatherAlert[] {
  const rank: Record<string, number> = { Extreme: 0, Severe: 1, Moderate: 2, Minor: 3 };
  return arr(obj(json).features)
    .map((f) => obj(obj(f).properties))
    .filter((p) => str(p.event))
    .map((p) => ({
      event: str(p.event),
      severity: str(p.severity) || 'Unknown',
      area: clipText(str(p.areaDesc), 100),
      headline: clipText(str(p.headline) || str(p.event), 200),
      ends: str(p.ends) || str(p.expires) || undefined,
      sender: str(p.senderName),
    }))
    .sort((a, b) => (rank[a.severity] ?? 4) - (rank[b.severity] ?? 4))
    .slice(0, max);
}

export function alertRows(list: WeatherAlert[], place: string | null): string {
  const where = place ? ` for ${place}` : ' for here';
  if (!list.length)
    return (
      `The US National Weather Service lists no active weather alert${where} just now.\n` +
      'Say that, name the service, and that this is only what it lists at this moment; do not tell the user they are safe.\n'
    );
  return (
    `Active weather alerts${where} from the US National Weather Service, most severe first. ` +
    'Each row: event | severity | until | areas | headline.\n' +
    list
      .map(
        (a) =>
          `- ${a.event} | ${a.severity} | ${a.ends ? a.ends.slice(0, 16).replace('T', ' ') : 'no end given'} | ${a.area} | ${a.headline}`,
      )
      .join('\n') +
    '\nSummarise in a sentence or two, with the end time. Name the service. Do not add advice the rows do not give, and do not tell the user they are safe.\n'
  );
}

export function alertSources(lat: number, lon: number): WebSource[] {
  const r = (x: number) => (Math.round(x * 100) / 100).toFixed(2);
  return [
    {
      name: 'National Weather Service',
      title: 'Active alerts',
      url: `https://forecast.weather.gov/MapClick.php?lat=${r(lat)}&lon=${r(lon)}`,
      text: 'US National Weather Service alerts for this point.',
      licence: 'US government data',
    },
  ];
}

// ---------------------------------------------------------------- earthquakes

export const QUAKES_HOST = 'earthquake.usgs.gov';
/** Nearby: quakes within this many km of a place, at least this size, in the last week. */
export const QUAKE_RADIUS_KM = 500;
export const QUAKE_MIN_NEAR = 2.5;
export const QUAKE_MIN_WORLD = 4.5;

/** Quakes near a point (position kept to about 11 km), newest first. */
export function quakesNearUrl(lat: number, lon: number, now: Date): string {
  const r = (x: number) => (Math.round(x * 10) / 10).toFixed(1);
  const p = new URLSearchParams({
    format: 'geojson',
    latitude: r(lat),
    longitude: r(lon),
    maxradiuskm: String(QUAKE_RADIUS_KM),
    minmagnitude: String(QUAKE_MIN_NEAR),
    starttime: new Date(now.getTime() - 7 * 86_400_000).toISOString().slice(0, 19),
    orderby: 'time',
    limit: '10',
  });
  return `https://earthquake.usgs.gov/fdsnws/event/1/query?${p.toString()}`;
}

/** The last week's quakes of magnitude 4.5 and over, anywhere (a ready-made summary file). */
export const QUAKES_WORLD_URL =
  'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_week.geojson';

export type Quake = { mag: number; place: string; at: number; url: string; tsunami: boolean };

export function parseQuakes(json: unknown, max = 5): Quake[] {
  return arr(obj(json).features)
    .map((f) => obj(obj(f).properties))
    .filter((p) => typeof p.mag === 'number' && str(p.place) && typeof p.time === 'number')
    .map((p) => ({
      mag: p.mag as number,
      place: str(p.place),
      at: p.time as number,
      url: str(p.url),
      tsunami: p.tsunami === 1,
    }))
    .sort((a, b) => b.at - a.at)
    .slice(0, max);
}

export function quakeRows(list: Quake[], near: string | null, now: Date): string {
  const scope = near
    ? `within ${QUAKE_RADIUS_KM} km of ${near}, magnitude ${QUAKE_MIN_NEAR} and over`
    : `anywhere in the world, magnitude ${QUAKE_MIN_WORLD} and over`;
  if (!list.length)
    return (
      `The US Geological Survey lists no earthquake ${scope} in the last 7 days.\n` +
      'Say that and name the source; do not tell the user they are safe.\n'
    );
  const ago = (t: number) => {
    const h = Math.max(0, Math.round((now.getTime() - t) / 3_600_000));
    return h < 48 ? `${h} h ago` : `${Math.round(h / 24)} days ago`;
  };
  return (
    `Earthquakes ${scope} in the last 7 days from the US Geological Survey, newest first. ` +
    'Each row: magnitude | place | when | tsunami flag.\n' +
    list
      .map(
        (q) => `- M${q.mag.toFixed(1)} | ${q.place} | ${ago(q.at)} | ${q.tsunami ? 'yes' : 'no'}`,
      )
      .join('\n') +
    '\nSummarise in a sentence or two. Name the source. Do not tell the user they are safe.\n'
  );
}

export function quakeSources(list: Quake[]): WebSource[] {
  return list
    .filter((q) => q.url.startsWith('https://earthquake.usgs.gov/'))
    .slice(0, 3)
    .map((q) => ({
      name: 'USGS',
      title: `M${q.mag.toFixed(1)} ${q.place}`,
      url: q.url,
      text: `Magnitude ${q.mag.toFixed(1)}, ${q.place}.`,
      licence: 'US government data',
      date: new Date(q.at).toISOString().slice(0, 10),
    }));
}
