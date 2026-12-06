/**
 * The app's one record of what it showed the user in its own words (shown.ts). Fed by
 * shown-watch.ts (notices, cards, dialogs) and by assistant.ts / AskScreen (replies a tool wrote,
 * failed answers). Off the record, nothing is kept.
 */
import SidekickNative from '../../modules/sidekick-native';
import { getSettings } from './settings';
import { errorEntry, type OfferFields, offersEntry, replyEntry, ShownLog } from './shown';

export const SHOWN_KEY = 'app.shown.v1';

export const shown = new ShownLog({
  load: () => {
    try {
      return SidekickNative.kvGet(SHOWN_KEY);
    } catch {
      return null;
    }
  },
  save: (raw) => SidekickNative.kvSet(SHOWN_KEY, raw),
});

export const offRecord = () => {
  try {
    return !!getSettings().offTheRecord;
  } catch {
    return false;
  }
};

/** A failed answer ([reason]: an error label, [details]: Copy error details' scrubbed text). */
export function recordFailure(reason: string, details?: () => string): void {
  if (offRecord()) return;
  let d: string | undefined;
  try {
    d = details?.();
  } catch {
    d = undefined;
  }
  shown.record(errorEntry(reason, d));
}

/** A reply a tool or rule wrote: the model's chat never held it. */
export function recordReply(question: string, reply: string): void {
  if (offRecord() || !reply.trim()) return;
  shown.record(replyEntry(question, reply));
}

/** What the screen drew under an answer (buttons, links, source line; shown.ts offersEntry). */
export function recordOffers(m: OfferFields): void {
  if (offRecord()) return;
  const e = offersEntry(m);
  if (e) shown.record(e);
}

/** Forget it all (Delete all data). */
export function forgetShown(): void {
  shown.clear();
}
