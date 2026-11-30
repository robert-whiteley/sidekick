/**
 * The photo or file find_on_phone last found, kept as state for a few minutes so a follow-on
 * request can act on it ("share it", "delete that one": file-actions.ts). While one is kept,
 * the sorter is offered file_action (decide.ts); a new chat forgets it. Pure state.
 */
import type { FoundItem } from './device-tools-logic';

/** A found item is acted on soon after it was found, not much later. */
export const FOUND_TTL_MS = 15 * 60_000;

let last: FoundItem | null = null;

export function rememberFound(item: FoundItem | null) {
  last = item;
}

/** The item a follow-on request is about, while it is recent. */
export function foundItem(now = Date.now()): FoundItem | null {
  if (last && now - last.at > FOUND_TTL_MS) last = null;
  return last;
}
