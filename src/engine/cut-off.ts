/**
 * An answer the user talked over or stopped is kept in the chat's history with what was said so
 * far, marked as cut off, so the next turn knows where it ended instead of continuing as if the
 * answer had been heard whole (or never given). Pure; tested in __tests__/voice-chat-test.ts.
 */
export const CUT_OFF_MARK = ' [cut off here: the user spoke over this answer]';

export function cutOffAnswer(text: string): string {
  const t = text.trimEnd();
  return t ? `${t}${CUT_OFF_MARK}` : '';
}
