/**
 * Who has the memory-search model: it makes one vector at a time, and a photo's takes seconds that
 * nothing can cut short. A question that only looks for notes that may help does not wait for that
 * (it searches by words); one that asks for a photo does.
 */
import SidekickNative from '../../modules/sidekick-native';
import { modelPath } from '@/engine/downloads';
import { EMBEDDER_FILE } from '@/engine/models';

import { EMBED_DIMS } from './db';

let inHand = 0;

/** Whether a photo's vector is being made now. */
export const photoInHand = () => inHand > 0;

/** The vector of the photo at [path] (idle work). */
export async function embedPhoto(path: string): Promise<number[]> {
  inHand++;
  try {
    const [v] = await SidekickNative.embedImages(modelPath(EMBEDDER_FILE), [path], EMBED_DIMS);
    return v;
  } finally {
    inHand--;
  }
}
