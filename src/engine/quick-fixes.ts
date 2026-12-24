import * as Updates from 'expo-updates';

import { connection } from './downloads';
import { notices } from './notices';
import { quickFixCheckDue } from './quick-fixes-logic';
import { getSettings } from './settings';
import { errorLabel } from './log';

let lastCheckAt: number | null = null;
let busy = false;
/** A fix was downloaded in this run: it applies at the next start. */
let waiting = false;

/** For "is my app up to date" (app-status.ts): when a fix was last looked for, and one waiting. */
export const quickFixState = () => ({ lastCheckAt, waiting });

/**
 * Checks Expo for a quick fix when allowed; a downloaded fix applies on the next cold start
 * (never a reload mid-use). The request carries only the app's runtime version, platform,
 * channel and current update id (Expo also sees the phone's IP address). Expo's library would
 * add an id made for this install and the text of the last crash: app.json's
 * updates.requestHeaders replaces both with fixed values (__tests__/net-test.ts). Never throws.
 * [onLook] runs when Expo is really asked, so a screen can say so.
 */
export async function checkQuickFix(now = Date.now(), onLook?: () => void): Promise<void> {
  if (busy) return;
  busy = true;
  try {
    const { wifi } = await connection();
    const due = quickFixCheckDue({
      enabled: getSettings().quickFixes,
      updatesEnabled: Updates.isEnabled,
      wifi,
      lastCheckAt,
      now,
    });
    if (!due) return;
    lastCheckAt = now;
    onLook?.();
    const check = await Updates.checkForUpdateAsync();
    if (!check.isAvailable) return;
    const got = await Updates.fetchUpdateAsync();
    if (got.isNew) waiting = true;
    if (got.isNew)
      notices.post({
        key: 'quick-fix',
        app: true,
        kind: 'info',
        text: 'A fix for Sidekick was downloaded: it applies next time Sidekick starts',
        href: '/settings/advanced',
      });
  } catch (e) {
    console.log(`[quick-fix] ${errorLabel(e)}`);
  } finally {
    busy = false;
  }
}

export function startQuickFixes(): () => void {
  void checkQuickFix();
  const timer = setInterval(() => void checkQuickFix(), 30 * 60_000);
  return () => clearInterval(timer);
}
