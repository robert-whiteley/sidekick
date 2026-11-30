/**
 * The health tool: steps, distance, sleep, heart rate and workouts, read-only, from Health
 * Connect (Android) or Apple Health (iPhone) at the moment the user asks. The permission for a
 * kind of data is asked in place the first time it is asked about, then the request carries on.
 * The raw numbers go to the model on the phone, which words the answer; they are not stored and
 * never leave the phone. With no health store or no permission yet, steps for today or
 * yesterday still come from the phone's own step counter (extras.ts), as before.
 *
 * Only steps recorded by the phone were tried by the owner; sleep, heart rate and workouts need
 * a watch or another app that writes them, and are untested on real hardware.
 */
import { requireOptionalNativeModule } from 'expo-modules-core';
import { Platform } from 'react-native';

import { continueAfter } from '@/engine/continue-request';
import { answerFromData, type Ask } from '@/engine/data-answer';

import { runExtra } from './extras';
import {
  allowText,
  counterDay,
  healthLines,
  type HealthKind,
  type HealthRaw,
  healthSpan,
  KIND_WORDS,
  noDataText,
  readWindow,
} from './health-logic';
import { integrationsNative } from './native';
import { isOn } from './prefs';
import type { PlannedAction } from './types';

export type HealthNative = {
  /**
   * 'ok', 'needs_update' (Health Connect must be installed or updated), 'unavailable', or
   * 'not_declared' (Android: this build has no Health Connect permissions; see healthOffered).
   */
  healthStatus?(): string;
  /** Android: the read permission is granted. iPhone: Apple's sheet was already shown. */
  healthAllowed?(kind: string): Promise<boolean>;
  healthRequest?(kind: string): Promise<boolean>;
  /** JSON HealthRaw. */
  healthRead?(kind: string, from: number, to: number): Promise<string>;
};

let mod: HealthNative | null | undefined;
function native(): HealthNative | null {
  if (mod === undefined)
    mod =
      Platform.OS === 'ios'
        ? requireOptionalNativeModule<HealthNative>('SidekickNative')
        : (integrationsNative() as HealthNative | null);
  return mod;
}
/** Tests only. */
export function setHealthNative(m: HealthNative | null | undefined) {
  mod = m;
}

/**
 * Health data can be read in this build. iPhone: Apple Health. Android: only when the build
 * declares the Health Connect permissions; 1.0.3 leaves them out (app.json blockedPermissions)
 * until the owner submits Play's Health apps declaration, and Settings and the app guide then
 * hide Health (steps for today and yesterday still come from the phone's step counter).
 */
export function healthOffered(): boolean {
  if (Platform.OS !== 'android') return true;
  try {
    return native()?.healthStatus?.() !== 'not_declared';
  } catch {
    return false;
  }
}

const storeName = () => (Platform.OS === 'ios' ? 'Apple Health' : 'Health Connect');
const reply = (text: string): PlannedAction => ({ kind: 'reply', text });

export async function healthTool(
  kind: HealthKind,
  when: string,
  question: string,
  ask: Ask,
  now: Date,
): Promise<PlannedAction> {
  if (!isOn('health', 'read')) return reply('Health is off in Settings → Connections → Health.');
  const n = native();
  const store = storeName();
  const span = healthSpan(when, now);
  // The phone's own step counter: today or yesterday, with no health store needed.
  const counter = async (): Promise<PlannedAction | null> => {
    const day = kind === 'steps' ? counterDay(span, now) : null;
    return day ? runExtra({ type: 'steps', day }, now) : null;
  };
  const status = n?.healthRead ? (n.healthStatus?.() ?? 'unavailable') : 'unavailable';
  if (!n?.healthRead || !n.healthAllowed || !n.healthRequest || status !== 'ok') {
    return (
      (await counter()) ??
      reply(
        status === 'needs_update'
          ? 'Health Connect needs to be installed or updated from the Play Store before I can read that.'
          : status === 'not_declared'
            ? `Reading Health Connect isn’t in this version of Sidekick yet, so I can’t read your ${KIND_WORDS[kind]}. Steps for today and yesterday come from the phone’s step counter.`
            : `${store} isn’t available on this phone, so I can’t read your ${KIND_WORDS[kind]}.`,
      )
    );
  }
  if (!(await n.healthAllowed(kind).catch(() => false))) {
    // Steps today work without the health store; the rest asks first, saying what is read.
    const fromCounter = await counter();
    if (fromCounter) return fromCounter;
    const will = continueAfter({
      key: `health:${kind}`,
      text: allowText(kind, store),
      label: 'Allow',
      run: () => n.healthRequest!(kind).catch(() => false),
      refused: `${store} did not give access to your ${KIND_WORDS[kind]}, so I can’t answer that. You can allow it in ${store}.`,
    });
    return reply(
      `Sidekick needs to read your ${KIND_WORDS[kind]} from ${store}. Tap Allow below${will ? " and I'll carry on" : ', then ask again'}.`,
    );
  }
  let raw: HealthRaw;
  try {
    const w = readWindow(kind, span);
    raw = JSON.parse(await n.healthRead(kind, w.from, w.to)) as HealthRaw;
  } catch {
    return (await counter()) ?? reply(`${store} didn’t answer. Try again in a moment.`);
  }
  const lines = healthLines(kind, raw, span);
  if (!lines.length) return (await counter()) ?? reply(noDataText(kind, span, store));
  const data = lines.join('\n');
  const said = await answerFromData(
    ask,
    question,
    `The user's ${KIND_WORDS[kind]} from ${store} for ${span.label} (raw numbers)`,
    data,
    now,
  );
  return reply(said ?? data);
}
