/**
 * Plays and controls music, podcasts and video in other apps (media-apps-logic.ts has the apps).
 * - Android: the play-from-search hand-off to the named app (or the default player), else the
 *   app's search link; playback control through the media session (needs Notification access).
 * - iPhone: the app's search link (installed apps only: nothing opens in the browser by itself);
 *   with no app named, the music library on this iPhone (Apple's Music app, permission asked the
 *   first time) and, failing that, the Music app at a search. Control reaches only Apple's Music
 *   app: Spotify, YouTube and the rest can't be controlled by other apps on iPhone.
 */
import { Linking, Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';

import type { PlannedAction } from './types';
import { declinedReply } from '@/engine/declined-reply';
import { errorLabel } from '@/engine/log';
import { mayGoOut } from '@/engine/outward-gate';
import { integrationsNative, type MediaCommand } from './native';
import {
  cleanQuery,
  findMediaApp,
  focusFor,
  type MediaApp,
  playReply,
  searchUrl,
  seekSeconds,
} from './media-apps-logic';
import { type LaunchableApp, matchApp } from './phone-controls-logic';

/** iPhone: the Music app's library and player (ios/Music.swift), on the SidekickNative module. */
export type MusicNative = {
  /** 'ok' | 'denied' | 'restricted' | 'undetermined' */
  musicStatus?(): string;
  musicRequest?(): Promise<boolean>;
  /** Plays the best match in the music library; its "Title, Artist" or null when nothing matches. */
  musicPlay?(query: string): Promise<string | null>;
  /** 'play' | 'pause' | 'toggle' | 'next' | 'previous' | 'stop' | 'forward' | 'back' (+ seconds). */
  musicCommand?(cmd: string, seconds: number): boolean;
  /** JSON {title, artist, album, playing} of the Music app's current item, or null. */
  musicNow?(): string | null;
};

let music: MusicNative | null | undefined;
export function musicNative(): MusicNative | null {
  if (music === undefined)
    music =
      Platform.OS === 'ios' ? requireOptionalNativeModule<MusicNative>('SidekickNative') : null;
  return music;
}
/** Tests only. */
export function setMusicNative(m: MusicNative | null | undefined) {
  music = m;
}

const did = (ok: boolean, yes: string, no: string): PlannedAction => ({
  kind: 'reply',
  text: ok ? yes : no,
  done: ok,
});
const say = (text: string): PlannedAction => ({ kind: 'reply', text });

/** iPhone: whether the app can be opened (its scheme is in LSApplicationQueriesSchemes). */
async function iosInstalled(app: MediaApp): Promise<boolean> {
  if (app.scheme === 'built-in') return true;
  if (!app.scheme) return false;
  try {
    return await Linking.canOpenURL(`${app.scheme}://`);
  } catch {
    return false;
  }
}

async function openUrl(url: string): Promise<boolean> {
  try {
    await Linking.openURL(url);
    return true;
  } catch (e) {
    console.log(`[media] open failed: ${errorLabel(e)}`);
    return false;
  }
}

async function playOnIphone(
  query: string,
  app: MediaApp | null,
  named: string,
): Promise<PlannedAction> {
  if (app) {
    const url = searchUrl(app, query);
    if (!url)
      return say(`I can't search ${app.label} for you on iPhone. Open it and search there.`);
    if (!(await iosInstalled(app))) return say(`${app.label} isn't installed on this iPhone.`);
    return did(
      await openUrl(url),
      playReply('search', query, app.label),
      `I couldn't open ${app.label}.`,
    );
  }
  if (named) return say(`I don't know how to reach ${named} on iPhone.`);
  // No app named: the music library on this iPhone, then the Music app at a search.
  const m = musicNative();
  if (m?.musicPlay && m.musicStatus && m.musicRequest) {
    let st = m.musicStatus();
    if (st === 'undetermined' && (await m.musicRequest())) st = 'ok';
    if (st === 'ok') {
      const hit = await m.musicPlay(query).catch(() => null);
      if (hit) return did(true, playReply('library', hit, ''), '');
    }
  }
  const apple = findMediaApp('apple music');
  const url = apple && searchUrl(apple, query);
  if (!apple || !url) return say('No music app took the request.');
  return did(
    await openUrl(url),
    playReply('search', query, apple.label),
    'No music app took the request.',
  );
}

const installedCache: { at: number; list: LaunchableApp[] } = { at: 0, list: [] };
function installedApps(n: NonNullable<ReturnType<typeof integrationsNative>>): LaunchableApp[] {
  if (Date.now() - installedCache.at < 5 * 60_000) return installedCache.list;
  let list: LaunchableApp[] = [];
  try {
    list = JSON.parse(n.launchableApps?.() ?? '[]') as LaunchableApp[];
  } catch {
    list = [];
  }
  installedCache.at = Date.now();
  installedCache.list = list;
  return list;
}

async function playOnAndroid(
  n: NonNullable<ReturnType<typeof integrationsNative>>,
  query: string,
  app: MediaApp | null,
  named: string,
): Promise<PlannedAction> {
  if (!n.playFromSearch) return say("That isn't possible on this phone yet.");
  let pkg = app?.pkg ?? '';
  let label = app?.label ?? '';
  if (named && !app) {
    // An app the registry doesn't know: any installed app of that name.
    const a = n.launchableApps ? matchApp(named, installedApps(n)) : null;
    if (!a) return say(`I can't find ${named} on this phone.`);
    [pkg, label] = [a.pkg, a.label];
  } else if (app && !pkg) {
    return say(`${app.label} isn't available on Android.`);
  }
  if (pkg && !n.isInstalled(pkg)) return say(`${label} isn't installed.`);
  const focus = app ? focusFor(app.kind) : 'audio';
  // Apps that take play-from-search are asked first; the rest (and a refusal) get their search.
  if (!app || app.asks) {
    if (n.playFromSearch(query, pkg, focus))
      return did(true, playReply(pkg ? 'asked' : 'default', query, label), '');
  }
  const url = app ? searchUrl(app, query) : null;
  if (url && n.openLink?.(url, pkg)) return did(true, playReply('search', query, label), '');
  return did(
    false,
    '',
    label ? `${label} didn't take the request.` : 'No music app took the request.',
  );
}

/** "Play <query> on <app>": the whole hand-off, on whichever phone this is. */
export async function playMedia(rawQuery: string, appName: string | null): Promise<PlannedAction> {
  const query = cleanQuery(rawQuery);
  if (!query) return say('What should I play?');
  if (!mayGoOut(query)) return say(declinedReply(query));
  const named = (appName ?? '').trim();
  const app = named ? findMediaApp(named) : null;
  const n = integrationsNative();
  if (n) return playOnAndroid(n, query, app, named);
  if (Platform.OS === 'ios') return playOnIphone(query, app, named);
  return say("That isn't possible on this phone yet.");
}

const IPHONE_LIMIT =
  "iPhone only lets apps control Apple's Music app, not Spotify, YouTube or the others. Use Control Center or the app itself.";

type Now = {
  title?: string | null;
  artist?: string | null;
  album?: string | null;
  playing?: boolean;
};

async function musicReady(m: MusicNative): Promise<boolean> {
  let st = m.musicStatus?.() ?? 'denied';
  if (st === 'undetermined' && (await m.musicRequest?.())) st = 'ok';
  return st === 'ok';
}

/** Control of the Music app (the only player another app can control on iPhone). */
export async function iphoneMedia(cmd: MediaCommand, seconds?: number): Promise<PlannedAction> {
  const m = musicNative();
  if (!m?.musicCommand) return say(IPHONE_LIMIT);
  if (!(await musicReady(m)))
    return say(
      'Allow Sidekick to use your music in Settings → Sidekick → Media & Apple Music, then ask again.',
    );
  const secs = seekSeconds(seconds);
  const ok = m.musicCommand(cmd, secs);
  if (!ok) return did(false, '', `Nothing is playing in the Music app. ${IPHONE_LIMIT}`);
  if (cmd === 'forward' || cmd === 'back')
    return did(true, `Jumped ${cmd === 'back' ? 'back' : 'ahead'} ${secs} seconds.`, '');
  return did(true, 'Done.', '');
}

export async function iphoneNowPlaying(): Promise<PlannedAction> {
  const m = musicNative();
  if (!m?.musicNow) return say(IPHONE_LIMIT);
  if (!(await musicReady(m)))
    return say(
      'Allow Sidekick to use your music in Settings → Sidekick → Media & Apple Music, then ask again.',
    );
  let np: Now | null = null;
  try {
    np = JSON.parse(m.musicNow() ?? 'null') as Now | null;
  } catch {
    np = null;
  }
  if (!np?.title) return say(`Nothing is playing in the Music app. ${IPHONE_LIMIT}`);
  return say(
    `${np.playing ? 'Playing' : 'Paused'}: ${np.title}${np.artist ? ` by ${np.artist}` : ''}${np.album ? `, from ${np.album}` : ''} (Music).`,
  );
}
