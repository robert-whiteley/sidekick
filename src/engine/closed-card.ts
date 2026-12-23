/**
 * The card that has just gone from the chat: cancelled, closed because the person wrote again, or
 * already carried out. The next message may still change it ("make it half past four"): with no
 * card waiting, such words were sorted as a request of their own and opened a web search
 * (emulator, 23 Dec). What was on the card is state, never read from the words; whether the next
 * message is about it is one letter from the model, in any language, asked only for that one
 * message. Its yes ends here: the card is made again with the change, for a tap, or it is said
 * why it cannot be (assistant.ts). It never goes on to a search.
 *
 * In memory only, one card at a time. Tested in __tests__/closed-card-test.ts.
 */
type Args = Record<string, unknown>;

export type ClosedCard = {
  /** What was on it, in words, for the model. */
  text: string;
  how: 'cancelled' | 'done';
  /** The draft it was (actions.ts drafts), or the tool call that waited for OK (approvals.ts). */
  draft?: string;
  call?: { tool: string; args: Args; question: string };
};

/** How long after it went the next message may be about it. */
export const CLOSED_MS = 5 * 60_000;

let last: (ClosedCard & { at: number }) | null = null;

export const closedCard = {
  set(c: ClosedCard, now = Date.now()) {
    last = { ...c, at: now };
  },
  /** The card, for one message only; null when there is none, or it is too long ago. */
  take(now = Date.now()): ClosedCard | null {
    const c = last;
    last = null;
    return c && now - c.at <= CLOSED_MS ? c : null;
  },
  clear() {
    last = null;
  },
};

export const CLOSED_SYSTEM =
  'A phone assistant showed a card (an event, a message, a call, a reminder or another thing to ' +
  'do), and the card is gone now: it was cancelled or already done. You do not answer messages. ' +
  "You say what the person's next message is, in whatever language it is written.\n" +
  'A: it speaks of what was on that card: to have a part of it otherwise (its day or time, its ' +
  'name, its place, its words, who it goes to), or to have it after all. It makes sense only ' +
  'together with the card.\n' +
  'B: it asks for something of its own: a question, a search, another task, or anything that is ' +
  'complete without the card.\n' +
  'One letter.';

export const CLOSED_TOKENS = 2;

export const closedPrompt = (question: string, card: string) => {
  const clip = (t: string, n: number) => (t.length > n ? `${t.slice(0, n)}…` : t);
  return `Card: ${JSON.stringify(clip(card, 240))}\nMessage: ${JSON.stringify(clip(question, 300))}\nA or B?`;
};

/** True: about the card; false: something of its own; null: no clear letter. */
export function parseClosed(reply: string): boolean | null {
  const m = /^[\s"'`*([]*([AB])(?![a-z])/i.exec(reply.normalize('NFKC'));
  return m ? m[1].toUpperCase() === 'A' : null;
}

/** Said when the card cannot be made again from what was said. */
export const CLOSED_ASK =
  'That card was cancelled, so there is nothing left to change. Say the whole thing as you want it and I’ll make a new card.';
export const CLOSED_DONE =
  'That is already done, so the card can’t be changed any more. Say the whole thing as you want it and I’ll make a new card.';
export const CLOSED_GONE = 'That card is already gone: nothing was added or sent.';
/** Before the card made again. */
export const CLOSED_AGAIN = 'That card was cancelled, so here it is again with your change.';
export const CLOSED_ADDED = 'That event is already in your calendar, so here is the change to it.';

/**
 * The call [c] waited on, with what the reply gives over it; null when it gives nothing new. The
 * reply's own words come after the request's, for what a tool reads in them.
 */
export function changedCall(c: { args: Args; question: string }, got: Args | null): Args | null {
  const said = Object.entries(got ?? {}).filter(
    ([k, v]) => v !== undefined && v !== null && v !== '' && v !== c.args[k],
  );
  return said.length ? { ...c.args, ...Object.fromEntries(said) } : null;
}
