/**
 * The look through the camera's pictures that Sidekick makes by itself, behind an answer that left
 * a question about something seen open (sight-claim.ts putRight). Until this, the person was told
 * that there are pictures and to ask again (main emulator runs, 28 Dec: 0 of 7 on the desk video).
 *
 * Every model pass is a background one: it waits until the answer is written and spoken, and the
 * person's next question stops it. A look cut short is made again from the start once that question
 * is answered, never finished from half of it: a check that was stopped would read as "not in this
 * picture". Pure but for what it is given. Tested in __tests__/look-back-test.ts.
 */
import type { LookAsk, RecallResult } from '@/memory/recall';
import { lookArgs, type LookArgs } from '@/memory/recall-logic';

/** [found]: some picture matched; else [text] says that none did. */
export type LookedBack = { text: string; found: boolean; recall: RecallResult };

/** How often a look cut short by the next question is made again. */
export const LOOK_AGAIN = 3;

/** What the look is for: the arguments the model filled, always among the pictures kept. */
export function backArgs(question: string, filled: unknown): LookArgs {
  const a = lookArgs(filled);
  // With nothing to find, no time and no line heard, a look has nothing to go by: the question is
  // searched for as it stands.
  const thing = a.thing || (a.when || a.during ? '' : question.trim().slice(0, 200));
  return { ...a, thing, earlier: true };
}

/**
 * Whether an answer is read behind itself for a question about something seen (sight-claim.ts
 * putRight), and by which reading: 'any', or 'surely' (the narrower one alone) where a tool or a
 * picture answered already. Null: not read.
 *  - A tool that only reads (the record of what Sidekick did) can answer a question it does not
 *    hold the answer to; one that acts did what was asked.
 *  - The last view, with no camera open, may miss what a picture before it shows; a photo sent, an
 *    open camera or a look through the pictures already made is what the question is about.
 */
export function readBehind(o: {
  tool: 'none' | 'read' | 'acted';
  /** The picture the answer was written from; 'chat': the chat's own, given again to a reply. */
  picture: 'none' | 'chat' | 'last view' | 'other';
}): 'any' | 'surely' | null {
  if (o.tool === 'acted' || o.picture === 'other') return null;
  return o.tool === 'read' || o.picture === 'last view' ? 'surely' : 'any';
}

export async function lookBack(
  question: string,
  o: {
    /** One background pass; throws when it was stopped. */
    ask: LookAsk;
    /** The look tool's arguments for the question, or null. */
    fill: (ask: LookAsk) => Promise<unknown>;
    recall: (look: LookArgs, ask: LookAsk) => Promise<RecallResult>;
    /** The answer written from what was found. */
    write: (found: RecallResult, ask: LookAsk) => Promise<string>;
    /** Nobody waits for it any more (a new chat, a locked phone). */
    gone: () => boolean;
  },
): Promise<LookedBack | null> {
  for (let i = 0; i < LOOK_AGAIN && !o.gone(); i++) {
    let cut = false;
    const ask: LookAsk = async (...args) => {
      if (cut) throw new Error('the look was cut short');
      try {
        return await o.ask(...args);
      } catch (e) {
        cut = true;
        throw e;
      }
    };
    const filled = await o.fill(ask).catch(() => null);
    if (cut) continue;
    const recall = await o.recall(backArgs(question, filled), ask).catch(() => null);
    if (cut || !recall) continue;
    const text = (await o.write(recall, ask).catch(() => '')).trim();
    if (cut || !text) continue;
    return o.gone() ? null : { text, found: !recall.none && recall.count !== 0, recall };
  }
  return null;
}
