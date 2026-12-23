/**
 * Reads the phone's state for the phone_info tool (phone-status-logic.ts writes the lines the
 * model answers from). Android reads through the integrations module (PhoneStatus.kt), iPhone
 * through the main one (PhoneStatus.swift). Behind the same switch as battery and storage:
 * Settings → Connections → Phone info.
 */
import { Platform } from 'react-native';

import SidekickNative from '../../modules/sidekick-native';
import { integrationsNative } from './native';
import {
  batteryHealthReply,
  parseStatus,
  phoneStatusPart,
  type StatusKind,
  statusLines,
} from './phone-status-logic';
import { isOn } from './prefs';

/** Whether this build can read the phone's state at all (builds after 1.0.5). */
export function canReadPhoneStatus(): boolean {
  return Platform.OS === 'ios' ? !!SidekickNative.phoneStatus : !!integrationsNative()?.phoneStatus;
}

function readRaw(kind: StatusKind): string | null {
  try {
    if (Platform.OS === 'ios') return SidekickNative.phoneStatus?.(kind) ?? null;
    return integrationsNative()?.phoneStatus?.(kind) ?? null;
  } catch {
    return null;
  }
}

/**
 * The readings as the answer prompt's part, or a plain reply when they are switched off or this
 * build cannot read them. [app]: for apps, the one asked about.
 */
export async function phoneStatusData(
  kind: StatusKind,
  app = '',
  now = Date.now(),
): Promise<{ data: string } | { text: string }> {
  if (!isOn('phoneInfo', 'battery'))
    return { text: 'Phone status is off in Settings → Connections → Phone info.' };
  const json = readRaw(kind);
  if (json === null) return { text: "That isn't possible on this phone yet." };
  const os = Platform.OS === 'ios' ? 'ios' : 'android';
  const raw = parseStatus(json);
  // The network in use, where the phone's own reading has none (iPhone).
  if (kind === 'connections' && raw.network === undefined) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { connection } = require('@/engine/downloads') as typeof import('@/engine/downloads');
      const c = await connection();
      raw.network = !c.online ? 'none' : c.wifi ? 'wifi' : 'mobile';
    } catch {
      // Left out.
    }
  }
  return { data: phoneStatusPart(kind, statusLines(kind, raw, os, { now, app })) };
}

/** Battery health, temperature and charge cycles, said in code (phone-status-logic.ts). */
export function batteryHealthText(): string {
  if (!isOn('phoneInfo', 'battery'))
    return 'Phone status is off in Settings → Connections → Phone info.';
  const json = readRaw('battery');
  if (json === null) return "That isn't possible on this phone yet.";
  return (
    batteryHealthReply(parseStatus(json), Platform.OS === 'ios' ? 'ios' : 'android') ??
    'The phone did not give its battery health.'
  );
}

/** The next alarm's time (epoch ms), 0 for none, undefined when it cannot be read. */
export function nextAlarmAt(): number | undefined {
  if (Platform.OS === 'ios' || !isOn('phoneInfo', 'battery')) return undefined;
  const json = readRaw('sound');
  if (json === null) return undefined;
  const at = parseStatus(json).nextAlarmAt;
  return typeof at === 'number' && Number.isFinite(at) ? at : undefined;
}
