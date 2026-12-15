/**
 * A filled call checked against what its tool is for, before the approval card or the handler
 * sees it (code-side, so the sorter prompt does not grow). Two classes:
 * - a call whose arguments say it does one thing while the words ask another: a question about
 *   the phone's own state ("when does my next one ring?") filled as a set, with no clock time;
 * - a call that asks a tool for something it does not hold: deleting a kind of data (texts,
 *   email, call history) sent to a tool that only reads or clears something else, which would
 *   offer an unrelated action. Those get an honest reply instead of a card.
 * Pure; tested in __tests__/tool-fit-test.ts.
 */

export type Fit = { args: Record<string, unknown> } | { reply: string };

const CLOCK = /^(\d{1,2})[:.](\d{2})$/;
const validClock = (t: unknown): boolean => {
  const m = typeof t === 'string' ? CLOCK.exec(t.trim()) : null;
  return !!m && +m[1] <= 23 && +m[2] <= 59;
};

/** The request is put as a question (a question mark, or an interrogative opening). */
export function isQuestion(question: string): boolean {
  const q = question.trim();
  return /\?\s*$/.test(q) || /^(when|what|which|how|is|are|does|did)\b/i.test(q);
}

/** Kinds of kept data that Sidekick reads or sends but cannot delete, and where that is done. */
const KEPT_DATA: { kind: string; noun: RegExp; where: string }[] = [
  {
    kind: 'messages',
    noun: /\b(messages?|texts?|sms|chats?|conversations?|threads?)\b/i,
    where: 'your Messages app',
  },
  { kind: 'emails', noun: /\b(e-?mails?|inbox)\b/i, where: 'your mail app' },
  { kind: 'call history', noun: /\b(call (history|log)|calls)\b/i, where: 'the Phone app' },
];

const REMOVING = /\b(delet\w*|eras\w*|remov\w*|wip\w*|trash\w*|get rid of|clear\w*)\b/i;
const NOTIFICATIONS = /\b(notifications?|alerts?|banners?)\b/i;

/** Tools that read or clear something other than the kept data above. */
const NOT_A_DELETER = new Set(['missed', 'texts', 'read_messages', 'calls']);

export function fitCall(tool: string, args: Record<string, unknown>, question: string): Fit {
  if (tool === 'alarm') {
    const d = typeof args.do === 'string' ? args.do : '';
    // A set needs a clock time. With none that is valid (the model wrote a word in the time's
    // place) and the words ask a question, it is the next alarm that is asked about.
    if (
      (d === '' || d === 'set') &&
      !validClock(args.time) &&
      isQuestion(question) &&
      !/^(can|could|will|would)\b/i.test(question.trim())
    ) {
      const { time: _t, days: _d, label: _l, ...rest } = args;
      return { args: { ...rest, do: 'next' } };
    }
  }
  if (NOT_A_DELETER.has(tool) && REMOVING.test(question) && !NOTIFICATIONS.test(question)) {
    const hit = KEPT_DATA.find((k) => k.noun.test(question));
    if (hit)
      return {
        reply: `I can’t delete your ${hit.kind}. Sidekick can read them, but they can only be deleted in ${hit.where}.`,
      };
  }
  return { args };
}
