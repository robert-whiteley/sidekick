/**
 * Optional Google sign-in, shared by three switches, each asking only for its own scope when it
 * is first turned on (incremental authorization; ADR 0008):
 * - email: gmail.send (send approved emails; never read mail)
 * - googleTasks: tasks (two-way sync of Sidekick to-dos with Google Tasks)
 * - driveBackup: drive.file (only files Sidekick itself creates: the backup export)
 * All inactive until the owner's OAuth client id is in app.json `expo.extra.google.androidClientId`.
 */
import Constants from 'expo-constants';
import { errorLabel, logWord } from '@/engine/log';
import { type Fetch, type PrivateInit, signedInFetch } from '@/web/net';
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

export function googleConfigured(extra: unknown = Constants.expoConfig?.extra): boolean {
  const e = extra as
    { google?: { androidClientId?: unknown }; gmail?: { androidClientId?: unknown } } | undefined;
  const id = e?.google?.androidClientId ?? e?.gmail?.androidClientId;
  return typeof id === 'string' && id.trim().length > 0;
}

export function googleAvailable(): boolean {
  return googleConfigured() && !!integrationsNative();
}

/** An access token for one scope; the first time, Google's consent screen for just that scope. */
export async function googleToken(feature: GoogleFeature): Promise<string> {
  const native = integrationsNative();
  if (!native || !googleConfigured()) throw new Error('Google sign-in is not set up on this phone');
  return native.googleAuthorize([SCOPES[feature]]);
}

export async function clearGoogleToken(token: string) {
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
  if (!integrationsNative()) return 'Google sign-in is not available on this phone.';
  if (!googleConfigured()) return 'Google sign-in is not set up in this build.';
  if (code === '10')
    return 'Google does not recognise this build of Sidekick (its app name and signing key are not registered for Google sign-in), so it cannot connect. Builds from the store can.';
  if (code === '12501' || code === '16' || /cancel/i.test(text))
    return 'Google sign-in was cancelled, so it stays off.';
  if (code === '7' || code === '8')
    return 'Google could not be reached. Check the internet and try again.';
  if (/E_NO_ACTIVITY|Open Sidekick/.test(text)) return 'Open Sidekick on screen, then try again.';
  return code
    ? `Google sign-in failed (error ${code}), so it stays off.`
    : 'Google sign-in failed, so it stays off.';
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
