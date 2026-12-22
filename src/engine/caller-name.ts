/**
 * "Say who's calling" (setting say_who_is_calling, Android only, off by default): the native
 * notification listener (CallAnnounce.kt) says the caller's name from the phone app's
 * incoming-call notification, even with Sidekick closed. This side only tells it whether it is
 * on and the words to say, in the app's language; the native side keeps them, so a call is
 * named after a restart without the app being opened. Nothing about a call reaches JS.
 */
import { Platform } from 'react-native';

import { currentLanguage, t, tx } from '@/i18n';
import { integrationsNative } from '@/integrations/native';
import { getSettings, onSettingsChange } from './settings';

/** What the native side is told: on or off, the line with {name}, the line for no name, the language. */
export function callerNameConfig(
  on: boolean,
  lang: string,
  tr: (s: string) => string,
): [boolean, string, string, string] {
  return [on, tr(tx('Call from {name}')), tr(tx('Someone is calling')), lang];
}

let last = '';

/** Tells the native side the setting and its words (again when either changed). */
export function pushCallerName() {
  if (Platform.OS !== 'android') return;
  const native = integrationsNative();
  if (!native?.callerNameConfigure) return;
  const c = callerNameConfig(getSettings().sayCaller ?? false, currentLanguage(), (s) => t(s));
  const key = JSON.stringify(c);
  if (key === last) return;
  last = key;
  native.callerNameConfigure(...c);
}

let watching = false;

/** At start: push once, and again when the setting or the app's language changes. */
export function startCallerName() {
  pushCallerName();
  if (watching) return;
  watching = true;
  onSettingsChange(() => pushCallerName());
}
