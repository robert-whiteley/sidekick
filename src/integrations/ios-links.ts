/**
 * What the iPhone does for directions, rides, searches, "open <app>" and calls: it hands a link to
 * the system, which opens the other app. Nothing here sends anything; the user finishes there
 * (taps Start, picks the car, confirms the call). Links are in ios-links-logic.ts.
 */
import { Linking } from 'react-native';

import { declinedReply } from '@/engine/declined-reply';
import { mayGoOut } from '@/engine/outward-gate';
import { mayAsk, mayFind, stoppedReply } from '@/engine/query-check';

import { isOn } from './prefs';
import type { PlannedAction } from './types';
import type { Extra, RideApp } from './extras-logic';
import {
  appleDirections,
  callUrl,
  IOS_RIDES,
  iosSearch,
  matchIosApp,
  rideUrl,
  type TravelMode,
  WEB_ONLY,
} from './ios-links-logic';

/** The system calls, replaceable in tests. */
export type Opener = {
  open(url: string): Promise<boolean>;
  canOpen(url: string): Promise<boolean>;
};

export const systemOpener: Opener = {
  open: (url) =>
    Linking.openURL(url).then(
      () => true,
      () => false,
    ),
  canOpen: (url) => Linking.canOpenURL(url).catch(() => false),
};

const did = (ok: boolean, yes: string, no: string): PlannedAction => ({
  kind: 'reply',
  text: ok ? yes : no,
  done: ok,
});
const reply = (text: string): PlannedAction => ({ kind: 'reply', text });
const off = (what: string, where: string) =>
  did(false, '', `${what} is off in Settings → Connections → ${where}.`);

/** Directions: Apple Maps, always there. Google Maps and Waze are asked for by name ("with Waze"). */
export async function iosNavigate(
  destination: string,
  mode: TravelMode,
  o: Opener = systemOpener,
): Promise<PlannedAction> {
  if (!isOn('maps', 'navigate')) return off('Directions', 'Maps and directions');
  if (!destination.trim()) return reply('Where to?');
  const ok = await o.open(appleDirections(destination.trim(), mode));
  return did(
    ok,
    `Opening directions to ${destination.trim()} in Maps. Tap Start there.`,
    'I couldn’t open Maps.',
  );
}

export async function iosOpenApp(name: string, o: Opener = systemOpener): Promise<PlannedAction> {
  if (!isOn('phone', 'apps')) return off('Opening apps', 'Phone controls');
  const app = matchIosApp(name);
  if (!app)
    return reply(
      `I don’t have a link for ${name}: an iPhone doesn’t let apps see what is installed. A shortcut of yours that opens it can be run by name.`,
    );
  const ok = await o.open(app.url);
  return did(ok, `Opening ${app.name}.`, `I couldn’t open ${app.name}. It may not be installed.`);
}

export async function iosExtra(
  e: Extract<Extra, { type: 'ride' | 'search' }>,
  locale: string,
  online: () => Promise<boolean>,
  o: Opener = systemOpener,
): Promise<PlannedAction> {
  if (e.type === 'ride') {
    if (e.destination && !(await mayFind(e.destination))) return reply(stoppedReply(e.destination));
    return iosRide(e.app, e.destination, o);
  }
  if (!isOn('appLinks', 'search')) return off('Searching in other apps', 'Other apps');
  if (!mayGoOut(e.query)) return reply(declinedReply(e.query));
  const may = e.app === 'maps' || e.app === 'waze' ? mayFind : mayAsk;
  if (!(await may(e.query))) return reply(stoppedReply(e.query));
  const link = iosSearch(e.app, e.query, locale);
  if (!link) return reply('The Play Store is an Android app. On iPhone, search the App Store.');
  // A search that opens a web page waits for the user's tap while Sidekick is offline.
  if (WEB_ONLY.includes(e.app) && !(await online()))
    return {
      kind: 'reply',
      text: `Sidekick is offline, so I didn't open your browser. Tap below to search the web for ${e.query}.`,
      browserQuery: e.query,
    };
  const ok = await o.open(link.url);
  return did(
    ok,
    e.app === 'waze'
      ? `Opening Waze to ${e.query}.`
      : e.app === 'web' || e.app === 'google'
        ? `Searching ${link.name} for ${e.query} in your browser.`
        : `Searching ${link.name} for ${e.query}.`,
    `I couldn’t open ${link.name}.`,
  );
}

async function iosRide(
  app: RideApp | null,
  destination: string | null,
  o: Opener,
): Promise<PlannedAction> {
  if (!isOn('appLinks', 'rides')) return off('Rides', 'Other apps');
  let pick: 'uber' | 'lyft' | null = null;
  if (app) {
    if (!IOS_RIDES[app])
      return reply(
        `${app === 'bolt' ? 'Bolt' : 'FREENOW'} has no link an iPhone app can use, so I can’t open it for you. Uber or Lyft work.`,
      );
    pick = app as 'uber' | 'lyft';
  } else {
    for (const a of ['uber', 'lyft'] as const)
      if (!pick && (await o.canOpen(`${IOS_RIDES[a]!.scheme}://`))) pick = a;
  }
  if (!pick) return reply('No ride app (Uber, Lyft) is installed.');
  const name = IOS_RIDES[pick]!.name;
  // Uber's link would open a web page when the app is missing: only with the app installed.
  if (!(await o.canOpen(`${IOS_RIDES[pick]!.scheme}://`))) return reply(`${name} isn’t installed.`);
  const ok = await o.open(rideUrl(pick, destination));
  if (!ok) return did(false, '', `I couldn’t open ${name}.`);
  if (pick === 'uber')
    return did(
      true,
      destination
        ? `Opening Uber to ${destination}. Pick the car and confirm there.`
        : 'Opening Uber. Pick where to and confirm there.',
      '',
    );
  return did(
    true,
    `Opening Lyft.${destination ? ` Enter “${destination}” as the destination there.` : ''}`,
    '',
  );
}

/** A phone or FaceTime call to a number: the system shows its own "Call?" sheet and the user confirms. */
export async function iosCall(
  number: string,
  via: 'phone' | 'facetime' | 'facetime-audio' = 'phone',
  o: Opener = systemOpener,
): Promise<boolean> {
  const url = callUrl(number, via);
  return !!url && o.open(url);
}
