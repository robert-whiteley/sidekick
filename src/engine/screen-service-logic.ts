/**
 * "Read the screen text": the opt-in Android accessibility service that reads the text on the
 * screen when the user asks (and, with its own second switch, remembers it). Pure rules only;
 * the bridge to the phone is screen-service.ts, the Kotlin side is
 * modules/sidekick-native/.../screen/. Tests: __tests__/screen-service-test.ts.
 *
 * The line (docs/decisions/0015-screen-text-service.md): the service reads, it never acts. No
 * tap, no typing, no screenshot, no network, never flagged as an accessibility tool, and the AI
 * agent has no path to it that acts on another app.
 */
import { withoutCode } from '@/memory/code-shape';

/** Bump when the disclosure text changes: an older yes no longer counts, the user is asked again. */
export const DISCLOSURE_VERSION = 1;

/** The two separate yes answers (Play: a second use of the data is a second disclosure). */
export type ConsentKind = 'screen' | 'memory';

export type ScreenConsent = { at: number; version: number } | null;

/** Where the user is in a disclosure. 'closed' with consent false is "Not now". */
export type DisclosureStep = 'closed' | 'intro' | 'disclosure' | 'guide';

export type DisclosureEvent =
  | 'open'
  | 'continue'
  | 'agree'
  | 'not_now'
  /** The system back button or gesture. */
  | 'back'
  /** The home button, or the app going to the background. */
  | 'home'
  /** Tapping outside, swiping the sheet away, the screen being closed some other way. */
  | 'dismiss'
  /** The app was left for any reason while the disclosure was up. */
  | 'timeout';

/**
 * One step of the disclosure flow (Play User Data policy): the disclosure is its own screen, the
 * only way to consent is the visible Agree button, and back, home, tapping away or a timeout are
 * never consent. [consented] is true once, on the step that records the yes.
 */
export function disclosureStep(
  step: DisclosureStep,
  ev: DisclosureEvent,
  hasIntro = true,
): { step: DisclosureStep; consented: boolean } {
  if (ev === 'open') return { step: hasIntro ? 'intro' : 'disclosure', consented: false };
  if (step === 'intro') {
    if (ev === 'continue') return { step: 'disclosure', consented: false };
    return { step: 'closed', consented: false };
  }
  if (step === 'disclosure') {
    if (ev === 'agree') return { step: 'guide', consented: true };
    // Not now, back, home, dismiss, timeout: closed, no consent, nothing enabled.
    return { step: 'closed', consented: false };
  }
  // The guide after the yes only explains Android's switch; any way out of it just closes it.
  return { step: 'closed', consented: false };
}

/** Whether a stored consent still counts for the current disclosure text. */
export function hasConsent(c: ScreenConsent | undefined): boolean {
  return !!c && typeof c.at === 'number' && c.at > 0 && c.version === DISCLOSURE_VERSION;
}

/** What the settings page shows for the reading service. */
export type ServiceStatus =
  /** Not in this build (release builds until the Play declaration is filed), or not Android. */
  | 'unavailable'
  /** No consent yet (or the disclosure changed). */
  | 'off'
  /** Consented; Android's own switch is still off. */
  | 'waiting'
  /** Consented, switched on in Android, paused by the user. */
  | 'paused'
  /** Consented, switched on, reading. */
  | 'on'
  /** The phone blocks it (Advanced Protection, restricted settings). */
  | 'blocked';

export function serviceStatus(s: {
  built: boolean;
  consented: boolean;
  enabledInAndroid: boolean;
  pausedUntil: number;
  blocked?: boolean;
  now: number;
}): ServiceStatus {
  if (!s.built) return 'unavailable';
  if (!s.consented) return 'off';
  if (s.blocked && !s.enabledInAndroid) return 'blocked';
  if (!s.enabledInAndroid) return 'waiting';
  return s.pausedUntil > s.now ? 'paused' : 'on';
}

/** Whether screen text may be read right now (the service is on, not paused, user consented). */
export const mayRead = (st: ServiceStatus) => st === 'on';

/** The indicator the phone shows while the service is on. */
export const INDICATOR_ON = 'Sidekick can read the screen when you ask';
export const PAUSE_CHOICES_MIN = [15, 60, 480] as const;

/** Paused until: [minutes] from [now]; 0 minutes resumes. */
export const pausedUntil = (now: number, minutes: number) =>
  minutes > 0 ? now + minutes * 60_000 : 0;

// --- Excluded apps ---

/**
 * Apps never read, whatever the user chose: Sidekick itself (it would read its own answers back
 * into itself), the lock screen and the system's own security screens.
 */
export const ALWAYS_EXCLUDED = [
  'app.ondevice.sidekick',
  'com.android.systemui',
  'com.android.settings',
  'com.android.permissioncontroller',
  'com.google.android.permissioncontroller',
  'com.android.packageinstaller',
  'com.google.android.packageinstaller',
] as const;

/**
 * Where the list starts: password managers, authenticator apps, banks and payment, health. The
 * user can remove any of these or add more (a trailing * matches every package that starts so).
 * Package names are matched, not app names; the list is a starting point, not a promise that
 * every bank or health app is on it.
 */
export const DEFAULT_EXCLUDED: readonly string[] = [
  // Password managers and authenticators
  'com.x8bit.bitwarden',
  'com.bitwarden*',
  'com.lastpass.lpandroid',
  'com.agilebits.onepassword',
  'com.onepassword*',
  'proton.android.pass',
  'com.dashlane',
  'com.callpod.android_apps.keeper',
  'com.keepassdroid',
  'keepass2android*',
  'org.keepassxc*',
  'io.enpass.app',
  'com.nordpass*',
  'com.google.android.apps.authenticator2',
  'com.azure.authenticator',
  'com.authy.authy',
  'com.google.android.gms.auth*',
  // Banks and payments
  'com.google.android.apps.walletnfcrel',
  'com.google.android.apps.nbu.paisa.user',
  'com.paypal*',
  'com.venmo',
  'com.squareup.cash',
  'com.revolut*',
  'com.monzo*',
  'com.starlingbank*',
  'com.chase*',
  'com.wf.wellsfargomobile',
  'com.bankofamerica*',
  'com.barclays*',
  'uk.co.hsbc*',
  'com.lloydsbank*',
  'com.natwest*',
  'com.santander*',
  'com.coinbase*',
  'com.binance*',
  'com.wise*',
  'com.transferwise*',
  // Health
  'com.google.android.apps.healthdata',
  'com.google.android.apps.fitness',
  'com.fitbit*',
  'com.garmin*',
  'uk.nhs*',
];

/** Whether [pkg] matches an entry: exact, or by prefix when the entry ends with a star. */
export function matchesPackage(pkg: string, entry: string): boolean {
  const e = entry.trim().toLowerCase();
  const p = pkg.trim().toLowerCase();
  if (!e || !p) return false;
  return e.endsWith('*') ? p.startsWith(e.slice(0, -1)) : p === e;
}

/** Whether the screen of [pkg] is never read. */
export function isExcluded(pkg: string, userList: readonly string[]): boolean {
  if (!pkg) return true;
  if (ALWAYS_EXCLUDED.some((e) => matchesPackage(pkg, e))) return true;
  return userList.some((e) => matchesPackage(pkg, e));
}

/**
 * A package name as the user typed or picked it: lower case, no spaces, only what a package name
 * can hold (and a trailing star). Null when it is not one.
 */
export function cleanExclusion(raw: string): string | null {
  const t = raw.trim().toLowerCase();
  return /^[a-z][a-z0-9_]*(\.[a-z0-9_]+)*\*?$/.test(t) && t.length <= 200 ? t : null;
}

/** The list with [entry] added once (kept in the order the user made it). */
export function addExclusion(list: readonly string[], raw: string): string[] {
  const e = cleanExclusion(raw);
  if (!e || list.includes(e)) return [...list];
  return [...list, e];
}

export const removeExclusion = (list: readonly string[], entry: string): string[] =>
  list.filter((x) => x !== entry);

// --- What may be kept of a screen ---

/** Never the longer text of a screen than this goes anywhere (a prompt, a memory). */
export const SCREEN_CHARS_MAX = 6000;

const OTP_WORDS =
  /\b(code|otp|passcode|password|pin|verification|verify|2fa|one[- ]time|cvv|cvc)\b/i;
const CARD_NUMBER = /\b(?:\d[ -]?){13,19}\b/;
const IBAN = /\b[A-Z]{2}\d{2}[ ]?(?:[A-Z0-9]{4}[ ]?){2,7}[A-Z0-9]{1,4}\b/;

/** A screen line this short with one code-shaped group of this many digits loses the group. */
const SCREEN_CODE_LINE_CHARS = 80;
const SCREEN_CODE_DIGITS = 6;

/** Luhn check for card-like digit runs. */
export function luhn(digits: string): boolean {
  const d = digits.replace(/\D/g, '');
  if (d.length < 13 || d.length > 19) return false;
  let sum = 0;
  for (let i = 0; i < d.length; i++) {
    let n = Number(d[d.length - 1 - i]);
    if (i % 2 === 1) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
  }
  return sum % 10 === 0;
}

/**
 * Lines of a screen that are not kept in a memory: one-time codes and PINs, card numbers and bank
 * account numbers. (They are still there for the question asked in the moment: the user is looking
 * at them.) Everything else on the screen stays.
 */
export function isSecretLine(line: string): boolean {
  if (OTP_WORDS.test(line) && /\d{4,8}/.test(line)) return true;
  const card = CARD_NUMBER.exec(line)?.[0];
  if (card && luhn(card)) return true;
  return IBAN.test(line);
}

/** The screen's lines, tidied, without lines a memory must not keep, capped. */
export function screenForMemory(text: string, max = SCREEN_CHARS_MAX): string {
  const out: string[] = [];
  let n = 0;
  for (const raw of text.split('\n')) {
    const said = raw.replace(/\s+/g, ' ').trim();
    if (!said || isSecretLine(said)) continue;
    // In any language: a short line with one group of six digits or more shaped like a code is
    // kept without that group (code-shape.ts); the English words above drop such a line whole.
    const line = withoutCode(said, SCREEN_CODE_DIGITS, SCREEN_CODE_LINE_CHARS);
    if (out.at(-1) === line) continue;
    if (n + line.length + 1 > max) break;
    out.push(line);
    n += line.length + 1;
  }
  return out.join('\n');
}
