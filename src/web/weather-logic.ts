/**
 * Weather from MET Norway's Locationforecast 2.0 (free, CC BY 4.0 / NLOD 2.0, commercial use
 * allowed with credit "Based on data from MET Norway"). Pure parsing and wording; tested in
 * __tests__/weather-logic-test.ts. Network in weather.ts, only when Online lookup is on.
 */

import type { Sky, WeatherCard } from '@/engine/cards';
import { marksIn } from '@/memory/moment-words';

/** The weather tool's reply with Online lookup off (location.ts); the Online card is offered next to it. */
export const WEATHER_NEEDS_ONLINE =
  'The weather needs Online lookup, which is off. It sends only your rough location, to about 1 km, to MET Norway.';

export const MET_URL = 'https://api.met.no/weatherapi/locationforecast/2.0/compact';
/**
 * MET's terms: requests must name the application; a contact email or website is recommended
 * ("should"), not required. The app's name only: nothing points at a person. Checked 26 Nov 2026
 * (api.met.no/doc/TermsOfService); this exact header got a 200.
 */
export const MET_USER_AGENT = 'SidekickApp/1.0 (on-device assistant app)';
export const MET_CREDIT = 'Based on data from MET Norway';
/**
 * The page the weather source links to: MET Norway's own website, which opens in any browser.
 * Never the api.met.no host: that is the data service, and it answers a browser with 403.
 */
export const MET_SOURCE_URL = 'https://www.met.no/en';

/** About 1 km: enough for a forecast, not an exact position (MET allows up to 4 decimals). */
export function roundCoord(x: number): number {
  return Math.round(x * 100) / 100;
}

export function forecastUrl(lat: number, lon: number): string {
  return `${MET_URL}?lat=${roundCoord(lat).toFixed(2)}&lon=${roundCoord(lon).toFixed(2)}`;
}

// --- Questions ---

export type WeatherWhen = 'now' | 'today' | 'later' | 'afternoon' | 'evening' | 'tomorrow' | number;

export type WeatherQuestion = {
  when: WeatherWhen;
  /** "will it rain", "do I need an umbrella": answer yes/no about rain first. */
  rain: boolean;
  /** "weather in Paris": a town name as said. */
  town: string | null;
  /** The town is the tool's own argument, whole (weatherPhrase), not words cut from a sentence. */
  named?: boolean;
};

/**
 * The words the tool router writes for a forecast call (tools.ts), which every later step is
 * given in place of the request (the offline queue and a blocked setting's card keep them): the
 * place between marks, so it is read back whole, in any script and however many words it has.
 * Written as "in Keswick Saturday" it was read back by the sentence pattern below as a town
 * called "keswick saturday", which is none, and the forecast shown was the phone's own town's
 * (phone, 22 Dec); a name with a letter outside a to z was not read at all.
 */
export const weatherPhrase = (place: string, day: string) =>
  `what's the weather${place.trim() ? ` in «${place.replace(/[«»]/g, '').trim()}»` : ''} ${day}`.trim();

const MARKED_PLACE = /\sin «([^»]*)»/;

/**
 * The day when the English patterns below read none: the argument step is asked for English
 * ("tomorrow", "Saturday") and at times leaves the request's own ("Samstag", "demain"), read
 * here by the platform's words (moment-words.ts).
 */
function whenInAnyLanguage(words: string): WeatherWhen | null {
  for (const m of marksIn(words)) {
    if (m.kind === 'weekday') return m.weekday;
    if (m.kind === 'relative' && m.days === 1) return 'tomorrow';
    if (m.kind === 'relative' && m.days === 0) return 'today';
  }
  return null;
}

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

export function parseWeatherQuestion(q: string): WeatherQuestion | null {
  // The tool's own words: the place is the argument as written, the rest is the day.
  const marked = MARKED_PLACE.exec(q);
  if (marked) {
    const day = q.replace(MARKED_PLACE, '');
    const rest = parseWeatherQuestion(day);
    const place = marked[1].trim();
    return rest ? { ...rest, town: place || null, ...(place ? { named: true } : {}) } : null;
  }
  const s = q.toLowerCase().replace(/[’]/g, "'");
  const rain =
    /\b((will|is|does|did) it (going to |gonna )?(rain|be (wet|rainy)|shower|pour|drizzle)|rain(ing|y)? (today|tomorrow|later|tonight|this)|(need|bring|take|pack) (an? |my )?(umbrella|brolly|raincoat|rain jacket))\b/.test(
      s,
    );
  const weather =
    rain ||
    /\b(weather|forecast|(will|is) it (going to )?(snow|be (sunny|windy|cold|hot|warm|nice|dry|freezing|icy))|how (hot|cold|warm|windy) (is it|will it be|is it going to be)|what('s| is) the temperature( outside)?|temperature (outside|today|tomorrow)|(need|bring|take) (an? |my )?(coat|jacket|sun ?cream|sunscreen))\b/.test(
      s,
    );
  if (!weather) return null;
  // Not about the weather here: "what's the weather like on Mars", "weather app".
  if (/\b(weather app|on mars|climate)\b/.test(s)) return null;
  let when: WeatherWhen | null = null;
  if (/\btomorrow\b/.test(s)) when = 'tomorrow';
  else if (/\b(tonight|this evening)\b/.test(s)) when = 'evening';
  else if (/\bthis afternoon\b/.test(s)) when = 'afternoon';
  else if (/\b(later|next few hours|in an hour|in a few hours)\b/.test(s)) when = 'later';
  else if (/\b(right now|now|outside|at the moment|currently)\b/.test(s) && !rain) when = 'now';
  else {
    const wd = WEEKDAYS.findIndex((w) => new RegExp(`\\b${w}\\b`).test(s));
    if (wd >= 0) when = wd;
  }
  const town =
    /\b(?:in|for|at|near) ((?:[a-z][a-z'.-]*)(?: [a-z][a-z'.-]*){0,2}?)(?:,? (?:today|tomorrow|tonight|this|on|at|later|right now|now|next)\b|\?|$)/.exec(
      s.replace(/[?!.]+$/, ''),
    )?.[1] ?? null;
  const notTown =
    /^(the (morning|afternoon|evening|week|weekend)|a (bit|while|few|minute)|an hour|the next|here|my area|the area)$/;
  return {
    when: when ?? whenInAnyLanguage(q) ?? 'today',
    rain,
    town: town && !notTown.test(town) ? town : null,
  };
}

// --- Forecast ---

type Step = {
  time: string;
  data: {
    instant: { details: { air_temperature?: number; wind_speed?: number } };
    next_1_hours?: {
      summary?: { symbol_code?: string };
      details?: { precipitation_amount?: number };
    };
    next_6_hours?: {
      summary?: { symbol_code?: string };
      details?: { precipitation_amount?: number };
    };
  };
};

export type Forecast = {
  steps: Step[];
  /** When MET made it (ms), when it says. */ updatedAt?: number;
};

/** The timeseries of a compact response, or null when it isn't one. */
export function parseForecast(json: unknown): Forecast | null {
  const props = (json as { properties?: { timeseries?: Step[]; meta?: { updated_at?: string } } })
    ?.properties;
  const steps = props?.timeseries;
  if (!Array.isArray(steps) || !steps.length) return null;
  const updated = Date.parse(props?.meta?.updated_at ?? '');
  return {
    steps: steps.filter((x) => x?.time && x?.data?.instant?.details),
    ...(Number.isFinite(updated) ? { updatedAt: updated } : {}),
  };
}

/** A forecast older than this was not refreshed (a failed refresh serves the kept one). */
export const STALE_FORECAST_MS = 3 * 3_600_000;

/** Whether the forecast still reaches the present: one that ended before now answers nothing. */
export function forecastReaches(f: Forecast, now: number): boolean {
  return f.steps.some((s) => Date.parse(s.time) >= now - 3_600_000);
}

/** Said with a kept forecast that could not be refreshed: how old it is, plainly. Null: fresh. */
export function staleNote(f: Forecast, now: number): string | null {
  if (f.updatedAt === undefined || now - f.updatedAt < STALE_FORECAST_MS) return null;
  const h = Math.round((now - f.updatedAt) / 3_600_000);
  return h < 36
    ? `I couldn't refresh the forecast, so this is the one from ${h} hours ago.`
    : `I couldn't refresh the forecast, so this is the one from ${Math.round(h / 24)} days ago.`;
}

/** MET symbol code → words: "lightrainshowersandthunder_day" → "light rain showers and thunder". */
export function symbolWords(code: string | undefined): string {
  if (!code) return '';
  const c = code.replace(/_(day|night|polartwilight)$/, '');
  const fixed: Record<string, string> = {
    clearsky: 'clear',
    fair: 'mostly clear',
    partlycloudy: 'partly cloudy',
    cloudy: 'cloudy',
    fog: 'foggy',
  };
  if (fixed[c]) return fixed[c];
  return c
    .replace(/^(light|heavy)ssleet/, '$1 sleet')
    .replace(/(light|heavy)/, '$1 ')
    .replace(/(rain|sleet|snow)(showers)?/, (_m, a, b) => `${a}${b ? ' showers' : ''}`)
    .replace(/andthunder$/, ' and thunder')
    .replace(/\s+/g, ' ')
    .trim();
}

const wet = (code?: string) => !!code && /rain|sleet|snow|drizzle/.test(code);

type Hour = {
  at: number;
  temp: number | null;
  wind: number | null;
  rainMm: number;
  symbol?: string;
};

function hours(f: Forecast): Hour[] {
  return f.steps.map((s) => {
    const one = s.data.next_1_hours;
    const six = s.data.next_6_hours;
    const rainMm =
      one?.details?.precipitation_amount ?? (six?.details?.precipitation_amount ?? 0) / 6;
    return {
      at: Date.parse(s.time),
      temp: s.data.instant.details.air_temperature ?? null,
      wind: s.data.instant.details.wind_speed ?? null,
      rainMm,
      symbol: one?.summary?.symbol_code ?? six?.summary?.symbol_code,
    };
  });
}

const HOUR = 3_600_000;

/** The time span a question is about. */
export function spanFor(when: WeatherWhen, now: Date): { from: number; to: number; label: string } {
  const day = (add: number, h: number) =>
    new Date(now.getFullYear(), now.getMonth(), now.getDate() + add, h).getTime();
  const t = now.getTime();
  switch (when) {
    case 'now':
      return { from: t - HOUR, to: t + 2 * HOUR, label: 'now' };
    case 'later':
      return { from: t, to: t + 6 * HOUR, label: 'in the next few hours' };
    case 'afternoon':
      return { from: Math.max(t, day(0, 12)), to: day(0, 18), label: 'this afternoon' };
    case 'evening':
      return { from: Math.max(t, day(0, 17)), to: day(1, 0), label: 'this evening' };
    case 'tomorrow':
      return { from: day(1, 6), to: day(1, 22), label: 'tomorrow' };
    case 'today': {
      // Late in the evening "today" means the rest of the night.
      const end = now.getHours() >= 20 ? day(1, 6) : day(1, 0);
      return { from: t - HOUR, to: end, label: now.getHours() >= 20 ? 'tonight' : 'today' };
    }
    default: {
      let add = (when - now.getDay() + 7) % 7;
      if (add === 0) add = 7;
      const name = WEEKDAYS[when];
      return {
        from: day(add, 6),
        to: day(add, 22),
        label: `on ${name[0].toUpperCase()}${name.slice(1)}`,
      };
    }
  }
}

const hhmm = (t: number) => {
  const d = new Date(t);
  return `${String(d.getHours()).padStart(2, '0')}:00`;
};

/**
 * One or two spoken sentences. `fahrenheit` for the US; wind in mph for GB/US, else km/h.
 * [place]: "in Leeds", shown when known.
 */
export function describeForecast(
  f: Forecast,
  q: WeatherQuestion,
  now: Date,
  opts: { place?: string | null; fahrenheit?: boolean; mph?: boolean } = {},
): string {
  return describeParts(f, q, now, opts).text;
}

/** The words, and just their rain and wind part (what a weather card says under its figures). */
export function describeParts(
  f: Forecast,
  q: WeatherQuestion,
  now: Date,
  opts: { place?: string | null; fahrenheit?: boolean; mph?: boolean } = {},
): { text: string; note: string } {
  const span = spanFor(q.when, now);
  const hs = hours(f).filter((h) => h.at >= span.from && h.at < span.to);
  const where = opts.place ? ` in ${opts.place}` : '';
  if (!hs.length)
    return { text: `I don't have a forecast${where} for ${span.label} yet.`, note: '' };
  const deg = (c: number) =>
    opts.fahrenheit ? `${Math.round((c * 9) / 5 + 32)}°F` : `${Math.round(c)}°C`;
  const temps = hs.map((h) => h.temp).filter((x): x is number => x != null);
  const hi = Math.max(...temps);
  const lo = Math.min(...temps);
  const rainy = hs.filter((h) => h.rainMm >= 0.1 || (wet(h.symbol) && h.rainMm > 0));
  const counts = new Map<string, number>();
  for (const h of hs) {
    const w = symbolWords(h.symbol);
    if (w && !wet(h.symbol)) counts.set(w, (counts.get(w) ?? 0) + 1);
  }
  const sky = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  const windMax = Math.max(0, ...hs.map((h) => h.wind ?? 0));
  const windy =
    windMax >= 10
      ? ` Windy, up to ${opts.mph ? `${Math.round(windMax * 2.237)} mph` : `${Math.round(windMax * 3.6)} km/h`}.`
      : '';

  let rainText: string;
  if (!rainy.length) rainText = `No rain expected ${span.label}.`;
  else {
    const kind = /snow/.test(rainy.map((h) => h.symbol).join(' '))
      ? 'snow'
      : /sleet/.test(rainy.map((h) => h.symbol).join(' '))
        ? 'sleet'
        : 'rain';
    const first = rainy[0].at;
    const lastH = rainy[rainy.length - 1].at;
    const total = rainy.reduce((s, h) => s + h.rainMm, 0);
    const heavy =
      Math.max(...rainy.map((h) => h.rainMm)) >= 4 ? 'heavy ' : total < 1 ? 'light ' : '';
    const time =
      first <= now.getTime() + HOUR && q.when !== 'tomorrow' && typeof q.when !== 'number'
        ? lastH > first
          ? `now until about ${hhmm(lastH + HOUR)}`
          : 'for the next hour'
        : lastH > first
          ? `from about ${hhmm(first)} to ${hhmm(lastH + HOUR)}`
          : `around ${hhmm(first)}`;
    rainText = `${q.rain ? 'Yes: ' : ''}${heavy}${kind} ${time}${span.label === 'today' || span.label === 'tonight' ? '' : ` ${span.label}`}.`;
    rainText = rainText[0].toUpperCase() + rainText.slice(1);
  }
  if (q.rain && !rainy.length) rainText = `No, ${rainText[0].toLowerCase()}${rainText.slice(1)}`;

  if (q.when === 'now') {
    const cur = hs.reduce((a, b) =>
      Math.abs(b.at - now.getTime()) < Math.abs(a.at - now.getTime()) ? b : a,
    );
    const words = symbolWords(cur.symbol);
    const note = `${rainy.length ? rainText : ''}${windy}`.trim();
    return {
      text: `Now${where}: ${cur.temp != null ? deg(cur.temp) : ''}${words ? `, ${words}` : ''}. ${rainy.length ? rainText : ''}${windy}`
        .replace(/\s+/g, ' ')
        .trim(),
      note,
    };
  }
  const range = temps.length
    ? hi - lo >= 2
      ? `${deg(lo)} to ${deg(hi)}`
      : `around ${deg((hi + lo) / 2)}`
    : '';
  const head = `${span.label[0].toUpperCase()}${span.label.slice(1)}${where}: ${[sky, range].filter(Boolean).join(', ')}.`;
  return {
    text: q.rain ? `${rainText} ${head}${windy}` : `${head} ${rainText}${windy}`,
    note: `${rainText}${windy}`.trim(),
  };
}

/** Response caching (MET: never ask again before Expires; send If-Modified-Since). */
export type CachedForecast = {
  key: string;
  expires: number;
  lastModified: string | null;
  json: unknown;
};

export function cacheKey(lat: number, lon: number): string {
  return `${roundCoord(lat).toFixed(2)},${roundCoord(lon).toFixed(2)}`;
}

/** Expires header → ms; missing or bad → 30 minutes from now. */
export function expiresAt(header: string | null, now: number): number {
  const t = header ? Date.parse(header) : NaN;
  return Number.isFinite(t) ? t : now + 30 * 60_000;
}

// --- The weather card ---

/** MET symbol code → the sky as an icon. */
export function skyOf(code: string | undefined): Sky {
  const night = !!code && /_night$/.test(code);
  const c = (code ?? '').replace(/_(day|night|polartwilight)$/, '');
  if (/thunder/.test(c)) return 'storm';
  if (/sleet/.test(c)) return 'sleet';
  if (/snow/.test(c)) return 'snow';
  if (/rain/.test(c)) return /^light/.test(c) ? 'drizzle' : 'rain';
  if (c === 'fog') return 'fog';
  if (c === 'cloudy') return 'cloud';
  if (c === 'partlycloudy') return night ? 'partlyNight' : 'partly';
  return night ? 'clearNight' : 'clear';
}

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const HOURS_SHOWN = 6;
const DAYS_SHOWN = 5;

/**
 * The forecast as a card: the temperature and sky for what was asked, a strip of hours across it
 * and the days ahead with their high and low. [note] is the sentence about rain and wind.
 */
export function weatherCard(
  f: Forecast,
  q: WeatherQuestion,
  now: Date,
  opts: { place?: string | null; fahrenheit?: boolean; note?: string } = {},
): WeatherCard | null {
  const span = spanFor(q.when, now);
  const all = hours(f);
  const hs = all.filter((h) => h.at >= span.from && h.at < span.to);
  if (!hs.length) return null;
  const deg = (c: number) => Math.round(opts.fahrenheit ? (c * 9) / 5 + 32 : c);
  const temps = hs.map((h) => h.temp).filter((x): x is number => x != null);
  const cur = hs.reduce((a, b) =>
    Math.abs(b.at - now.getTime()) < Math.abs(a.at - now.getTime()) ? b : a,
  );
  const mid = hs[Math.floor(hs.length / 2)];
  const shown = q.when === 'now' ? cur : mid;
  const step = Math.max(1, Math.ceil(hs.length / HOURS_SHOWN));
  const rows = hs
    .filter((h, i) => i % step === 0 && h.temp != null)
    .slice(0, HOURS_SHOWN)
    .map((h) => ({
      at: hhmm(h.at),
      temp: deg(h.temp!),
      sky: skyOf(h.symbol),
      ...(h.rainMm >= 0.1 ? { rainMm: Math.round(h.rainMm * 10) / 10 } : {}),
    }));
  // The days ahead, in the phone's days: high and low of the readings, the sky at midday.
  const byDay = new Map<string, Hour[]>();
  for (const h of all) {
    const d = new Date(h.at);
    const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
    byDay.set(key, [...(byDay.get(key) ?? []), h]);
  }
  const days = [...byDay.values()]
    .filter((d) => d.some((h) => h.temp != null))
    .slice(0, DAYS_SHOWN)
    .map((d) => {
      const t = d.map((h) => h.temp).filter((x): x is number => x != null);
      const noon = d.reduce((a, b) =>
        Math.abs(new Date(b.at).getHours() - 12) < Math.abs(new Date(a.at).getHours() - 12) ? b : a,
      );
      return {
        day: DAY_NAMES[new Date(d[0].at).getDay()],
        hi: deg(Math.max(...t)),
        lo: deg(Math.min(...t)),
        sky: skyOf(noon.symbol),
      };
    });
  const label = span.label[0].toUpperCase() + span.label.slice(1);
  return {
    type: 'weather',
    ...(opts.place ? { place: opts.place } : {}),
    when: label,
    unit: opts.fahrenheit ? 'F' : 'C',
    ...(q.when === 'now' && cur.temp != null
      ? { temp: deg(cur.temp) }
      : temps.length
        ? { temp: deg(Math.max(...temps)), lo: deg(Math.min(...temps)) }
        : {}),
    sky: skyOf(shown.symbol),
    words: symbolWords(shown.symbol).replace(/^./, (c) => c.toUpperCase()),
    ...(opts.note ? { note: opts.note } : {}),
    hours: rows,
    days: days.length > 1 ? days : [],
  };
}
