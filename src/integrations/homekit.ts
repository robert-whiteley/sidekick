/**
 * Apple Home (HomeKit) for the smart_home tool, iPhone only (ios/HomeKit.swift does the work;
 * homekit-logic.ts maps it to the entities the tool already reasons about). Apple's permission
 * sheet shows the first time the homes are read, which happens only once Smart home is on and a
 * request needs it. Nothing is stored, logged or sent anywhere by Sidekick: the commands go
 * through the system to the accessories or the home hub.
 */
import { requireOptionalNativeModule } from 'expo-modules-core';
import { Platform } from 'react-native';

import { HaError } from './home-assistant';
import type { HaState, ServiceCall } from './home-assistant-logic';
import { homeKitStates, homeKitSteps } from './homekit-logic';

export type HomeKitNative = {
  homeKitStatus?(): string;
  homeKitList?(): Promise<string>;
  homeKitWrite?(id: string, name: string, value: number): Promise<boolean>;
  homeKitRunScene?(id: string): Promise<boolean>;
};

let mod: HomeKitNative | null | undefined;
function native(): HomeKitNative | null {
  if (mod === undefined)
    mod =
      Platform.OS === 'ios' ? requireOptionalNativeModule<HomeKitNative>('SidekickNative') : null;
  return mod ?? null;
}
/** Tests only. */
export function setHomeKitNative(m: HomeKitNative | null | undefined) {
  mod = m;
}

/** This phone can offer Apple Home (an iPhone build with the HomeKit calls). */
export function homeKitAvailable(): boolean {
  try {
    return typeof native()?.homeKitList === 'function';
  } catch {
    return false;
  }
}

/** 'ok', 'denied' or 'restricted' (Settings → Privacy & Security → HomeKit). */
export function homeKitStatus(): string {
  try {
    return native()?.homeKitStatus?.() ?? 'unavailable';
  } catch {
    return 'unavailable';
  }
}

/** Every accessory and scene with its state now; throws HaError('no_home') when none was given. */
export async function homeKitEntities(): Promise<HaState[]> {
  const n = native();
  if (!n?.homeKitList) throw new HaError('unreachable');
  let raw: string;
  try {
    raw = await n.homeKitList();
  } catch {
    throw new HaError('unreachable');
  }
  const { states, denied } = homeKitStates(raw);
  if (denied) throw new HaError('no_home');
  return states;
}

/** Does [call]; throws HaError('refused') when HomeKit cannot or the accessory did not take it. */
export async function homeKitCall(call: ServiceCall): Promise<void> {
  const n = native();
  const steps = homeKitSteps(call);
  if (!n?.homeKitWrite || !n.homeKitRunScene || !steps) throw new HaError('refused');
  for (const s of steps) {
    let ok = false;
    try {
      ok =
        'scene' in s ? await n.homeKitRunScene(s.id) : await n.homeKitWrite(s.id, s.name, s.value);
    } catch {
      ok = false;
    }
    if (!ok) throw new HaError('refused');
  }
}
