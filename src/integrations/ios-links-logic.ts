/**
 * Links that open other apps on an iPhone: directions, ride apps, searches, an app by name, a
 * phone or FaceTime call. An iPhone app can't list the apps installed, can't start another app's
 * work itself and can only ask the system to open a link, so the user finishes in that app.
 *
 * Only `canOpenURL` needs a scheme to be declared (app.json, LSApplicationQueriesSchemes, at most
 * 50, see QUERY_SCHEMES); opening a link does not. Pure; the opening is ios-links.ts.
 * Tested in __tests__/ios-links-test.ts.
 */
import type { LaunchableApp } from './phone-controls-logic';
import { matchApp } from './phone-controls-logic';
import type { RideApp, SearchApp } from './extras-logic';
import { amazonHost, uberLink } from './extras-logic';

export type TravelMode = 'driving' | 'walking' | 'transit' | 'cycling';

/** Apple Maps: apple.com "Map Links" (daddr, dirflg d/w/r). b for cycling is from third-party docs. */
const APPLE_FLAG: Record<TravelMode, string> = {
  driving: 'd',
  walking: 'w',
  transit: 'r',
  cycling: 'b',
};
const enc = encodeURIComponent;

/** Directions in Apple Maps (always on the phone). The user taps Start there. */
export const appleDirections = (destination: string, mode: TravelMode): string =>
  `https://maps.apple.com/?daddr=${enc(destination)}&dirflg=${APPLE_FLAG[mode]}`;

/** Waze's universal link: opens the Waze app when installed. */
export const wazeDirections = (destination: string): string =>
  `https://waze.com/ul?q=${enc(destination)}&navigate=yes`;

/** What a call to [number] opens: only digits, +, * and # are kept, so nothing else can be dialled. */
export function dialDigits(number: string): string {
  return number.replace(/[^\d+*#]/g, '');
}

/** tel: (iOS asks "Call?" itself), or FaceTime video / audio. Null: nothing to dial. */
export function callUrl(
  number: string,
  via: 'phone' | 'facetime' | 'facetime-audio',
): string | null {
  const d = dialDigits(number);
  if (!/\d/.test(d)) return null;
  return via === 'phone' ? `tel:${d}` : `${via}:${d}`;
}

/** Where a search goes on iPhone, or null when there is nothing for it there (the Play Store). */
export function iosSearch(
  app: SearchApp,
  query: string,
  locale = 'en-US',
): { url: string; name: string; scheme?: string } | null {
  const q = enc(query);
  switch (app) {
    case 'youtube':
      // The https link opens the YouTube app when it is installed, else Safari.
      return { url: `https://www.youtube.com/results?search_query=${q}`, name: 'YouTube' };
    case 'spotify':
      return { url: `spotify:search:${q}`, name: 'Spotify', scheme: 'spotify' };
    case 'amazon':
      return { url: `https://www.${amazonHost(locale)}/s?k=${q}`, name: 'Amazon' };
    case 'maps':
      return { url: `https://maps.apple.com/?q=${q}`, name: 'Maps' };
    case 'waze':
      return { url: wazeDirections(query), name: 'Waze' };
    case 'google':
      return { url: `https://www.google.com/search?q=${q}`, name: 'Google' };
    case 'web':
      return { url: `https://duckduckgo.com/?q=${q}`, name: 'the web' };
    case 'playstore':
      return null;
  }
}

/** Searches that open a web page (Safari) when no app takes the link: never started offline. */
export const WEB_ONLY: SearchApp[] = ['google', 'web'];

/**
 * Ride apps with a documented link. Uber's destination link is the same as on Android; Lyft's
 * app link opens its ride screen (its destination parameters need coordinates). Bolt and FREENOW
 * publish no iPhone link, so they are not offered there.
 */
export const IOS_RIDES: Partial<Record<RideApp, { name: string; scheme: string }>> = {
  uber: { name: 'Uber', scheme: 'uber' },
  lyft: { name: 'Lyft', scheme: 'lyft' },
};

export function rideUrl(app: 'uber' | 'lyft', destination: string | null): string {
  return app === 'uber' ? uberLink(destination) : 'lyft://ridetype?id=lyft';
}

/** Apps opened by name on iPhone: their own link. Built-in apps and the common ones. */
const APPS: { name: string; also?: string[]; url: string }[] = [
  { name: 'Maps', also: ['apple maps'], url: 'maps://' },
  { name: 'Google Maps', also: ['gmaps'], url: 'comgooglemaps://' },
  { name: 'Waze', url: 'waze://' },
  { name: 'Music', also: ['apple music'], url: 'music://' },
  { name: 'Podcasts', also: ['apple podcasts'], url: 'podcasts://' },
  { name: 'Messages', also: ['imessage', 'texts'], url: 'sms://' },
  { name: 'Mail', also: ['email', 'apple mail'], url: 'message://' },
  { name: 'FaceTime', url: 'facetime://' },
  { name: 'Calendar', url: 'calshow://' },
  { name: 'Notes', also: ['apple notes'], url: 'mobilenotes://' },
  { name: 'Reminders', also: ['apple reminders'], url: 'x-apple-reminderkit://' },
  { name: 'Photos', url: 'photos-redirect://' },
  { name: 'Files', url: 'shareddocuments://' },
  { name: 'Shortcuts', url: 'shortcuts://' },
  { name: 'App Store', url: 'itms-apps://' },
  { name: 'YouTube', url: 'youtube://' },
  { name: 'Spotify', url: 'spotify://' },
  { name: 'WhatsApp', url: 'whatsapp://' },
  { name: 'Telegram', url: 'tg://' },
  { name: 'Signal', url: 'sgnl://' },
  { name: 'Instagram', url: 'instagram://' },
  { name: 'Facebook', url: 'fb://' },
  { name: 'X', also: ['twitter'], url: 'twitter://' },
  { name: 'TikTok', url: 'tiktok://' },
  { name: 'Snapchat', url: 'snapchat://' },
  { name: 'Reddit', url: 'reddit://' },
  { name: 'Netflix', url: 'nflx://' },
  { name: 'Gmail', url: 'googlegmail://' },
  { name: 'Chrome', also: ['google chrome'], url: 'googlechrome://' },
  { name: 'Slack', url: 'slack://' },
  { name: 'Zoom', url: 'zoomus://' },
  { name: 'Teams', also: ['microsoft teams'], url: 'msteams://' },
  { name: 'Discord', url: 'discord://' },
  { name: 'Uber', url: 'uber://' },
  { name: 'Lyft', url: 'lyft://' },
];

/**
 * Apps the user can ask for by name. The list is ours (iPhone gives no list of installed apps),
 * so a name that is not here is said plainly rather than guessed. The user's own links can be
 * added with a shortcut (run_automation).
 */
export function matchIosApp(name: string): { name: string; url: string } | null {
  const list: LaunchableApp[] = APPS.flatMap((a) => [
    { label: a.name, pkg: a.url },
    ...(a.also ?? []).map((x) => ({ label: x, pkg: a.url })),
  ]);
  const hit = matchApp(name, list);
  if (!hit) return null;
  const app = APPS.find((a) => a.url === hit.pkg)!;
  return { name: app.name, url: app.url };
}

/**
 * The schemes `canOpenURL` may be asked about (app.json infoPlist.LSApplicationQueriesSchemes;
 * a test keeps both the same): the maps, ride, music and video apps, to know which is installed. Opening a
 * link by name needs none of them.
 */
export const QUERY_SCHEMES = [
  'comgooglemaps',
  'waze',
  'uber',
  'lyft',
  'spotify',
  'youtube',
  'youtubemusic',
  'nflx',
  'twitch',
  'deezer',
  'soundcloud',
  'tidal',
];
