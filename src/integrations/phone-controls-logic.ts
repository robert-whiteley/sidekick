/**
 * Requests that control the phone itself ("open Spotify", "torch on", "volume up", "turn on Do
 * Not Disturb", "brightness 50%", "turn off Wi-Fi", "play jazz on Spotify"). Pure; tested in
 * __tests__/phone-controls-test.ts. Run by phone-controls.ts.
 */

/** A page of the phone's own settings (the phone_setting tool's values, tools-logic.ts PHONE_PAGES). */
export type PanelKind =
  | 'wifi'
  | 'internet'
  | 'bluetooth'
  | 'airplane'
  | 'nfc'
  | 'hotspot'
  | 'battery_saver'
  | 'location'
  | 'display'
  | 'dark_mode'
  | 'sound'
  | 'notifications'
  | 'date_time'
  | 'storage'
  | 'accessibility'
  | 'security'
  | 'apps'
  | 'language'
  | 'keyboard'
  | 'data_usage'
  | 'vpn'
  | 'about_phone'
  | 'sidekick_app'
  | 'media_output'
  | 'battery'
  | 'do_not_disturb'
  | 'default_apps'
  | 'privacy'
  | 'accounts'
  | 'developer'
  | 'system_update'
  | 'cast'
  | 'wallpaper'
  | 'night_light'
  | 'text_size'
  | 'printing'
  | 'home_screen';

/** The volume sliders Android has (phone_setting's stream argument). */
export const VOLUME_STREAMS = ['media', 'ring', 'notification', 'alarm', 'call'] as const;
export type VolumeStream = (typeof VOLUME_STREAMS)[number];
export const RINGER_MODES = ['ring', 'vibrate', 'silent'] as const;
export type RingerMode = (typeof RINGER_MODES)[number];

/**
 * UNUSED since PR "Half-filled phone settings are asked again by the schema": word rules are
 * not allowed (docs/requirements.yml app-no-phrase-rules); kept only because files and exports
 * are never deleted here. Do not call.
 *
 * The ringer mode said in the user's own words, for a phone_setting call that named the ringer
 * but no mode ("Put my phone on silent" came as setting=ringer alone and turned the ringer on:
 * Pixel 5, 7 Dec 2026). Null when the words don't say.
 */
export function ringerModeInWords(question: string): RingerMode | null {
  const q = question.toLowerCase();
  if (/\bvibrat/.test(q)) return 'vibrate';
  if (/\b(silent|silence|mute|quiet)\b/.test(q) && !/\b(un-?mute|off silent)\b/.test(q))
    return 'silent';
  if (/\b(ring(er)?|sound) (back )?on\b|\bunmute\b|\bturn the ringer back\b|\boff silent\b/.test(q))
    return 'ring';
  return null;
}

/**
 * UNUSED (see ringerModeInWords). Do not call.
 *
 * The screen brightness asked for in the user's words, when the model picked the live camera's
 * setting with nothing set ("Brightness to 30 percent" went to camera_setting with no arguments:
 * Pixel 5, 7 Dec 2026). A percent, up or down; null when the words are about the camera or
 * aren't about brightness.
 */
export function screenBrightnessInWords(question: string): number | 'up' | 'down' | null {
  const q = question.toLowerCase();
  if (!/\b(brightness|brighter|dimmer|dim)\b/.test(q)) return null;
  if (/\b(camera|photo|picture|video|lens|exposure|live)\b/.test(q)) return null;
  const pct = /(\d{1,3})\s*(%|percent|per cent)/.exec(q);
  if (pct) return Math.max(0, Math.min(100, Number(pct[1])));
  if (/\b(down|lower|dimmer|dim|darker|less)\b/.test(q)) return 'down';
  return 'up';
}

/**
 * The time a "Do Not Disturb until …" request ends, as words parseWhen reads: a bare hour
 * ("8 tomorrow morning", "7:30 tonight") becomes "tomorrow at 8am". Null when no "until" is said.
 */
export function dndUntilPhrase(question: string): string | null {
  const m = /\buntil\s+(.+?)[.!?]*$/i.exec(question);
  if (!m) return null;
  const t = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b\s*(.*)$/i.exec(m[1].trim());
  if (!t) return m[1].trim();
  const rest = t[4];
  const pm =
    t[3]?.toLowerCase() ?? (/\b(afternoon|evening|night|tonight)\b/i.test(rest) ? 'pm' : 'am');
  const day = rest.replace(/\b(in the )?(morning|afternoon|evening|night)\b/gi, '').trim();
  return `${day} at ${t[1]}${t[2] ? ':' + t[2] : ''}${pm}`.trim();
}

export type Control =
  | { type: 'openApp'; name: string }
  /** [until] on a control: where the request says the change ends (ms); acted on only where Android lets an app end it (ringer, dnd). */
  | { type: 'torch'; on: boolean | null; until?: number }
  | {
      type: 'volume';
      dir: 'up' | 'down' | 'mute' | 'unmute' | 'max' | 'set';
      percent?: number;
      /** Which slider; none: media. */
      stream?: VolumeStream;
    }
  | { type: 'ringer'; mode: RingerMode; until?: number }
  /** Auto-rotate on, or off (the screen stays as it is held now). */
  | { type: 'rotation'; auto: boolean; until?: number }
  /** How long until the screen turns off. */
  | { type: 'timeout'; seconds: number }
  | { type: 'bluetooth'; on: boolean | null; until?: number }
  | { type: 'dnd'; on: boolean; until?: number }
  | { type: 'brightness'; percent: number | 'auto' | 'up' | 'down'; until?: number }
  | { type: 'panel'; kind: PanelKind; on: boolean | null; until?: number }
  | { type: 'play'; query: string; app: string | null }
  | { type: 'screen' };

/** Media apps by spoken name → package, for "play X on Y". */
export const MEDIA_APPS: Record<string, string> = {
  spotify: 'com.spotify.music',
  'youtube music': 'com.google.android.apps.youtube.music',
  'yt music': 'com.google.android.apps.youtube.music',
  youtube: 'com.google.android.youtube',
  deezer: 'deezer.android.app',
  soundcloud: 'com.soundcloud.android',
  tidal: 'com.aspiro.tidal',
  'amazon music': 'com.amazon.mp3',
  'pocket casts': 'au.com.shiftyjelly.pocketcasts',
  audible: 'com.audible.application',
  'bbc sounds': 'com.bbc.sounds',
};

export type LaunchableApp = { label: string; pkg: string };

/**
 * A name as its letters and digits alone, of any script, lower case, accents left off. It kept
 * a to z and 0 to 9 only, so an app whose label is in another script ("微信", "Яндекс Карты")
 * was never found by name, and "Téléphone" was "tlphone".
 */
export const plainName = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '');
const norm = plainName;

/** Writing with no spaces between words: two of its signs are a name. */
const DENSE =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Thai}]/u;

/** The installed app the user named: exact label, then label starts with it, then contains it. */
export function matchApp(name: string, apps: LaunchableApp[]): LaunchableApp | null {
  const n = norm(name);
  if (n.length < 2) return null;
  // A name found inside a label is four letters or more, or two signs of a script without spaces.
  const inside = n.length >= 4 || (n.length >= 2 && DENSE.test(n));
  const scored = apps
    .map((a) => {
      const l = norm(a.label);
      const score = l === n ? 3 : l.startsWith(n) ? 2 : inside && l.includes(n) ? 1 : 0;
      return { a, score, len: l.length };
    })
    .filter((x) => x.score > 0)
    .sort((x, y) => y.score - x.score || x.len - y.len);
  return scored[0]?.a ?? null;
}

/** Brighter / dimmer: a step of a fifth of the range, kept on screen. */
export function stepBrightness(current: number, dir: 'up' | 'down'): number {
  return Math.max(1, Math.min(100, current + (dir === 'up' ? 20 : -20)));
}

export const PANEL_NAMES: Record<PanelKind, string> = {
  wifi: 'Wi-Fi',
  internet: 'mobile data',
  bluetooth: 'Bluetooth',
  airplane: 'airplane mode',
  nfc: 'NFC',
  hotspot: 'the hotspot',
  battery_saver: 'battery saver',
  location: 'location',
  display: 'the display',
  dark_mode: 'dark mode',
  sound: 'sound',
  notifications: 'notifications',
  date_time: 'the date and time',
  storage: 'storage',
  accessibility: 'accessibility',
  security: 'security',
  apps: 'apps',
  language: 'the language',
  keyboard: 'the keyboard',
  data_usage: 'data usage',
  vpn: 'VPN',
  about_phone: 'About phone',
  sidekick_app: 'Sidekick’s own page (permissions, storage)',
  media_output: 'where sound plays',
  battery: 'the battery',
  do_not_disturb: 'Do Not Disturb',
  default_apps: 'default apps',
  privacy: 'privacy',
  accounts: 'accounts',
  developer: 'developer options',
  system_update: 'system updates',
  cast: 'casting',
  wallpaper: 'the wallpaper',
  night_light: 'Night Light',
  text_size: 'text size',
  printing: 'printing',
  home_screen: 'the home screen app',
};

/**
 * What is done on a page once it is open, for the pages a need sends a person to (text too small,
 * a phone too quiet): said on the card that offers to open the page, so the card is a step
 * forward even before the tap. A request that told of such a need got a card with the page's
 * name alone (blind round 14 Dec, f-021: "a bare settings card and no steps"). The words are
 * general on purpose: every phone maker lays these pages out its own way.
 */
export const PANEL_STEPS: Partial<Record<PanelKind, string>> = {
  text_size:
    'There, drag the font size slider to the right for bigger letters; “Display size” makes everything on the screen bigger.',
  display: 'Brightness, text size, dark mode and the screen timeout are on that page.',
  accessibility:
    'Bigger text, magnification, reading aloud, captions and hearing options are on that page.',
  sound:
    'Each volume has its own slider there (ring, media, alarm); vibration and the ringtone are below them.',
  notifications:
    'There, choose which apps may notify you; flash or vibration alerts are under accessibility.',
  storage: 'The page shows what takes the space; tap a row to clear it.',
  battery: 'The page shows which apps use the battery; battery saver is a switch on it.',
};

/** The words of the card that offers to open a settings page: the page, then what is done there. */
export function panelCardText(kind: PanelKind): string {
  return `Opens the phone’s settings for ${PANEL_NAMES[kind]}. ${PANEL_STEPS[kind] ?? 'You make the change on that page.'}`;
}

/** The phone_setting pages that are a switch, and where phone-status reads each one's state. */
export const PANEL_STATE: Partial<
  Record<PanelKind, { part: 'connections' | 'display'; key: string }>
> = {
  wifi: { part: 'connections', key: 'wifi' },
  bluetooth: { part: 'connections', key: 'bluetooth' },
  airplane: { part: 'connections', key: 'airplane' },
  internet: { part: 'connections', key: 'mobileData' },
  nfc: { part: 'connections', key: 'nfc' },
  location: { part: 'connections', key: 'location' },
  battery_saver: { part: 'connections', key: 'saver' },
  dark_mode: { part: 'display', key: 'dark' },
};

/** A switch's reading (true, false, "on", "off") as on or off; null when it was not read. */
export function switchState(v: unknown): boolean | null {
  if (typeof v === 'boolean') return v;
  return v === 'on' ? true : v === 'off' ? false : null;
}

/** The screen timeouts Android's own settings offer, in seconds: the nearest to what was asked. */
export const TIMEOUTS = [15, 30, 60, 120, 300, 600, 1800];
export function nearestTimeout(seconds: number): number {
  return TIMEOUTS.reduce((best, t) =>
    Math.abs(t - seconds) < Math.abs(best - seconds) ? t : best,
  );
}

export function timeoutText(seconds: number): string {
  if (seconds < 60) return `${seconds} seconds`;
  const m = Math.round(seconds / 60);
  return `${m} minute${m === 1 ? '' : 's'}`;
}

export const STREAM_NAMES: Record<VolumeStream, string> = {
  media: 'Media volume',
  ring: 'Ring volume',
  notification: 'Notification volume',
  alarm: 'Alarm volume',
  call: 'Call volume',
};

/**
 * iPhone: where the user changes what no app may change there. iOS gives apps the torch and the
 * screen brightness, and nothing else of these; an app also cannot open a page of the Settings
 * app other than its own. A shortcut of the user's own can flip most of them (run_automation).
 */
const CONTROL_CENTRE = 'Control Centre (swipe down from the top-right corner)';
export const IPHONE_WHERE: Partial<
  Record<PanelKind | 'volume' | 'ringer' | 'dnd' | 'rotation' | 'timeout', string>
> = {
  wifi: `${CONTROL_CENTRE}, or Settings → Wi-Fi`,
  bluetooth: `${CONTROL_CENTRE}, or Settings → Bluetooth`,
  airplane: CONTROL_CENTRE,
  internet: `${CONTROL_CENTRE}, or Settings → Mobile Service`,
  hotspot: 'Settings → Personal Hotspot',
  nfc: 'nowhere: iPhone has no NFC switch',
  location: 'Settings → Privacy & Security → Location Services',
  battery_saver: `${CONTROL_CENTRE}, or Settings → Battery → Low Power Mode`,
  dark_mode: `${CONTROL_CENTRE} (hold the brightness slider), or Settings → Display & Brightness`,
  volume: 'the buttons on the side of the phone',
  ringer: 'the switch or Action button on the side of the phone',
  dnd: `${CONTROL_CENTRE} → Focus`,
  rotation: `${CONTROL_CENTRE} (the lock with an arrow)`,
  timeout: 'Settings → Display & Brightness → Auto-Lock',
  media_output: `${CONTROL_CENTRE} (the AirPlay symbol on the music tile)`,
};

/** What Sidekick says on iPhone for a setting it may not change. */
export function iphoneCannot(what: string, where: string | undefined): string {
  return `iPhone doesn’t let apps change ${what}. You can: ${where ?? 'in the Settings app'}. A shortcut of your own from the Shortcuts app can do it too: ask me to run it by name.`;
}
