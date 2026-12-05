/**
 * "Is my app up to date?": whether the store has a newer version of Sidekick. Asked only when the
 * user asks (the help tool), and kept for six hours. Android: the Play Store app on the phone
 * answers (Play's in-app update API, StoreUpdate.kt). iPhone: Apple's public lookup for the
 * app's bundle id. The request carries the app's bundle id and nothing of the user's: no
 * cookies, no identifiers, no referrer, and the app's short User-Agent (Apple sees the phone's
 * IP address, as with any web request). Never throws.
 */
import * as Application from 'expo-application';
import { Platform } from 'react-native';

import SidekickNative from '../../modules/sidekick-native';
import { compareVersions } from '@/content/whats-new';
import { USER_AGENT } from '@/web/lookup-logic';
import type { StoreState } from './app-status-logic';

const KEEP_MS = 6 * 60 * 60_000;
const TIMEOUT_MS = 6000;
const PLAY = 'com.android.vending';

let kept: { at: number; state: StoreState } | null = null;

/** Apple's lookup reply → the store's version of the app, or null when it lists none. Pure. */
export function appStoreVersion(json: unknown): string | null {
  const r = (json as { results?: { version?: unknown }[] } | null)?.results;
  const v = Array.isArray(r) ? r[0]?.version : null;
  return typeof v === 'string' && /^\d+(\.\d+)*$/.test(v) ? v : null;
}

/** What the App Store's version means for the installed one. Pure. */
export function appStoreState(store: string | null, installed: string | null): StoreState {
  if (!store) return { state: 'unknown', why: 'the App Store does not list Sidekick there' };
  if (!installed) return { state: 'unknown', why: 'the installed version could not be read' };
  return compareVersions(store, installed) > 0
    ? { state: 'newer', version: store }
    : { state: 'current' };
}

async function askAppStore(): Promise<StoreState> {
  const id = Application.applicationId;
  if (!id) return { state: 'unknown', why: 'the app’s id could not be read' };
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`https://itunes.apple.com/lookup?bundleId=${encodeURIComponent(id)}`, {
      headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
      signal: stop.signal,
    });
    if (!res.ok) return { state: 'unknown', why: 'the App Store did not answer' };
    return appStoreState(appStoreVersion(await res.json()), Application.nativeApplicationVersion);
  } catch {
    return { state: 'unknown', why: 'no internet connection, or the App Store did not answer' };
  } finally {
    clearTimeout(timer);
  }
}

async function askPlay(): Promise<StoreState> {
  if (!SidekickNative.storeUpdate || !SidekickNative.appStatus)
    return { state: 'unknown', why: 'this build cannot ask Google Play' };
  const from = SidekickNative.appStatus().installer;
  if (from !== PLAY)
    return { state: 'unknown', why: 'this copy was not installed from Google Play' };
  const r = await SidekickNative.storeUpdate();
  if (r.state === 'newer') return { state: 'newer' };
  if (r.state === 'current') return { state: 'current' };
  return { state: 'unknown', why: r.why ?? 'Google Play did not answer' };
}

export async function storeState(now = Date.now()): Promise<StoreState> {
  if (kept && now - kept.at < KEEP_MS && kept.state.state !== 'unknown') return kept.state;
  let state: StoreState;
  try {
    state = await (Platform.OS === 'ios' ? askAppStore() : askPlay());
  } catch {
    state = { state: 'unknown', why: 'the store did not answer' };
  }
  kept = { at: now, state };
  console.log(`[store-update] ${state.state}`);
  return state;
}
