/**
 * The invented-answers bench (honest.ts) for sentences tried in the chat's system prompt: each
 * one's score with the question alone (HONEST_DESIGNS there), to compare before one is shipped.
 */
process.env.HONEST_DESIGNS = '1';
// eslint-disable-next-line @typescript-eslint/no-require-imports
require('./honest');
