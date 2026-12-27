/**
 * Keeps the app running while a task works and the app is not in front. Honest limits
 * (docs/BENCH.md, "Background tasks"; docs/store/permissions.md):
 *  - Android: a short foreground service (the type the routines already declare, Play policy
 *    "shortService"), started when the task is handed off, while the app is in front. Android
 *    allows such a service about 3 minutes; after that the app may be stopped by the system and
 *    the task is "interrupted" and can be resumed. No new permission or Play declaration.
 *  - iPhone: the extra time iOS gives an app that leaves the screen (about 30 seconds). A
 *    BGProcessingTask would give minutes but not at a time of our choosing, and iOS does not
 *    let background tasks use the GPU, which the model needs: not used.
 * Nothing is sent anywhere; this only asks the system to keep the app alive.
 */
import { Platform } from 'react-native';

import { errorLabel } from './log';

type RoutinesNative = { holdForTasks?: () => boolean };

let routines: RoutinesNative | null | undefined;
function androidNative(): RoutinesNative | null {
  if (routines !== undefined) return routines;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { requireOptionalNativeModule } = require('expo');
    routines = requireOptionalNativeModule('SidekickRoutines') as RoutinesNative | null;
  } catch {
    routines = null;
  }
  return routines ?? null;
}

/** Loaded on use: logic tests have no native module. */
const native = () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  (require('../../modules/sidekick-native') as typeof import('../../modules/sidekick-native'))
    .default;

let holding = false;
/** The task engine has a task running. */
let tasks = false;
/** Long file work going on now (an export, a backup, a restore); it holds the app like a task. */
const fileWork = new Set<Promise<unknown>>();

/**
 * Runs [work] with the app held for it. The hold has the limits above: when they are over the phone
 * may pause the work (it goes on when Sidekick is opened) or close the app.
 */
export async function holdWhile<T>(work: () => Promise<T>): Promise<T> {
  hold();
  const p = work();
  fileWork.add(p);
  try {
    return await p;
  } finally {
    fileWork.delete(p);
    release();
  }
}

/** Resolves when no file work is going on (the Android service that holds the app waits for it). */
export async function fileWorkDone(): Promise<void> {
  while (fileWork.size) await Promise.allSettled([...fileWork]);
}

/** A task starts: ask the system to keep the app alive while tasks run. */
export function holdForTasks(): boolean {
  tasks = true;
  return hold();
}

/** No task is running any more. */
export function releaseTasks() {
  tasks = false;
  release();
}

function hold(): boolean {
  if (holding) return true;
  try {
    const ok =
      Platform.OS === 'android'
        ? (androidNative()?.holdForTasks?.() ?? false)
        : Platform.OS === 'ios'
          ? (native().taskHoldBegin?.() ?? false)
          : false;
    holding = ok;
    console.log(`[task] background hold ${ok ? 'asked' : 'not available'}`);
    return ok;
  } catch (e) {
    console.log(`[task] background hold failed: ${errorLabel(e)}`);
    return false;
  }
}

function release() {
  if (!holding || tasks || fileWork.size) return;
  holding = false;
  try {
    if (Platform.OS === 'ios') native().taskHoldEnd?.();
  } catch {
    // Nothing to release.
  }
}
