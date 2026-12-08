/**
 * The path of the frame to show in the live view, or null: only a frame taken at or after
 * [since] (when the view opened or the app came back to the front), never a stale one. Pure.
 */
export function newestShown(
  frame: { at: number; path: string } | null,
  since: number,
): string | null {
  return frame && frame.at >= since ? frame.path : null;
}
