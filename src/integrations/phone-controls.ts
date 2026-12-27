/**
 * Runs phone controls (phone-controls-logic.ts) for the model's tool calls (tools.ts). Each
 * control has its own switch in Settings → Connections → Phone controls.
 */
import { PermissionsAndroid, Platform } from 'react-native';

import SidekickNative from '../../modules/sidekick-native';
import type { PlannedAction } from './types';
import { iosOpenApp } from './ios-links';
import { needAccess } from '@/engine/access';
import { playMedia } from './media-apps';
import { askCameraTorch } from '@/engine/ask-camera';
import { integrationsNative } from './native';
import { isOn } from './prefs';
import {
  type Control,
  type LaunchableApp,
  IPHONE_WHERE,
  iphoneCannot,
  matchApp,
  nearestTimeout,
  PANEL_NAMES,
  PANEL_STATE,
  type PanelKind,
  stepBrightness,
  STREAM_NAMES,
  switchState,
  timeoutText,
} from './phone-controls-logic';
import { whileAsking } from '@/engine/permission-guard';
import { parseStatus } from './phone-status-logic';
import { cannotEndNote, endClock } from './setting-end';

type Native = NonNullable<ReturnType<typeof integrationsNative>>;

const reply = (text: string): PlannedAction => ({ kind: 'reply', text });
/** A control that acts at once: whether it was carried out (the record of what Sidekick did). */
const did = (ok: boolean, yes: string, no: string): PlannedAction => ({
  kind: 'reply',
  text: ok ? yes : no,
  done: ok,
});
const off = (what: string) =>
  did(false, '', `${what} is off in Settings → Connections → Phone controls.`);
const NOT_HERE = "That isn't possible on this phone yet.";

let apps: { at: number; list: LaunchableApp[] } | null = null;
const APPS_TTL_MS = 5 * 60_000;

function installedApps(native: Native): LaunchableApp[] {
  if (apps && Date.now() - apps.at < APPS_TTL_MS) return apps.list;
  let list: LaunchableApp[] = [];
  try {
    list = JSON.parse(native.launchableApps?.() ?? '[]') as LaunchableApp[];
  } catch {
    list = [];
  }
  apps = { at: Date.now(), list };
  return list;
}

/** The labels of the installed apps (none where the phone cannot list them). */
export function installedAppLabels(): string[] {
  const n = integrationsNative();
  return n?.launchableApps ? installedApps(n).map((a) => a.label) : [];
}

/** The phone is locked (screen off, hands-free): only lock-safe tools run (decide-logic.ts). */
export function phoneLocked(): boolean {
  return !!integrationsNative()?.isLocked?.();
}

export const UNLOCK_FIRST = 'Unlock your phone first, then ask me again.';

/** A switch's state now (phone-status), so the reply says what is true; null when unread. */
function panelState(n: Native, kind: PanelKind): boolean | null {
  const at = PANEL_STATE[kind];
  if (!at || !n.phoneStatus) return null;
  try {
    return switchState(parseStatus(n.phoneStatus(at.part))[at.key]);
  } catch {
    return null;
  }
}

const BLUETOOTH_CONNECT = 'android.permission.BLUETOOTH_CONNECT';

/**
 * iPhone: iOS gives apps the torch and the screen brightness. Everything else is the user's to
 * change, so the reply says where (and that a shortcut of their own can do it).
 */
function iphoneControl(c: Control): PlannedAction {
  switch (c.type) {
    case 'torch': {
      if (!isOn('phone', 'torch')) return off('Torch');
      const r = SidekickNative.iosTorch?.(c.on === null ? -1 : c.on ? 1 : 0) ?? -1;
      if (r < 0) return did(false, '', "This iPhone's torch isn't available right now.");
      return did(true, r === 1 ? 'Torch on.' : 'Torch off.', '');
    }
    case 'brightness': {
      if (!isOn('phone', 'brightness')) return off('Brightness');
      if (!SidekickNative.iosSetBrightness || !SidekickNative.iosBrightness)
        return did(false, '', NOT_HERE);
      if (c.percent === 'auto')
        return reply(
          iphoneCannot(
            'automatic brightness',
            'Settings → Accessibility → Display & Text Size → Auto-Brightness',
          ),
        );
      const p =
        c.percent === 'up' || c.percent === 'down'
          ? stepBrightness(SidekickNative.iosBrightness(), c.percent)
          : c.percent;
      return did(
        SidekickNative.iosSetBrightness(p),
        `Brightness ${p}%.`,
        "I couldn't change the brightness.",
      );
    }
    case 'volume':
      return reply(iphoneCannot('the volume', IPHONE_WHERE.volume));
    case 'ringer':
      return reply(iphoneCannot('the ringer', IPHONE_WHERE.ringer));
    case 'dnd':
      return reply(iphoneCannot('Do Not Disturb', IPHONE_WHERE.dnd));
    case 'rotation':
      return reply(iphoneCannot('the rotation lock', IPHONE_WHERE.rotation));
    case 'timeout':
      return reply(iphoneCannot('when the screen turns off', IPHONE_WHERE.timeout));
    case 'bluetooth':
      return reply(iphoneCannot('Bluetooth', IPHONE_WHERE.bluetooth));
    case 'panel':
      return reply(
        c.on === null && !IPHONE_WHERE[c.kind]
          ? `iPhone doesn’t let apps open a page of the Settings app. Open Settings and look for ${PANEL_NAMES[c.kind]}.`
          : iphoneCannot(PANEL_NAMES[c.kind], IPHONE_WHERE[c.kind]),
      );
    default:
      return did(false, '', NOT_HERE);
  }
}

export async function runControl(c: Control): Promise<PlannedAction | null> {
  const n = integrationsNative();
  if (c.type === 'screen') {
    return reply(
      'Hold the home button (or swipe up from a bottom corner) while the screen is showing, and I’ll look at it. That needs Sidekick as the phone’s assistant: Settings → Ways to open Sidekick.',
    );
  }
  // iPhone: an app is opened by the link it registers (ios-links.ts).
  if (c.type === 'openApp' && Platform.OS === 'ios') return iosOpenApp(c.name);
  if (c.type === 'play') {
    if (!isOn('phone', 'play')) return off('Play from search');
    return playMedia(c.query, c.app);
  }
  if (!n && Platform.OS === 'ios') return iphoneControl(c);
  if (!n) return did(false, '', NOT_HERE);
  switch (c.type) {
    case 'openApp': {
      if (!isOn('phone', 'apps')) return off('Opening apps');
      if (!n.openApp || !n.launchableApps) return reply(NOT_HERE);
      const app = matchApp(c.name, installedApps(n));
      if (!app) return reply(`I can't find an app called ${c.name} on this phone.`);
      return did(n.openApp(app.pkg), `Opening ${app.label}.`, `I couldn't open ${app.label}.`);
    }
    case 'torch': {
      if (!isOn('phone', 'torch')) return off('Torch');
      // While Sidekick's camera is open it holds the light: switched through the camera.
      const viaCamera = askCameraTorch(c.on);
      if (viaCamera) return did(true, viaCamera, '');
      const r = n.flashlight?.(c.on === null ? -1 : c.on ? 1 : 0) ?? -1;
      if (r < 0)
        return did(false, '', "This phone's torch isn't available (the camera may be using it).");
      return did(
        true,
        `${r === 1 ? 'Torch on.' : 'Torch off.'}${cannotEndNote('the torch', c.until ?? null)}`,
        '',
      );
    }
    case 'volume': {
      if (!isOn('phone', 'volume')) return off('Volume');
      if (!n.volume) return reply(NOT_HERE);
      if (c.stream && c.stream !== 'media') {
        if (!n.streamVolume) return reply(NOT_HERE);
        // -1: Android refused (ring and notification volume are locked while Do Not Disturb is on).
        const sv = n.streamVolume(c.stream, c.dir, c.percent ?? 0);
        const name = STREAM_NAMES[c.stream];
        if (sv < 0)
          return did(
            false,
            '',
            `Android refused to change the ${name.toLowerCase()} (Do Not Disturb may be on).`,
          );
        return did(true, `${name} ${sv}%.`, '');
      }
      const v = n.volume(c.dir, c.percent ?? 0);
      if (c.dir === 'mute') return did(true, 'Muted.', '');
      if (c.dir === 'unmute') return did(true, `Unmuted, volume ${v}%.`, '');
      return did(true, `Volume ${v}%.`, '');
    }
    case 'ringer': {
      if (!isOn('phone', 'volume')) return off('Volume and ringer');
      if (!n.setRinger) return reply(NOT_HERE);
      // Silent is a Do Not Disturb change to Android: it needs that access.
      if (c.mode === 'silent' && n.dndAccess && !n.dndAccess())
        return needAccess('dnd', 'set the ringer to silent');
      const say = {
        ring: 'The ringer is on.',
        vibrate: 'The phone is on vibrate.',
        silent: 'The phone is on silent.',
      };
      const until = c.until && c.until > Date.now() ? c.until : 0;
      return did(
        n.setRinger(c.mode, until),
        until ? `${say[c.mode]} I’ll put the ringer back at ${endClock(until)}.` : say[c.mode],
        'Android refused to change the ringer (Do Not Disturb may be on).',
      );
    }
    case 'rotation': {
      if (!isOn('phone', 'brightness')) return off('Screen brightness');
      if (!n.setAutoRotate || !n.canWriteSettings) return reply(NOT_HERE);
      if (!n.canWriteSettings()) return needAccess('writeSettings', 'change the rotation lock');
      return did(
        n.setAutoRotate(c.auto),
        `${c.auto ? 'Auto-rotate is on.' : 'Rotation is locked.'}${cannotEndNote('the rotation lock', c.until ?? null)}`,
        "I couldn't change the rotation lock.",
      );
    }
    case 'timeout': {
      if (!isOn('phone', 'brightness')) return off('Screen brightness');
      if (!n.setScreenTimeout || !n.canWriteSettings) return reply(NOT_HERE);
      if (!n.canWriteSettings())
        return needAccess('writeSettings', 'change when the screen turns off');
      const sec = nearestTimeout(c.seconds);
      return did(
        n.setScreenTimeout(sec),
        `The screen now turns off after ${timeoutText(sec)}.`,
        "I couldn't change when the screen turns off.",
      );
    }
    case 'bluetooth': {
      if (!isOn('phone', 'panels')) return off('Connection switches');
      if (!n.openPanel) return reply(NOT_HERE);
      const now = panelState(n, 'bluetooth');
      if (c.on !== null && now === c.on)
        return reply(`Bluetooth is already ${c.on ? 'on' : 'off'}.`);
      // On: Android's own "turn on Bluetooth?" box, one tap (it needs the Nearby devices
      // permission from Android 12). Off, or without it: the Bluetooth page.
      if (c.on === true && n.requestBluetoothOn) {
        let r = n.requestBluetoothOn();
        if (r === 0) {
          const asked = (await PermissionsAndroid.check(BLUETOOTH_CONNECT as never).catch(
            () => false,
          ))
            ? PermissionsAndroid.RESULTS.GRANTED
            : await whileAsking(() => PermissionsAndroid.request(BLUETOOTH_CONNECT as never)).catch(
                () => 'denied',
              );
          if (asked === PermissionsAndroid.RESULTS.GRANTED) r = n.requestBluetoothOn();
        }
        if (r === 2) return reply('Bluetooth is already on.');
        if (r === 1) return did(true, 'Android is asking you to turn Bluetooth on: tap Allow.', '');
      }
      return did(
        n.openPanel('bluetooth'),
        c.on === null
          ? `I opened the phone’s Bluetooth settings.${cannotEndNote('Bluetooth', c.until ?? null)}`
          : `Android only lets you turn Bluetooth ${c.on ? 'on' : 'off'} yourself, so I opened its switch.${cannotEndNote('Bluetooth', c.until ?? null)}`,
        "I couldn't open the Bluetooth settings.",
      );
    }
    case 'dnd': {
      if (!isOn('phone', 'dnd')) return off('Do Not Disturb');
      if (!n.dndAccess || !n.setDnd) return reply(NOT_HERE);
      // The Allow card opens the phone's screen for it; back in Sidekick the request carries on.
      if (!n.dndAccess()) return needAccess('dnd', 'change Do Not Disturb');
      const until = c.on && c.until && c.until > Date.now() ? c.until : 0;
      n.setDnd(c.on, until);
      return did(
        true,
        c.on
          ? until
            ? `Do Not Disturb is on (priority only) until ${new Date(until).toLocaleString('en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit' })}.`
            : 'Do Not Disturb is on (priority only).'
          : 'Do Not Disturb is off.',
        '',
      );
    }
    case 'brightness': {
      if (!isOn('phone', 'brightness')) return off('Brightness');
      if (!n.setBrightness || !n.canWriteSettings) return reply(NOT_HERE);
      if (!n.canWriteSettings()) return needAccess('writeSettings', 'change the brightness');
      let p: number;
      if (c.percent === 'auto') p = -1;
      else if (c.percent === 'up' || c.percent === 'down') {
        const now = n.brightness?.() ?? 50;
        p = stepBrightness(now < 0 ? 50 : now, c.percent);
      } else p = c.percent;
      if (!n.setBrightness(p)) return did(false, '', "I couldn't change the brightness.");
      return did(
        true,
        `${p < 0 ? 'Brightness is automatic.' : `Brightness ${p}%.`}${cannotEndNote('the brightness', c.until ?? null)}`,
        '',
      );
    }
    case 'panel': {
      if (!isOn('phone', 'panels')) return off('Connection switches');
      if (!n.openPanel) return reply(NOT_HERE);
      const name = PANEL_NAMES[c.kind];
      const what = c.on ? 'turn on' : 'turn off';
      // Already as asked: said, and nothing opens.
      if (c.on !== null && panelState(n, c.kind) === c.on) {
        const Name = name.charAt(0).toUpperCase() + name.slice(1);
        return reply(`${Name} is already ${c.on ? 'on' : 'off'}.`);
      }
      // Android doesn't let apps switch these (since Android 10): the phone's page opens instead.
      return did(
        n.openPanel(c.kind),
        c.on === null
          ? `I opened the phone’s settings for ${name}.${cannotEndNote(name, c.until ?? null)}`
          : `Android only lets you ${what} ${name} yourself, so I opened the switch.${cannotEndNote(name, c.until ?? null)}`,
        `I couldn't open the ${name} settings.`,
      );
    }
  }
  return null;
}
