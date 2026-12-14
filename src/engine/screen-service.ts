/**
 * The phone side of "Read the screen text": status, the user's yes (only from the disclosure
 * screens), pushing the choices to the service, and one on-demand read. Android only; everywhere
 * else, and in store builds that leave the service out, the feature is 'unavailable' and the app
 * falls back to the assist path. Rules: screen-service-logic.ts. Tests: __tests__/screen-service-test.ts.
 *
 * Nothing here lets a model, a routine or a voice command give the consent or switch the service
 * on: the consent setters are called only by the disclosure's Agree button (ScreenDisclosure.tsx).
 */
import { Platform } from 'react-native';

import SidekickNative from '../../modules/sidekick-native';
import { getSettings, onSettingsChange, updateSettings } from './settings';
import { errorLabel } from './log';
import type { ScreenGrab } from './entry-points';
import {
  type ConsentKind,
  DISCLOSURE_VERSION,
  hasConsent,
  mayRead,
  serviceStatus,
  type ServiceStatus,
} from './screen-service-logic';
import { tidyScreenText } from './screen-read';

const native = () => (Platform.OS === 'android' ? SidekickNative : null);

/** Whether this build has the service at all (false on iPhone and in store builds before the declaration). */
export function screenServiceBuilt(): boolean {
  try {
    return native()?.screenServiceBuilt?.() === true;
  } catch {
    return false;
  }
}

export type ScreenServiceView = {
  status: ServiceStatus;
  /** Epoch ms the pause ends (0: not paused). */
  pausedUntil: number;
  memory: boolean;
};

export function screenServiceView(now = Date.now()): ScreenServiceView {
  const s = getSettings();
  const built = screenServiceBuilt();
  let st: { enabled: boolean; connected: boolean; blocked: boolean; pausedUntil: number } = {
    enabled: false,
    connected: false,
    blocked: false,
    pausedUntil: 0,
  };
  try {
    if (built) st = native()?.screenServiceState?.() ?? st;
  } catch (e) {
    console.log(`[screen] state failed: ${errorLabel(e)}`);
  }
  return {
    status: serviceStatus({
      built,
      consented: hasConsent(s.screenConsent),
      enabledInAndroid: st.enabled && st.connected,
      pausedUntil: st.pausedUntil,
      blocked: st.blocked,
      now,
    }),
    pausedUntil: st.pausedUntil,
    memory: s.screenMemory && hasConsent(s.screenMemoryConsent),
  };
}

/** Sync, cheap: whether a spoken or typed "what's on my screen" can be answered by the service now. */
export const screenServiceReady = (): boolean => mayRead(screenServiceView().status);

/** Hands the user's choices to the service (it re-reads them at once). */
export function pushScreenConfig() {
  const n = native();
  if (!n?.screenSetConfig || !screenServiceBuilt()) return;
  const s = getSettings();
  const consent = hasConsent(s.screenConsent);
  try {
    n.screenSetConfig(
      consent,
      consent && s.screenMemory && hasConsent(s.screenMemoryConsent),
      n.screenServiceState?.().pausedUntil ?? 0,
      JSON.stringify(s.screenExcluded),
    );
  } catch (e) {
    console.log(`[screen] config failed: ${errorLabel(e)}`);
  }
}

/** Keeps the service's copy of the choices current for as long as the app runs. Returns the stop. */
export function startScreenService(): () => void {
  if (!screenServiceBuilt()) return () => {};
  pushScreenConfig();
  return onSettingsChange(() => pushScreenConfig());
}

/**
 * The user's yes. Called only by the disclosure's Agree button, once, with that screen's own
 * kind. 'memory' needs the first yes already given.
 */
export function recordConsent(kind: ConsentKind, now = Date.now()) {
  const c = { at: now, version: DISCLOSURE_VERSION };
  if (kind === 'screen') updateSettings({ screenConsent: c });
  else if (hasConsent(getSettings().screenConsent))
    updateSettings({ screenMemoryConsent: c, screenMemory: true });
  pushScreenConfig();
}

/** Withdraws a yes. Without the first one nothing is read; without the second nothing is kept. */
export function withdrawConsent(kind: ConsentKind) {
  if (kind === 'screen')
    updateSettings({ screenConsent: null, screenMemoryConsent: null, screenMemory: false });
  else updateSettings({ screenMemoryConsent: null, screenMemory: false });
  pushScreenConfig();
}

/** Pauses all reading for [minutes] (0 resumes). The service and its indicator follow. */
export function pauseScreenReading(minutes: number, now = Date.now()) {
  const until = minutes > 0 ? now + minutes * 60_000 : 0;
  try {
    native()?.screenPause?.(until);
  } catch (e) {
    console.log(`[screen] pause failed: ${errorLabel(e)}`);
  }
}

export function openAndroidAccessibility() {
  native()?.screenOpenAndroidSettings?.();
}

export type ScreenRead =
  | { ok: true; grab: ScreenGrab; pkg: string | null }
  | { ok: false; why: 'unavailable' | 'excluded' | 'paused' | 'empty' | 'locked' | 'off' };

/** One on-demand read of the app in front, as a screen grab (no screenshot). */
export async function readScreenNow(now = Date.now()): Promise<ScreenRead> {
  const n = native();
  if (!n?.screenRead || !screenServiceReady()) return { ok: false, why: 'unavailable' };
  try {
    const o = JSON.parse(await n.screenRead()) as {
      text?: string;
      status?: string;
      pkg?: string | null;
    };
    const status = o.status ?? 'empty';
    if (status !== 'ok')
      return {
        ok: false,
        why: ['excluded', 'paused', 'locked', 'off'].includes(status)
          ? (status as 'excluded')
          : 'empty',
      };
    const text = tidyScreenText(o.text ?? '');
    if (!text) return { ok: false, why: 'empty' };
    return { ok: true, grab: { shot: null, text, at: now, fromService: true }, pkg: o.pkg ?? null };
  } catch (e) {
    console.log(`[screen] read failed: ${errorLabel(e)}`);
    return { ok: false, why: 'empty' };
  }
}

/** What to say when there is no screen to read, by reason (also the hint to the assist path). */
export function noScreenWords(why: Exclude<ScreenRead, { ok: true }>['why']): string {
  switch (why) {
    case 'excluded':
      return 'That app is on your excluded list, so Sidekick did not read it.';
    case 'paused':
      return 'Screen reading is paused. Resume it from the notification or in Settings.';
    case 'locked':
      return 'The phone is locked, so there is nothing to read.';
    case 'empty':
      return "I can't find any words on this screen. Some apps hide their text from everything but screen readers.";
    default:
      return 'There is no screen to read. Turn on Read the screen text in Settings, or open Sidekick over the app with the assistant gesture.';
  }
}
