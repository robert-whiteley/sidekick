/**
 * Asking for a permission, safely. Two rules for every call site:
 *  1. Look first, ask only when it is not already given. On Android even a request for a
 *     permission that is already granted can start the system's permission screen, which puts
 *     the app behind for a moment.
 *  2. While our own request is open, the app going behind (and coming back) is the dialog, not
 *     the user leaving. Anything that stops or starts on AppState changes must ignore them
 *     (`askingPermission()`), or the dialog itself makes it stop, start, and ask again.
 */
let open = 0;
let closedAt = -Infinity;
/** The app's "active" event can arrive just after the answer; changes in this window are ours. */
export const PERMISSION_GRACE_MS = 1500;

/** Runs [ask] (a request that may show a system dialog) and marks it as ours while it runs. */
export async function whileAsking<T>(ask: () => Promise<T>): Promise<T> {
  open++;
  try {
    return await ask();
  } finally {
    open--;
    closedAt = Date.now();
  }
}

/** True while our own permission request is open, and just after it. */
export function askingPermission(now = Date.now()): boolean {
  return open > 0 || now - closedAt < PERMISSION_GRACE_MS;
}

/** Test hook: forgets any request in flight. */
export function resetPermissionGuard() {
  open = 0;
  closedAt = -Infinity;
}

/** True when already given; otherwise asks once (as ours) and returns the answer. */
export async function checkThenRequest(
  check: () => Promise<boolean> | boolean,
  request: () => Promise<boolean>,
): Promise<boolean> {
  if (await check()) return true;
  return whileAsking(request);
}

export type MicState = 'granted' | 'denied' | 'blocked';

/**
 * The microphone for captions, subtitles, listening and the interpreter. 'blocked': Android will
 * not show its question any more ("Don't ask again"), only the phone's settings can allow it.
 */
export async function ensureMicrophone(): Promise<MicState> {
  // Loaded here, so the many files that only ask other permissions don't load the camera module.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Camera } = require('expo-camera') as typeof import('expo-camera');
  const now = await Camera.getMicrophonePermissionsAsync();
  if (now.granted) return 'granted';
  if (now.canAskAgain === false) return 'blocked';
  const r = await whileAsking(() => Camera.requestMicrophonePermissionsAsync());
  if (r.granted) return 'granted';
  return r.canAskAgain === false ? 'blocked' : 'denied';
}
