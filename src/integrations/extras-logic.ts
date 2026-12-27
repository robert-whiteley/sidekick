/**
 * Phone extras, the pure part: which request it is (battery, storage, steps, screen time,
 * clipboard, find my phone, birthdays, a ride, navigating with Waze, searching in an app),
 * the step count for today from the phone's step counter, and links for other apps.
 * Run by extras.ts. Tested in __tests__/extras-test.ts.
 */
import { searchUrl } from '@/web/search-engine';

export type ScreenRange = 'today' | 'yesterday' | 'week';

export type Extra =
  | { type: 'battery' }
  | { type: 'storage' }
  | { type: 'steps'; day: 'today' | 'yesterday' }
  | { type: 'screenTime'; app: string | null; range: ScreenRange }
  | { type: 'clipboardRead' }
  | { type: 'clipboardCopy' }
  | { type: 'findPhone' }
  | { type: 'stopRing' }
  | { type: 'birthday'; name: string | null; within: 'next' | 'week' | 'month' }
  | { type: 'ride'; app: RideApp | null; destination: string | null }
  | { type: 'search'; app: SearchApp; query: string };

export type RideApp = 'uber' | 'bolt' | 'lyft' | 'freenow';
export type SearchApp =
  'youtube' | 'spotify' | 'amazon' | 'playstore' | 'maps' | 'google' | 'web' | 'waze';

// --- Steps ---

export type StepSample = { at: number; count: number };

export type StepsToday = {
  steps: number;
  /** When counting started: midnight, the restart, or the first reading Sidekick has. */
  since: number;
  /** 'midnight' exact; 'restart' all steps since the phone restarted today; 'reading'
   * counted from Sidekick's first reading today; 'before' from yesterday's last reading
   * (includes some of yesterday). */
  from: 'midnight' | 'restart' | 'reading' | 'before';
};

export function startOfDay(t: number): number {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** iPhone: the period to ask Motion & Fitness for (today so far, or all of yesterday). */
export function stepWindow(day: 'today' | 'yesterday', now: number): { start: Date; end: Date } {
  const midnight = startOfDay(now);
  if (day === 'today') return { start: new Date(midnight), end: new Date(now) };
  return { start: new Date(startOfDay(midnight - 1)), end: new Date(midnight) };
}

/** "1,234 steps today." */
export function stepsSentence(steps: number, day: 'today' | 'yesterday'): string {
  const n = Math.max(0, Math.round(steps));
  return `${n.toLocaleString()} step${n === 1 ? '' : 's'} ${day}.`;
}

const NEAR_MIDNIGHT_MS = 30 * 60_000;

/**
 * Steps today from the phone's step counter (it counts from the last restart, in hardware,
 * with Sidekick closed) and earlier readings. Null when there is nothing to count from yet.
 */
export function stepsToday(
  samples: StepSample[],
  now: StepSample,
  bootAt: number,
): StepsToday | null {
  const midnight = startOfDay(now.at);
  if (bootAt >= midnight) return { steps: Math.round(now.count), since: bootAt, from: 'restart' };
  // Readings from this run of the phone (a restart resets the counter).
  const same = samples
    .filter((s) => s.at >= bootAt - 60_000 && s.at <= now.at && s.count <= now.count)
    .sort((a, b) => a.at - b.at);
  const before = same.filter((s) => s.at < midnight).at(-1);
  if (before && midnight - before.at <= NEAR_MIDNIGHT_MS)
    return { steps: Math.round(now.count - before.count), since: midnight, from: 'midnight' };
  const first = same.find((s) => s.at >= midnight);
  if (first)
    return { steps: Math.round(now.count - first.count), since: first.at, from: 'reading' };
  if (before)
    return { steps: Math.round(now.count - before.count), since: before.at, from: 'before' };
  return null;
}

/** Yesterday's steps: the readings nearest each end of yesterday in the same run of the phone. */
export function stepsYesterday(samples: StepSample[], now: number, bootAt: number): number | null {
  const today = startOfDay(now);
  const yesterday = startOfDay(today - 12 * 3_600_000);
  const same = samples.filter((s) => s.at >= bootAt - 60_000).sort((a, b) => a.at - b.at);
  const start = [...same].reverse().find((s) => s.at <= yesterday + NEAR_MIDNIGHT_MS);
  const end = same.find((s) => s.at >= today - NEAR_MIDNIGHT_MS);
  if (!start || !end || start.at < yesterday - NEAR_MIDNIGHT_MS) return null;
  if (end.at > today + NEAR_MIDNIGHT_MS) return null;
  return Math.max(0, Math.round(end.count - start.count));
}

/** Keeps 3 days of readings, at most one per 10 minutes (the first reading of a day stays). */
export function addSample(samples: StepSample[], s: StepSample): StepSample[] {
  const kept = samples.filter((x) => s.at - x.at < 3 * 86_400_000 && x.at <= s.at);
  const last = kept.at(-1);
  if (last && s.at - last.at < 10 * 60_000 && startOfDay(last.at) === startOfDay(s.at)) {
    const prev = kept.at(-2);
    if (prev && startOfDay(prev.at) === startOfDay(s.at)) kept[kept.length - 1] = s;
    return kept;
  }
  return [...kept, s];
}

// --- Formatting ---

export function clock(t: number): string {
  const d = new Date(t);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function duration(ms: number): string {
  if (ms < 60_000) return 'under a minute';
  const min = Math.round(ms / 60_000);
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const r = min % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
}

export function gigabytes(bytes: number): string {
  const gb = bytes / 1e9;
  return gb >= 10 ? `${Math.round(gb)} GB` : `${gb.toFixed(1)} GB`;
}

/**
 * The storage reading as rows (extras.ts storageRows): the figures, then where the phone itself
 * lists what takes the space, by the names its settings use, so the checks in the answer start
 * there. What usually fills a phone is the model's to say, in the person's language.
 */
export function storageRowsText(free: number, total: number, os: 'android' | 'ios'): string {
  const pct = Math.round((free / total) * 100);
  const where =
    os === 'ios'
      ? 'Settings > General > iPhone Storage lists what takes the space, biggest first, and offers ways to free some'
      : 'Settings > Storage lists what takes the space (apps, photos and videos, downloads); the Files app has a Clean tab that suggests what to remove';
  return `Phone storage: ${gigabytes(free)} free of ${gigabytes(total)} (${pct}% free)\nWhere to look on this phone: ${where}\n`;
}

export function rangeStart(range: ScreenRange, now: number): { from: number; to: number } {
  const today = startOfDay(now);
  if (range === 'yesterday') return { from: startOfDay(today - 12 * 3_600_000), to: today };
  if (range === 'week') return { from: now - 7 * 86_400_000, to: now };
  return { from: today, to: now };
}

export const RANGE_WORDS: Record<ScreenRange, string> = {
  today: 'today',
  yesterday: 'yesterday',
  week: 'in the last 7 days',
};

// --- Birthdays ---

export type Birthday = { name: string; month: number; day: number; year?: number };

/** Days from today until the next birthday (0 = today). */
export function daysUntil(b: Birthday, now: Date): number {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let next = new Date(now.getFullYear(), b.month - 1, b.day);
  if (next < today) next = new Date(now.getFullYear() + 1, b.month - 1, b.day);
  return Math.round((next.getTime() - today.getTime()) / 86_400_000);
}

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function birthdayLine(b: Birthday, now: Date): string {
  const d = daysUntil(b, now);
  const when = d === 0 ? 'today' : d === 1 ? 'tomorrow' : `on ${b.day} ${MONTHS[b.month - 1]}`;
  const thisYear = new Date(now.getFullYear(), b.month - 1, b.day);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const turns = (thisYear < today ? now.getFullYear() + 1 : now.getFullYear()) - (b.year ?? 0);
  const age = b.year && turns > 0 && turns < 130 ? ` (turning ${turns})` : '';
  return `${b.name}${age} ${when}${d > 1 ? `, in ${d} days` : ''}`;
}

export function upcomingBirthdays(
  list: Birthday[],
  within: 'next' | 'week' | 'month',
  now: Date,
): Birthday[] {
  const sorted = [...list].sort((a, b) => daysUntil(a, now) - daysUntil(b, now));
  if (within === 'week') return sorted.filter((b) => daysUntil(b, now) <= 7);
  if (within === 'month') return sorted.filter((b) => daysUntil(b, now) <= 31);
  const first = sorted[0];
  if (!first) return [];
  const d = daysUntil(first, now);
  return sorted.filter((b) => daysUntil(b, now) === d);
}

// --- Links for other apps (formats from each app's own documentation) ---

/**
 * Where a search goes: the named app when installed, else the browser. With Sidekick Offline
 * (online lookup off, or no internet) a browser search is never opened by itself: the reply
 * offers "Search the web in your browser" and nothing leaves the phone until the user taps it.
 * Apps the user names (YouTube, Maps…) still open, like message hand-offs do offline (ADR 6).
 */
export function searchHandOff(
  app: SearchApp,
  installed: (pkg: string) => boolean,
  online: boolean,
): 'app' | 'browser' | 'tap' {
  const pkg = APP_PACKAGES[app];
  if (pkg && installed(pkg)) return 'app';
  return online ? 'browser' : 'tap';
}

/** The reply when an offline browser search waits for a tap. */
export function offlineSearchLine(app: SearchApp, query: string): string {
  // No maps app took the geo: link and there is no signal: a web map cannot load either, so say
  // what would work (an offline maps app, free and open source) instead of offering a dead link.
  if (app === 'maps')
    return `No maps app is installed and Sidekick is offline, so ${query} can't be shown. An offline maps app such as Organic Maps or CoMaps works without signal.`;
  const where = app === 'web' || app === 'google' ? 'the web' : APP_NAMES[app];
  return `Sidekick is offline, so I didn't open your browser. Tap below to search ${where} for ${query}.`;
}

export const APP_PACKAGES: Record<SearchApp | RideApp, string> = {
  youtube: 'com.google.android.youtube',
  spotify: 'com.spotify.music',
  amazon: 'com.amazon.mShop.android.shopping',
  playstore: 'com.android.vending',
  maps: 'com.google.android.apps.maps',
  google: '',
  web: '',
  waze: 'com.waze',
  uber: 'com.ubercab',
  bolt: 'ee.mtakso.client',
  lyft: 'me.lyft.android',
  freenow: 'taxi.android.client',
};

export const APP_NAMES: Record<SearchApp | RideApp, string> = {
  youtube: 'YouTube',
  spotify: 'Spotify',
  amazon: 'Amazon',
  playstore: 'the Play Store',
  maps: 'Maps',
  google: 'Google',
  web: 'the web',
  waze: 'Waze',
  uber: 'Uber',
  bolt: 'Bolt',
  lyft: 'Lyft',
  freenow: 'FREENOW',
};

/** Amazon's shop for the phone's region (en-GB → amazon.co.uk); amazon.com otherwise. */
export function amazonHost(locale: string): string {
  const region = /[-_]([A-Z]{2})\b/.exec(locale)?.[1] ?? '';
  const hosts: Record<string, string> = {
    GB: 'amazon.co.uk',
    IE: 'amazon.co.uk',
    DE: 'amazon.de',
    AT: 'amazon.de',
    FR: 'amazon.fr',
    IT: 'amazon.it',
    ES: 'amazon.es',
    NL: 'amazon.nl',
    SE: 'amazon.se',
    PL: 'amazon.pl',
    CA: 'amazon.ca',
    AU: 'amazon.com.au',
    IN: 'amazon.in',
    JP: 'amazon.co.jp',
    MX: 'amazon.com.mx',
    BR: 'amazon.com.br',
  };
  return hosts[region] ?? 'amazon.com';
}

/**
 * The link that opens [app] at a search for [query]. `app` is the link inside the app; `web`
 * is the fallback in the browser when the app isn't installed.
 * Sources: Spotify content linking (spotify: URIs), Google Play "Linking to Google Play"
 * (play.google.com/store/search), Waze deep links (waze.com/ul?q=&navigate=yes), Google Maps
 * intents (geo:0,0?q=), YouTube and Amazon search pages.
 */
export function searchLink(
  app: SearchApp,
  query: string,
  locale = 'en-US',
): { app: string; web: string } {
  const q = encodeURIComponent(query);
  switch (app) {
    case 'youtube': {
      const url = `https://www.youtube.com/results?search_query=${q}`;
      return { app: url, web: url };
    }
    case 'spotify':
      return { app: `spotify:search:${q}`, web: `https://open.spotify.com/search/${q}` };
    case 'amazon': {
      const url = `https://www.${amazonHost(locale)}/s?k=${q}`;
      return { app: url, web: url };
    }
    case 'playstore':
      return {
        app: `https://play.google.com/store/search?q=${q}&c=apps`,
        web: `https://play.google.com/store/search?q=${q}&c=apps`,
      };
    case 'maps':
      return { app: `geo:0,0?q=${q}`, web: `https://www.google.com/maps/search/?api=1&query=${q}` };
    case 'waze': {
      const url = `https://waze.com/ul?q=${q}&navigate=yes`;
      return { app: url, web: url };
    }
    case 'google':
    case 'web': {
      const url = searchUrl(query);
      return { app: url, web: url };
    }
  }
}

/**
 * Uber's documented universal link with the destination set (developer.uber.com, "setPickup");
 * the user picks the car and confirms in Uber. Other ride apps document no destination link,
 * so they open as they are (the destination goes on the clipboard).
 */
export function uberLink(destination: string | null): string {
  const base = 'https://m.uber.com/ul/?action=setPickup&pickup=my_location';
  return destination
    ? `${base}&dropoff[formatted_address]=${encodeURIComponent(destination)}`
    : base;
}
