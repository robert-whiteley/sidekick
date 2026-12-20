/**
 * "Catch me up" / "what did I miss", asked in the chat: the notifications kept in memory since a
 * time (or since the last catch-up) together with the ones still on the shade, summarised by the
 * model (missed.ts). Nothing here runs unasked. What is kept follows the notifications source:
 * off until Settings → Your data turns it on, the listener skips apps the user blocked, one-time
 * codes, media and progress, and retention, "Delete" and the backup treat it as any memory.
 * Reading never writes memory; only where the catch-up ended is noted, and not off the record.
 */
import SidekickNative from '../../modules/sidekick-native';
import { getDb } from '@/memory/db';
import { ingestNotifications } from '@/memory/sources';
import type { MessageThread } from '@/integrations/native';
import {
  CATCH_UP_ROWS,
  catchUpHeader,
  catchUpWindow,
  mergeNotifications,
  nothingSince,
  storedAsThread,
  withTexts,
} from './catch-up-logic';
import { errorLabel } from './log';
import { summariseMissed } from './missed';
import { getSettings } from './settings';

/** Where the last catch-up ended (this phone only: backup-logic.ts KV_THIS_PHONE). */
export const LAST_KEY = 'catchup.last.v1';

function lastCatchUp(): number | null {
  try {
    const n = Number(SidekickNative.kvGet(LAST_KEY));
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

/** The kept notifications from [from], oldest first. Empty when the source is off. */
async function keptSince(from: number): Promise<MessageThread[]> {
  if (!getSettings().sourceNotifications) return [];
  try {
    // What the listener holds is moved into memory first, so a fresh one is not missed.
    await ingestNotifications().catch(() => 0);
    const db = await getDb();
    const r = await db.execute(
      `SELECT text, at FROM moments WHERE kind = 'notification' AND at >= ? ORDER BY at DESC LIMIT ?`,
      [from, CATCH_UP_ROWS],
    );
    return r.rows.flatMap((x) => {
      const t = storedAsThread(String(x.text ?? ''), Number(x.at));
      return t ? [t] : [];
    });
  } catch (e) {
    console.log(`[catchup] kept notifications unreadable: ${errorLabel(e)}`);
    return [];
  }
}

export async function catchMeUp(a: {
  now: number;
  since?: number | null;
  offRecord: boolean;
  live: MessageThread[];
  /**
   * The texts that came in since a time, when they can be read (sms.ts textsSince): what came in
   * is the notifications and the texts together, the texts under their own heading.
   */
  texts?: (from: number) => Promise<string | null>;
}): Promise<string> {
  const w = catchUpWindow(a.now, a.since, lastCatchUp());
  const threads = mergeNotifications(await keptSince(w.from), a.live, w.from);
  const texts = a.texts ? await a.texts(w.from).catch(() => null) : null;
  const summary = await summariseMissed(threads, {
    header: catchUpHeader(w),
    none: nothingSince(w),
  });
  const text = withTexts(summary, texts, threads.length > 0);
  if (!a.offRecord) {
    try {
      SidekickNative.kvSet(LAST_KEY, String(a.now));
    } catch {
      // Not noted: the next catch-up reaches back a day.
    }
  }
  return text;
}
