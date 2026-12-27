/**
 * What a message said while a draft waits tells the app to do with it: one letter (readback-logic.ts
 * SEND_NOW_SYSTEM). Read before the message is sorted (decide.ts) and again by whatever is about to
 * send or change the draft (actions.ts, tools.ts); a reading is kept for the next asking, so that costs one pass.
 * A failed or unclear reading is null: never a send, and no refusal either.
 */
import { SEND_NOW_SYSTEM, sendNowPrompt } from './readback-logic';

export type DraftWord = 'send' | 'not' | 'other';
type Ask = (prompt: string, system: string, maxTokens: number) => Promise<string>;

const WORDS: Record<string, DraftWord> = { A: 'send', B: 'not', C: 'other' };
export const parseDraftWord = (reply: string): DraftWord | null =>
  WORDS[/^[\W_]*([ABC])[\W_]*$/.exec(reply.trim())?.[1] ?? ''] ?? null;

let last: { prompt: string; word: DraftWord } | null = null;

export async function draftWord(draft: string, said: string, ask: Ask): Promise<DraftWord | null> {
  const prompt = sendNowPrompt(draft, said);
  if (last?.prompt === prompt) {
    const { word } = last;
    last = null;
    return word;
  }
  const word = parseDraftWord(await ask(prompt, SEND_NOW_SYSTEM, 2).catch(() => ''));
  if (word) last = { prompt, word };
  return word;
}
