/**
 * The prompt the video bench gives the model for a question and its frames. This default is the
 * baseline of the camera answer as the app has it today (a short system prompt, the frames, the
 * question). Area D's rebuilt look/recall prompts replace it: point VIDEO_PROMPTS at a module that
 * exports buildPrompt(q, ctx) with the same shape, and the same table scores them.
 */
import type { Q } from './questions';

export type Built = { system: string; prompt: string; maxTokens: number };

export const BASELINE_SYSTEM =
  'You answer questions about pictures from the phone camera. Be brief and plain. Copy any text ' +
  'you read exactly as written. Say when you cannot tell or when something is hidden. Never ' +
  'name an object, a place or a time that is not in the pictures or the lines given.';

export function buildPrompt(q: Q): Built {
  const heard = q.lines?.length
    ? `Heard around then: ${q.lines.map((l) => `"${l.text}"`).join(' ')}\n`
    : '';
  const many =
    q.frames.length > 1 ? `These ${q.frames.length} pictures are a second or two apart.\n` : '';
  return { system: BASELINE_SYSTEM, prompt: `${many}${heard}${q.ask}`, maxTokens: 140 };
}
