/**
 * Feeds the app's record of what it showed (shown-state.ts) from notices and cards (notices.ts)
 * and dialogs (ui/Dialog.tsx), and tells the chat bar which screen the user is on.
 */
import { onDialogShown } from '@/ui/Dialog';
import { notices } from './notices';
import { PAGES } from './settings-detail';
import { dialogEntry, noticeEntry, outcomeEntry, screenLine } from './shown';
import { offRecord, shown } from './shown-state';

/** The line for the screen the user is on (the chat bar adds it to a question asked from there). */
export const screenWhere = (path: string | null | undefined): string =>
  screenLine(path, Object.fromEntries(Object.entries(PAGES).map(([id, p]) => [id, p.name])));

/** Started with the app, before the first notice is posted. Returns the stop function. */
export function startShownWatch(): () => void {
  let seen = new Map<string, number>();
  const stops = [
    notices.subscribe((list) => {
      const next = new Map<string, number>();
      for (const n of list) {
        next.set(n.key, n.at);
        if (seen.get(n.key) === n.at) continue;
        if (!offRecord()) shown.record(noticeEntry(n), n.at);
      }
      seen = next;
    }),
    notices.onChoice((n, id) => {
      if (!offRecord()) shown.record(outcomeEntry(n, id));
    }),
    onDialogShown((title, message) => {
      if (!offRecord()) shown.record(dialogEntry(title, message));
    }),
  ];
  return () => stops.forEach((s) => s());
}
