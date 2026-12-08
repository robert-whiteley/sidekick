/**
 * Where the car is, read from everything that can say: what the owner told Sidekick (saved facts
 * and notes) and the spot the car's Bluetooth marked, dated, for the model to answer from; the
 * newest about the car wins (parked-rows.ts). One place, so the answer never depends on which
 * route a car question took.
 */
import { savedFacts } from '@/memory/store';

import { parkedRows } from './parked-rows';

/* eslint-disable @typescript-eslint/no-require-imports */
const location = () => require('./location') as typeof import('./location');
const notesStore = () => require('@/memory/notes') as typeof import('@/memory/notes');
/* eslint-enable @typescript-eslint/no-require-imports */

/** The rows for the answer, or null when nothing was told and nothing was marked. */
export async function parkedAnswerData(now: Date): Promise<string | null> {
  const facts = await (async () => savedFacts())().catch(() => []);
  const notes = await (async () => notesStore().listNotes(8))().catch(() => []);
  const mark = await (async () => location().parkedMark(now))().catch((e) => {
    console.log(`[parked] no mark read: ${e instanceof Error ? e.message : String(e)}`);
    return null;
  });
  return parkedRows(
    [
      ...facts.filter((f) => f.status === 'saved'),
      ...notes.map((n) => ({ text: n.text, at: n.at })),
    ],
    mark,
  );
}
