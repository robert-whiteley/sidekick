/**
 * Optional Google sign-in, shared by three switches, each asking only for its own scope when it
 * is first turned on (incremental authorization; ADR 0008):
 * - email: gmail.send (send approved emails; never read mail)
 * - googleTasks: tasks (two-way sync of Sidekick to-dos with Google Tasks)
 * - driveBackup: drive.file (only files Sidekick itself creates: the backup export)
 * Android: Google Play services' Authorization API (GoogleAuth.kt), active once the owner's
 * Android OAuth client exists (`expo.extra.google.androidClientId` in app.json).
 * iPhone: Google's OAuth for installed apps with PKCE in Apple's sign-in sheet
 * (google-oauth-logic.ts, GoogleSignIn.swift), active once `expo.extra.google.iosClientId` is
 * filled in. The refresh token is kept in the phone's keychain (expo-secure-store), one per scope.
 * Client ids are public, not secrets. Every request goes to Google's own hosts.
 * Owner's setup: docs/OWNER-GOOGLE-SIGNIN.md.
 */
import { t } from '@/i18n';
import Constants from 'expo-constants';
import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';
import { errorLabel, logWord } from '@/engine/log';
import { type Fetch, type PrivateInit, privateFetch, signedInFetch } from '@/web/net';
import {
  authUrl,
  base64url,
  codeBody,
  parseRedirect,
  parseTokens,
  redirectScheme,
  refreshBody,
  REVOKE_URL,
  toBase64url,
  TOKEN_URL,
  validClientId,
} from './google-oauth-logic';
import { integrationsNative } from './native';
import { setSwitch } from './prefs';

export const SCOPES = {
  gmail: 'https://www.googleapis.com/auth/gmail.send',
  tasks: 'https://www.googleapis.com/auth/tasks',
  drive: 'https://www.googleapis.com/auth/drive.file',
} as const;

export type GoogleFeature = keyof typeof SCOPES;

/** Which registry switch each scope belongs to. */
export const FEATURE_SWITCH: Record<GoogleFeature, [string, string]> = {
  gmail: ['email', 'send'],
  tasks: ['googleTasks', 'sync'],
  drive: ['driveBackup', 'backup'],
};

type GoogleExtra = {
  google?: { androidClientId?: unknown; iosClientId?: unknown };
  gmail?: { androidClientId?: unknown };
};

/** The iPhone OAuth client id from app.json, or null while the owner has not made one. */
export function iosClientId(extra: unknown = Constants.expoConfig?.extra): string | null {
  const id = (extra as GoogleExtra | undefined)?.google?.iosClientId;
  return validClientId(id) ? id.trim() : null;
}

/** Whether this platform's OAuth client is in app.json (the client ids are public config). */
export function googleConfigured(
  extra: unknown = Constants.expoConfig?.extra,
  platform: string = Platform.OS,
): boolean {
  if (platform === 'ios') return iosClientId(extra) !== null;
  const e = extra as GoogleExtra | undefined;
  const id = e?.google?.androidClientId ?? e?.gmail?.androidClientId;
  return typeof id === 'string' && id.trim().length > 0;
}

type IosAuth = { googleAuthSession?(url: string, scheme: string): Promise<string> };
const iosAuth = (): IosAuth | null =>
  Platform.OS === 'ios' ? requireOptionalNativeModule<IosAuth>('SidekickNative') : null;

/** Signing in can happen on this phone: the client is set up and the native side is there. */
export function googleAvailable(): boolean {
  if (!googleConfigured()) return false;
  return Platform.OS === 'ios'
    ? !!iosDeps || !!iosAuth()?.googleAuthSession
    : !!integrationsNative();
}

// ---------------------------------------------------------------- iPhone: OAuth with PKCE

type Secure = {
  getItemAsync(k: string): Promise<string | null>;
  setItemAsync(k: string, v: string): Promise<void>;
  deleteItemAsync(k: string): Promise<void>;
};
type IosDeps = {
  secure: Secure;
  session: (url: string, scheme: string) => Promise<string>;
  random: (n: number) => Uint8Array;
  sha256b64: (text: string) => Promise<string>;
  fetch?: Fetch;
  now: () => number;
};
let iosDeps: IosDeps | null = null;

function deps(): IosDeps {
  if (iosDeps) return iosDeps;
  // Loaded on use: logic tests and Android never load them.
  /* eslint-disable @typescript-eslint/no-require-imports */
  const secure = require('expo-secure-store') as Secure;
  const Crypto = require('expo-crypto') as typeof import('expo-crypto');
  /* eslint-enable @typescript-eslint/no-require-imports */
  return {
    secure,
    session: (url, scheme) => {
      const n = iosAuth();
      if (!n?.googleAuthSession) throw new Error('Google sign-in is not available on this phone');
      return n.googleAuthSession(url, scheme);
    },
    random: (n) => Crypto.getRandomBytes(n),
    sha256b64: (text) =>
      Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, text, {
        encoding: Crypto.CryptoEncoding.BASE64,
      }),
    now: () => Date.now(),
  };
}

/** Tests: a fake keychain, sign-in sheet, randomness and Google. null puts the phone's back. */
export function setGoogleIosDeps(d: IosDeps | null) {
  iosDeps = d;
  cached.clear();
}

// gitleaks:allow (keychain key names, not secrets)
const refreshKey = (feature: GoogleFeature) => `google.refresh.${feature}`;
const cached = new Map<GoogleFeature, { access: string; expiresAt: number }>();

async function tokenRequest(body: string, d: IosDeps): Promise<ReturnType<typeof parseTokens>> {
  let res: Response;
  try {
    res = await privateFetch(
      TOKEN_URL,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body,
      },
      d.fetch,
    );
  } catch {
    // The same words as Android's network failure, so googleProblem says it plainly.
    throw new Error('status 7: Google could not be reached');
  }
  const json = (await res.json().catch(() => null)) as { error?: unknown } | null;
  if (!res.ok) {
    const what = typeof json?.error === 'string' ? json.error : `HTTP ${res.status}`;
    throw Object.assign(new Error(`Google refused the sign-in: ${what}`), { google: what });
  }
  return parseTokens(json, d.now());
}

/** A fresh access token for one scope on iPhone; Google's page the first time. */
async function iosToken(feature: GoogleFeature): Promise<string> {
  const clientId = iosClientId();
  if (!clientId) throw new Error('Google sign-in is not set up on this phone');
  const d = deps();
  const hit = cached.get(feature);
  if (hit && hit.expiresAt > d.now()) return hit.access;
  const saved = await d.secure.getItemAsync(refreshKey(feature));
  if (saved) {
    try {
      const tk = await tokenRequest(refreshBody(clientId, saved), d);
      if (tk) {
        if (tk.refresh) await d.secure.setItemAsync(refreshKey(feature), tk.refresh);
        cached.set(feature, { access: tk.access, expiresAt: tk.expiresAt });
        return tk.access;
      }
    } catch (e) {
      // Revoked or expired: sign in again below. Offline: say so.
      if ((e as { google?: string }).google !== 'invalid_grant') throw e;
      await d.secure.deleteItemAsync(refreshKey(feature));
    }
  }
  const verifier = base64url(d.random(32));
  const state = base64url(d.random(16));
  const challenge = toBase64url(await d.sha256b64(verifier));
  const back = await d.session(
    authUrl({ clientId, scope: SCOPES[feature], state, challenge }),
    redirectScheme(clientId),
  );
  if (!back) throw new Error('status 12501: Google sign-in was cancelled');
  const r = parseRedirect(back, clientId, state);
  if ('error' in r)
    throw new Error(
      r.error === 'access_denied'
        ? 'status 12501: Google sign-in was cancelled'
        : `Google refused the sign-in: ${r.error}`,
    );
  const tk = await tokenRequest(codeBody(clientId, r.code, verifier), d);
  if (!tk) throw new Error('Google sent no token');
  if (!tk.scopes.includes(SCOPES[feature]))
    throw new Error('status 12501: Google sign-in was cancelled (the access was not ticked)');
  if (tk.refresh) await d.secure.setItemAsync(refreshKey(feature), tk.refresh);
  cached.set(feature, { access: tk.access, expiresAt: tk.expiresAt });
  return tk.access;
}

/**
 * A switch for a Google feature turned off: on iPhone the saved sign-in for that scope is revoked
 * at Google and deleted from the keychain (Android's Authorization API keeps no token of ours).
 */
export async function forgetGoogle(feature: GoogleFeature): Promise<void> {
  if (Platform.OS !== 'ios' && !iosDeps) return;
  cached.delete(feature);
  let d: IosDeps;
  try {
    d = deps();
  } catch {
    return;
  }
  const saved = await d.secure.getItemAsync(refreshKey(feature)).catch(() => null);
  if (!saved) return;
  await d.secure.deleteItemAsync(refreshKey(feature)).catch(() => {});
  await privateFetch(
    REVOKE_URL,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `token=${encodeURIComponent(saved)}`,
    },
    d.fetch,
  ).catch(() => {
    // Offline: the token is gone from the phone; Google drops unused ones in time, and
    // myaccount.google.com/permissions removes it at once.
  });
}

/** An access token for one scope; the first time, Google's consent screen for just that scope. */
export async function googleToken(feature: GoogleFeature): Promise<string> {
  if (Platform.OS === 'ios') return iosToken(feature);
  const native = integrationsNative();
  if (!native || !googleConfigured()) throw new Error('Google sign-in is not set up on this phone');
  return native.googleAuthorize([SCOPES[feature]]);
}

export async function clearGoogleToken(token: string) {
  if (Platform.OS === 'ios') {
    for (const [f, c] of cached) if (c.access === token) cached.delete(f);
    return;
  }
  await integrationsNative()?.googleClearToken(token);
}

/**
 * Google's refusal in plain words for the person who turned the switch on. The phone's error
 * starts with "status N" (GoogleAuth.kt). 10 is Google not knowing this build: the app's package
 * name and signing key are not on the OAuth client (docs/store/oauth-verification.md).
 */
export function googleProblem(e: unknown): string {
  const text = e instanceof Error ? e.message : String(e);
  const code = /status (\d+)/.exec(text)?.[1];
  if (!googleAvailable() && googleConfigured())
    return t('Google sign-in is not available on this phone.');
  if (!googleConfigured()) return t('Google sign-in is not set up in this build.');
  if (code === '10')
    return t(
      'Google does not recognise this build of Sidekick (its app name and signing key are not registered for Google sign-in), so it cannot connect. Builds from the store can.',
    );
  if (code === '12501' || code === '16' || /cancel/i.test(text))
    return t('Google sign-in was cancelled, so it stays off.');
  if (code === '7' || code === '8')
    return t('Google could not be reached. Check the internet and try again.');
  if (/E_NO_ACTIVITY|Open Sidekick/.test(text))
    return t('Open Sidekick on screen, then try again.');
  return t('Google sign-in failed, so it stays off.');
}

export type GoogleConnect = { ok: true } | { ok: false; why: string };

/**
 * Settings switch turned on: ask Google for that one scope, then save the switch. When it can't
 * (not set up, declined, refused by Google) the switch stays off, the real error goes to the log
 * and `why` says what happened in plain words.
 */
export async function connectGoogleResult(feature: GoogleFeature): Promise<GoogleConnect> {
  try {
    await googleToken(feature);
  } catch (e) {
    console.log(`[google] ${logWord(feature)} sign-in failed: ${errorLabel(e)}`);
    return { ok: false, why: googleProblem(e) };
  }
  const [id, sw] = FEATURE_SWITCH[feature];
  setSwitch(id, sw, true);
  return { ok: true };
}

export async function connectGoogle(feature: GoogleFeature): Promise<boolean> {
  return (await connectGoogleResult(feature)).ok;
}

export class OfflineError extends Error {}

/**
 * A request with the user's Google token (net.ts signedInFetch: nothing else about the user or
 * the phone on it); retries once with a fresh token on 401. Offline → OfflineError.
 */
export async function googleFetch(
  feature: GoogleFeature,
  url: string,
  init: PrivateInit = {},
  fetchImpl?: Fetch,
): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    const token = await googleToken(feature);
    let res: Response;
    try {
      res = await signedInFetch(url, token, init, fetchImpl);
    } catch {
      throw new OfflineError('No internet');
    }
    if (res.status === 401 && attempt === 0) {
      await clearGoogleToken(token);
      continue;
    }
    return res;
  }
}
