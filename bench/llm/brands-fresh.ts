/**
 * The brands bench (brands.ts) on its fresh held-back set alone (brand-held2.ts), so that the
 * bench can be run while a design is worked on without that set being read.
 */
process.env.BRANDS_ONLY = 'new-';
// eslint-disable-next-line @typescript-eslint/no-require-imports
require('./brands');
