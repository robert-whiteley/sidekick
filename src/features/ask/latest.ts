/**
 * Only the latest of several overlapping starts counts. `begin()` marks a new start and returns a
 * check that stays true until another start (or `cancel()`) comes after it. Used where a press or
 * a share can come again before the first one's await is back: a second share-in while a file is
 * still opening (the later one wins, whatever order they finish in), and Listen switched off while
 * its start still waits for the permission prompt (the start then undoes itself).
 */
export function latestOnly() {
  let n = 0;
  return {
    begin(): () => boolean {
      const mine = ++n;
      return () => mine === n;
    },
    /** Whatever started before is no longer the latest. */
    cancel() {
      n++;
    },
  };
}
