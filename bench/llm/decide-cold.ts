/**
 * The sorter bench (decide.ts) with every request sorted by the short prompt a request gets when
 * it comes before the kept one is read in after a start (src/engine/decide.ts, coldSorterSystem).
 * Same cases and scoring; compare its score line with decide's.
 */
process.env.DECIDE_COLD = '1';
// eslint-disable-next-line @typescript-eslint/no-require-imports
require('./decide');
