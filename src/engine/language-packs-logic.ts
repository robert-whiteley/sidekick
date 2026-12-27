/**
 * Language packs: what a language needs on the phone, beyond the chat model, to be spoken with and
 * heard offline. Pure logic, tested in __tests__/language-packs-logic-test.ts; the downloading and
 * the cards are language-packs.ts.
 *
 * What a pack is:
 * - Text translation: nothing. Gemma translates between all of these itself, so a pack for text
 *   is empty (nothing is downloaded to translate a sentence).
 * - Speech-to-text, Android: one of five sherpa-onnx models (interpreter-logic.ts STT_DIRS). One
 *   model hears several languages (Canary: Spanish, French and German; Parakeet v3: 24 European
 *   languages), so packs of those languages are the same files: counted once, downloaded once,
 *   and deleted together. English is built in.
 * - Voice (speaking the translation), Android: the phone's own offline text-to-speech voice for
 *   the language, managed by the phone's speech engine (Google's), not downloaded by Sidekick; the
 *   pack only reports it and opens the phone's voice download screen.
 * - iPhone: nothing to download. Apple's on-device speech recogniser and voices belong to iOS
 *   (Settings → General → Keyboard → Dictation, Accessibility → Spoken Content), so the screen only
 *   reports what the phone has.
 *
 * Travel awareness needs no location: the country of the mobile network (Android's
 * TelephonyManager, no permission) against the phone's usual country (its region setting, else
 * the SIM). Without a mobile network (a Wi-Fi tablet, flight mode, iPhone, which has no such
 * call any more) the time zone is the fallback; it moves with the phone when "set automatically".
 */
import {
  INTERPRET_LANGUAGES,
  type InterpretLanguage,
  interpretLanguage,
  type InterpretStt,
} from './interpreter-logic';
import { isArchive } from './models';

/** A file a pack is made of, as the downloader knows it (ModelFile without the address). */
export type PackFile = { name: string; bytes: number; unpackedCheck?: string; parts?: unknown[] };

/** One language's pack: the model that hears it, and the other languages that model hears too. */
export type Pack = {
  code: string;
  name: string;
  own: string;
  /** The speech model it needs (the dedupe key); null for English (built in). */
  bundle: InterpretStt | null;
  files: PackFile[];
  /** Bytes to download for it (the whole model, also when another language already uses it). */
  bytes: number;
  /** The other languages the same files serve, by English name. */
  sharedWith: string[];
};

/** Bytes an archive takes unpacked, relative to its download (the downloader uses 2.5 as a worst case). */
export const UNPACK_FACTOR = 1.35;

/**
 * The pack for every language we interpret except English, with the model files [filesOf] gives
 * for it. Packs of one model list each other in [sharedWith].
 */
export function buildPacks(filesOf: (l: InterpretLanguage) => PackFile[]): Pack[] {
  const langs = INTERPRET_LANGUAGES.filter((l) => l.code !== 'en');
  return langs.map((l) => {
    const files = filesOf(l);
    return {
      code: l.code,
      name: l.name,
      own: l.own,
      bundle: l.stt,
      files,
      bytes: files.reduce((n, f) => n + f.bytes, 0),
      sharedWith: langs.filter((o) => o.stt === l.stt && o.code !== l.code).map((o) => o.name),
    };
  });
}

/** The pack of [code], or null (English, or a language we don't offer). */
export const packOf = (packs: Pack[], code: string) => packs.find((p) => p.code === code) ?? null;

/** The packs that are the same files as [code]'s, itself included. */
export const sameModel = (packs: Pack[], code: string) => {
  const p = packOf(packs, code);
  return p ? packs.filter((o) => o.bundle === p.bundle) : [];
};

/**
 * What is on the phone, counting a model once however many of its languages are installed:
 * [installed] says whether a pack's files are all there; [onDisk] the bytes they take (measured),
 * or a pack's own download size × [UNPACK_FACTOR] when it was not measured.
 */
export function storageUsed(
  packs: Pack[],
  installed: (p: Pack) => boolean,
  onDisk?: (p: Pack) => number | null,
): number {
  const seen = new Set<string>();
  let total = 0;
  for (const p of packs) {
    if (!p.bundle || seen.has(p.bundle) || !installed(p)) continue;
    seen.add(p.bundle);
    const measured = onDisk?.(p) ?? null;
    total += measured ?? estimateOnDisk(p);
  }
  return total;
}

/** A pack's size on the phone before it is measured: its files, archives unpacked. */
export const estimateOnDisk = (p: Pack) =>
  p.files.reduce((n, f) => n + (isArchive(f) ? f.bytes * UNPACK_FACTOR : f.bytes), 0);

/** Languages that go away with [code]'s model, by name (itself first), for the delete card. */
export function deleteImpact(packs: Pack[], code: string): string[] {
  const same = sameModel(packs, code);
  return [...same.filter((p) => p.code === code), ...same.filter((p) => p.code !== code)].map(
    (p) => p.name,
  );
}

/** The line for a pack's size: "154 MB" and, when its model is shared, with whom. */
export function sizeLine(p: Pack, fmt: (n: number) => string): string {
  const shared = p.sharedWith.length
    ? p.sharedWith.length > 3
      ? `shared with ${p.sharedWith.slice(0, 3).join(', ')} and ${p.sharedWith.length - 3} more`
      : `shared with ${p.sharedWith.join(', ')}`
    : '';
  return shared ? `${fmt(p.bytes)}, ${shared}` : fmt(p.bytes);
}

// --- Where the phone is ---

/**
 * The offered languages (ISO 639-1) people most need in a country, most common first. Countries
 * whose own language is English or that we don't offer are left out: nothing to suggest there.
 */
export const COUNTRY_LANGUAGES: Record<string, string[]> = {
  ES: ['es'],
  MX: ['es'],
  AR: ['es'],
  CO: ['es'],
  CL: ['es'],
  PE: ['es'],
  VE: ['es'],
  EC: ['es'],
  UY: ['es'],
  PY: ['es'],
  BO: ['es'],
  CR: ['es'],
  PA: ['es'],
  GT: ['es'],
  CU: ['es'],
  DO: ['es'],
  FR: ['fr'],
  MC: ['fr'],
  LU: ['fr', 'de'],
  BE: ['nl', 'fr'],
  CH: ['de', 'fr', 'it'],
  DE: ['de'],
  AT: ['de'],
  LI: ['de'],
  IT: ['it'],
  SM: ['it'],
  PT: ['pt'],
  BR: ['pt'],
  NL: ['nl'],
  PL: ['pl'],
  GR: ['el'],
  CY: ['el', 'tr'],
  RU: ['ru'],
  UA: ['uk'],
  SE: ['sv'],
  DK: ['da'],
  FI: ['fi'],
  NO: ['no'],
  CZ: ['cs'],
  SK: ['sk'],
  HU: ['hu'],
  RO: ['ro'],
  BG: ['bg'],
  HR: ['hr'],
  SI: ['sl'],
  EE: ['et'],
  LV: ['lv'],
  LT: ['lt'],
  MT: ['mt'],
  JP: ['ja'],
  CN: ['zh'],
  TW: ['zh'],
  HK: ['zh'],
  KR: ['ko'],
  SA: ['ar'],
  AE: ['ar'],
  EG: ['ar'],
  MA: ['ar'],
  JO: ['ar'],
  QA: ['ar'],
  KW: ['ar'],
  LB: ['ar'],
  TN: ['ar'],
  DZ: ['ar'],
  OM: ['ar'],
  BH: ['ar'],
  TR: ['tr'],
  IN: ['hi'],
  TH: ['th'],
  VN: ['vi'],
  ID: ['id'],
  IL: ['he'],
};

/**
 * Time zones (IANA ids) → country, for the countries above: the fallback where the phone has no
 * mobile network to ask. A zone not listed is "unknown" (no suggestion), never a guess.
 */
export const ZONE_COUNTRY: Record<string, string> = {
  'Europe/Madrid': 'ES',
  'Africa/Ceuta': 'ES',
  'Atlantic/Canary': 'ES',
  'America/Mexico_City': 'MX',
  'America/Cancun': 'MX',
  'America/Merida': 'MX',
  'America/Monterrey': 'MX',
  'America/Tijuana': 'MX',
  'America/Chihuahua': 'MX',
  'America/Hermosillo': 'MX',
  'America/Mazatlan': 'MX',
  'America/Bahia_Banderas': 'MX',
  'America/Buenos_Aires': 'AR',
  'America/Bogota': 'CO',
  'America/Santiago': 'CL',
  'America/Punta_Arenas': 'CL',
  'America/Lima': 'PE',
  'America/Caracas': 'VE',
  'America/Guayaquil': 'EC',
  'America/Montevideo': 'UY',
  'America/Asuncion': 'PY',
  'America/La_Paz': 'BO',
  'America/Costa_Rica': 'CR',
  'America/Panama': 'PA',
  'America/Guatemala': 'GT',
  'America/Havana': 'CU',
  'America/Santo_Domingo': 'DO',
  'Europe/Paris': 'FR',
  'Europe/Monaco': 'MC',
  'Europe/Luxembourg': 'LU',
  'Europe/Brussels': 'BE',
  'Europe/Zurich': 'CH',
  'Europe/Berlin': 'DE',
  'Europe/Busingen': 'DE',
  'Europe/Vienna': 'AT',
  'Europe/Vaduz': 'LI',
  'Europe/Rome': 'IT',
  'Europe/San_Marino': 'SM',
  'Europe/Lisbon': 'PT',
  'Atlantic/Madeira': 'PT',
  'Atlantic/Azores': 'PT',
  'America/Sao_Paulo': 'BR',
  'America/Manaus': 'BR',
  'America/Bahia': 'BR',
  'America/Fortaleza': 'BR',
  'America/Recife': 'BR',
  'America/Belem': 'BR',
  'America/Cuiaba': 'BR',
  'America/Campo_Grande': 'BR',
  'America/Rio_Branco': 'BR',
  'America/Noronha': 'BR',
  'America/Porto_Velho': 'BR',
  'America/Boa_Vista': 'BR',
  'Europe/Amsterdam': 'NL',
  'Europe/Warsaw': 'PL',
  'Europe/Athens': 'GR',
  'Asia/Nicosia': 'CY',
  'Europe/Moscow': 'RU',
  'Europe/Kaliningrad': 'RU',
  'Europe/Samara': 'RU',
  'Asia/Yekaterinburg': 'RU',
  'Asia/Novosibirsk': 'RU',
  'Asia/Vladivostok': 'RU',
  'Europe/Kyiv': 'UA',
  'Europe/Kiev': 'UA',
  'Europe/Stockholm': 'SE',
  'Europe/Copenhagen': 'DK',
  'Europe/Helsinki': 'FI',
  'Europe/Oslo': 'NO',
  'Europe/Prague': 'CZ',
  'Europe/Bratislava': 'SK',
  'Europe/Budapest': 'HU',
  'Europe/Bucharest': 'RO',
  'Europe/Sofia': 'BG',
  'Europe/Zagreb': 'HR',
  'Europe/Ljubljana': 'SI',
  'Europe/Tallinn': 'EE',
  'Europe/Riga': 'LV',
  'Europe/Vilnius': 'LT',
  'Europe/Malta': 'MT',
  'Asia/Tokyo': 'JP',
  'Asia/Shanghai': 'CN',
  'Asia/Urumqi': 'CN',
  'Asia/Taipei': 'TW',
  'Asia/Hong_Kong': 'HK',
  'Asia/Seoul': 'KR',
  'Asia/Riyadh': 'SA',
  'Asia/Dubai': 'AE',
  'Africa/Cairo': 'EG',
  'Africa/Casablanca': 'MA',
  'Asia/Amman': 'JO',
  'Asia/Qatar': 'QA',
  'Asia/Kuwait': 'KW',
  'Asia/Beirut': 'LB',
  'Africa/Tunis': 'TN',
  'Africa/Algiers': 'DZ',
  'Asia/Muscat': 'OM',
  'Asia/Bahrain': 'BH',
  'Europe/Istanbul': 'TR',
  'Asia/Istanbul': 'TR',
  'Asia/Kolkata': 'IN',
  'Asia/Calcutta': 'IN',
  'Asia/Bangkok': 'TH',
  'Asia/Ho_Chi_Minh': 'VN',
  'Asia/Saigon': 'VN',
  'Asia/Jakarta': 'ID',
  'Asia/Makassar': 'ID',
  'Asia/Jayapura': 'ID',
  'Asia/Pontianak': 'ID',
  'Asia/Jerusalem': 'IL',
  'Asia/Tel_Aviv': 'IL',
};

/** The country of a time zone id, or null. Zones of one country under a prefix are recognised. */
export function zoneCountry(zone: string | null | undefined): string | null {
  if (!zone) return null;
  if (ZONE_COUNTRY[zone]) return ZONE_COUNTRY[zone];
  if (zone.startsWith('America/Argentina/')) return 'AR';
  return null;
}

/** A phone locale ("en-GB", "fr_CA") → its region ("GB"), or null when it has none. */
export function localeRegion(locale: string | null | undefined): string | null {
  const m = /^[a-z]{2,3}[-_](?:[A-Za-z]{4}[-_])?([A-Za-z]{2})(?:[-_]|$)/.exec(locale ?? '');
  return m ? m[1].toUpperCase() : null;
}

/** A phone locale → its language ("en-GB" → "en", "nb-NO" → "no": Norwegian is `no` here). */
export function localeLanguage(locale: string | null | undefined): string | null {
  const m = /^([a-z]{2,3})(?:[-_]|$)/i.exec(locale ?? '');
  if (!m) return null;
  const l = m[1].toLowerCase();
  return l === 'nb' || l === 'nn' ? 'no' : l;
}

/**
 * Where the phone is now and where it usually is. [network]: the mobile network's country
 * (Android), else [zone] (the time zone). [home]: the phone's region setting, else the SIM's
 * country: the region setting is what people leave alone on a trip; a SIM bought on arrival
 * would say "France" in France.
 */
export function whereAbout(i: {
  network: string | null;
  zone: string | null;
  locale: string | null;
  sim: string | null;
}): { here: string | null; home: string | null; by: 'network' | 'zone' | null } {
  const home = localeRegion(i.locale) ?? i.sim;
  if (i.network) return { here: i.network, home, by: 'network' };
  const z = zoneCountry(i.zone);
  return { here: z, home, by: z ? 'zone' : null };
}

/** How long a country must be seen before a suggestion: an airport hop or a border bleed is not a trip. */
export const STAY_MS = 30 * 60_000;
/** A sighting older than this is not "still there": it starts again. */
export const SIGHTING_GAP_MS = 6 * 60 * 60_000;

export type Sighting = { country: string; since: number; last: number };

/** Keeps the run of checks that saw the same country: when it began and when it was last seen. */
export function observe(
  prev: Sighting | null,
  country: string | null,
  now: number,
): Sighting | null {
  if (!country) return prev && now - prev.last < SIGHTING_GAP_MS ? prev : null;
  if (prev && prev.country === country && now - prev.last < SIGHTING_GAP_MS)
    return { ...prev, last: now };
  return { country, since: now, last: now };
}

export type TravelOffer = { country: string; code: string; language: InterpretLanguage };

/**
 * The language to suggest, or null. Only when the phone has been in a country other than its usual
 * one for [STAY_MS], that country has an offered language the owner doesn't already use on the
 * phone, its pack isn't there, and it was not offered before (a card is shown once per language:
 * whatever was tapped, it never comes back; the screen and the chat still get it).
 */
export function travelOffer(i: {
  sighting: Sighting | null;
  home: string | null;
  /** The owner's own languages (the phone's language setting). */
  own: string[];
  installed: (code: string) => boolean;
  offered: string[];
  now: number;
}): TravelOffer | null {
  const s = i.sighting;
  if (!s || !i.home || s.country === i.home) return null;
  if (i.now - s.since < STAY_MS) return null;
  for (const code of COUNTRY_LANGUAGES[s.country] ?? []) {
    const language = interpretLanguage(code);
    if (!language || code === 'en' || i.own.includes(code)) continue;
    if (i.installed(code) || i.offered.includes(code)) continue;
    return { country: s.country, code, language };
  }
  return null;
}

// --- When the background may fetch ---

/** What the phone is doing, for [prefetchDecision]. */
export type FetchEnv = {
  online: boolean;
  /** Unmetered: home or office Wi-Fi, not mobile data and not a metered hotspot. */
  unmetered: boolean;
  charging: boolean;
  /** 0..100, or null when unknown (treated as not enough unless charging). */
  batteryPct: number | null;
  /** Battery saver on. */
  powerSaver: boolean;
  freeBytes: number;
  /** The space the phone always keeps free (storage-guard). */
  reserveBytes: number;
};

/** Battery needed to fetch off the charger. */
export const MIN_BATTERY_PCT = 50;
/** Left free beyond the phone's reserve after a background fetch (it is never the last big thing to land). */
export const FETCH_MARGIN = 1e9;
/** The most packs fetched by themselves (not asked for); more wait for a tap. */
export const AUTO_PACK_LIMIT = 2;
/** A queued fetch is dropped after this long without finishing. */
export const QUEUE_TTL_MS = 14 * 24 * 60 * 60_000;

export type FetchWhy = 'offline' | 'metered' | 'battery' | 'power-saver' | 'storage' | 'limit';

/**
 * Whether the background may fetch [needBytes] (download plus unpacking) now. All of: online on an
 * unmetered network; charging or at least [MIN_BATTERY_PCT]; battery saver off; the phone keeps its
 * reserve plus [FETCH_MARGIN] free afterwards. A fetch the owner asked for ([asked]) skips the
 * battery and margin checks (they are waiting for it) but never the reserve, and goes over
 * mobile data only when [mobileOk] (they tapped for that).
 */
export function prefetchDecision(
  env: FetchEnv,
  needBytes: number,
  o: { asked?: boolean; mobileOk?: boolean } = {},
): { go: true } | { go: false; why: FetchWhy } {
  if (!env.online) return { go: false, why: 'offline' };
  if (!env.unmetered && !o.mobileOk) return { go: false, why: 'metered' };
  const margin = o.asked ? 0 : FETCH_MARGIN;
  if (env.freeBytes - needBytes < env.reserveBytes + margin) return { go: false, why: 'storage' };
  if (o.asked) return { go: true };
  if (env.powerSaver) return { go: false, why: 'power-saver' };
  if (!env.charging && (env.batteryPct ?? 0) < MIN_BATTERY_PCT)
    return { go: false, why: 'battery' };
  return { go: true };
}

/** The plain words for why a fetch waits (shown on the language's row). */
export function whyWaits(why: FetchWhy): string {
  switch (why) {
    case 'offline':
      return 'Waiting for a connection';
    case 'metered':
      return 'Waiting for Wi-Fi';
    case 'battery':
      return 'Waiting for charging or more battery';
    case 'power-saver':
      return 'Waiting for battery saver to end';
    case 'storage':
      return 'Not enough free space';
    case 'limit':
      return 'Waiting for your OK';
  }
}

export type Queued = {
  code: string;
  at: number;
  by: 'travel' | 'user' | 'chat';
  mobileOk?: boolean;
};

/** The queue without expired entries and without a language twice (the first wins). */
export function pruneQueue(q: Queued[], now: number): Queued[] {
  const seen = new Set<string>();
  return q.filter((x) => {
    if (now - x.at > QUEUE_TTL_MS || seen.has(x.code)) return false;
    seen.add(x.code);
    return true;
  });
}

/** A queued fetch is by itself (the owner didn't ask for it now): travel, not a tap or a chat request. */
export const isAutomatic = (x: Queued) => x.by === 'travel';

/** Whether another automatic fetch may be queued: [fetched] packs came this way already. */
export const mayAutoFetch = (fetched: string[]) => fetched.length < AUTO_PACK_LIMIT;

// --- Words ---

/** The card for a suggestion. [mode]: auto (queued already), ask (a tap queues it). */
export function offerText(
  o: TravelOffer,
  bytes: number,
  mode: 'auto' | 'ask',
  fmt: (n: number) => string,
): string {
  const place = countryName(o.country);
  const size = fmt(bytes);
  return mode === 'auto'
    ? `You're in ${place}. Sidekick will get ${o.language.name} for offline interpreting when on Wi-Fi (${size}).`
    : `You're in ${place}. Get ${o.language.name} for offline interpreting? ${size}, on Wi-Fi.`;
}

/** The English names of the countries above (Hermes's Intl may lack region names, so they are here). */
export const COUNTRY_NAMES: Record<string, string> = {
  ES: 'Spain',
  MX: 'Mexico',
  AR: 'Argentina',
  CO: 'Colombia',
  CL: 'Chile',
  PE: 'Peru',
  VE: 'Venezuela',
  EC: 'Ecuador',
  UY: 'Uruguay',
  PY: 'Paraguay',
  BO: 'Bolivia',
  CR: 'Costa Rica',
  PA: 'Panama',
  GT: 'Guatemala',
  CU: 'Cuba',
  DO: 'the Dominican Republic',
  FR: 'France',
  MC: 'Monaco',
  LU: 'Luxembourg',
  BE: 'Belgium',
  CH: 'Switzerland',
  DE: 'Germany',
  AT: 'Austria',
  LI: 'Liechtenstein',
  IT: 'Italy',
  SM: 'San Marino',
  PT: 'Portugal',
  BR: 'Brazil',
  NL: 'the Netherlands',
  PL: 'Poland',
  GR: 'Greece',
  CY: 'Cyprus',
  RU: 'Russia',
  UA: 'Ukraine',
  SE: 'Sweden',
  DK: 'Denmark',
  FI: 'Finland',
  NO: 'Norway',
  CZ: 'Czechia',
  SK: 'Slovakia',
  HU: 'Hungary',
  RO: 'Romania',
  BG: 'Bulgaria',
  HR: 'Croatia',
  SI: 'Slovenia',
  EE: 'Estonia',
  LV: 'Latvia',
  LT: 'Lithuania',
  MT: 'Malta',
  JP: 'Japan',
  CN: 'China',
  TW: 'Taiwan',
  HK: 'Hong Kong',
  KR: 'South Korea',
  SA: 'Saudi Arabia',
  AE: 'the United Arab Emirates',
  EG: 'Egypt',
  MA: 'Morocco',
  JO: 'Jordan',
  QA: 'Qatar',
  KW: 'Kuwait',
  LB: 'Lebanon',
  TN: 'Tunisia',
  DZ: 'Algeria',
  OM: 'Oman',
  BH: 'Bahrain',
  TR: 'Turkey',
  IN: 'India',
  TH: 'Thailand',
  VN: 'Vietnam',
  ID: 'Indonesia',
  IL: 'Israel',
};

/** The country's English name, or its code. */
export const countryName = (code: string) => COUNTRY_NAMES[code] ?? code;
