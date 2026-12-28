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
import { marksIn } from '@/memory/moment-words';
import { riskOf } from './approval-logic';
import {
  parseSpokenTime,
  SPOKEN_TIME_SYSTEM,
  SPOKEN_TIME_TOKENS,
  spokenTimePrompt,
} from './spoken-when';

type Args = Record<string, unknown>;
type Ask = (prompt: string, system: string, maxTokens: number) => Promise<string>;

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

const clip = (t: string, n: number) => (t.length > n ? `${t.slice(0, n)}…` : t);
const closedCase = (question: string, card: string) =>
  `Card: ${JSON.stringify(clip(card, 240))}\nMessage: ${JSON.stringify(clip(question, 300))}\nA or B?`;

/** Made up, none of them a bench line. */
const DINNER = 'Dinner with Ana, Saturday 5 December, 8:00 pm to 9:00 pm';
const NOTE = 'Text to Karim: The keys are under the mat';
const BINS = 'Set a reminder\nWhat: take the bins out\nWhen: Monday at 8pm';
const CASES: [string, string, string][] = [
  [DINNER, 'nine would be better', 'A'],
  [DINNER, 'What is the time in Lima?', 'B'],
  [DINNER, 'lieber am Sonntag', 'A'],
  [NOTE, 'Text Lena that I am home', 'B'],
  [NOTE, 'no, say they are with the neighbour', 'A'],
  [DINNER, 'Mets une alarme à neuf heures', 'B'],
  [DINNER, 'at my place instead', 'A'],
  [BINS, 'plutôt mardi', 'A'],
  [BINS, 'How do I get wax out of a carpet?', 'B'],
  [DINNER, '6時に変えて', 'A'],
  [BINS, 'put it back', 'A'],
  [DINNER, 'déjalo para las siete', 'A'],
  [NOTE, 'What does the 9 on my screen mean?', 'B'],
  [DINNER, 'Okay', 'B'],
];

export const CLOSED_SYSTEM =
  'A phone assistant showed a card with something to do, and the card has just been cancelled or ' +
  "carried out. You do not answer messages. You say what the person's next message is, with one " +
  'letter. It may be in any language.\n' +
  'A: it goes on about that card: another time, day, name, place, wording or person for it, or to ' +
  'have it after all. Often only a few words, that leave out what they are about\n' +
  'B: a request or question of its own, complete without the card, or only thanks or an okay\n\n' +
  CASES.map(([card, q, x]) => `${closedCase(q, card)}\n${x}`).join('\n\n');

export const CLOSED_TOKENS = 2;

export const closedPrompt = closedCase;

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
/** The same, with nothing in it other than it was. */
export const CLOSED_SAME = 'That card was cancelled, so here it is again.';
export const CLOSED_ADDED = 'That event is already in your calendar, so here is the change to it.';

/**
 * What the reply changes on a draft that is gone: the draft tool's own reading of it ([args]),
 * with the clock time the reply says read on its own (spoken-when.ts, any language): the argument
 * step wrote none for a German and a Dutch one, and a Japanese one an hour early (24 Dec).
 */
export async function closedArgs(question: string, args: Args | null, ask: Ask): Promise<Args> {
  const got: Args = args ?? {};
  // One time with its minutes in digits ("16h30") is read as it stands; an hour alone may have
  // its half in words beside it ("3時半").
  const digits = marksIn(question).flatMap((k) =>
    k.kind === 'clock' && /\d\D{1,2}\d{2}/.test(question.slice(k.a, k.b)) ? [k.clock] : [],
  );
  if (digits.length === 1) {
    const { h, m: min, half } = digits[0];
    const time = `${h}:${String(min).padStart(2, '0')}`;
    return { ...got, do: 'change', time, ...(half ? { ampm: half } : {}) };
  }
  const wrote = /^(\d{1,2}):(\d{2})$/.exec(String(got.time ?? '').trim());
  const face = wrote && (+wrote[1] * 60 + +wrote[2]) % 720;
  // The time written is the one the request has in digits ("samedi 6 mars à 14 h", said as six).
  if (marksIn(question).some((k) => k.kind === 'clock' && (k.clock.h * 60 + k.clock.m) % 720 === face)) return got; // prettier-ignore
  const said = parseSpokenTime(
    await ask(spokenTimePrompt(question), SPOKEN_TIME_SYSTEM, SPOKEN_TIME_TOKENS).catch(() => ''),
  );
  if (!said) return got;
  // The same place on the clock face: as written, with its half of the day.
  if (face === said.at) return got;
  const time = `${Math.floor(said.at / 60) || 12}:${String(said.at % 60).padStart(2, '0')}`;
  return { ...got, do: 'change', time };
}

/**
 * Whose the message after a closed card is, once the letter above said it is about the card. The
 * letter mixes up a change and a new request of the same kind ("wake me at 7" after a card for an
 * alarm; Pixel 5, 27 Dec), but the sorter, which never sees the card, does not: it picks the card's
 * own tool for a request said in full, and mostly another or none for a few words that change one
 * (closedagain bench, 27 Dec: 24 of 24 requests, 1 of 7 changes, which got the right card too).
 *
 * - refused: the card is given up ("cancel that"). There is nothing to undo.
 * - own: a request of its own. It gets its own card, with nothing of the old one on it.
 * - change: a change to the card.
 */
export async function closedReading(
  c: ClosedCard,
  o: {
    /** The tool the sorter picked for the message alone, or null. */
    pick: string | null;
    /** The card's own pass read the message already (a card that closed as it was written). */
    read: boolean;
    /** Whether the message can be a bare yes or no (decide-logic.ts goneCardMayTake). */
    bare: boolean;
    /** The card's pass: whether the message is its Cancel. */
    refuses: () => Promise<boolean>;
  },
): Promise<'refused' | 'own' | 'change'> {
  if (!c.call) return 'change';
  if (c.how === 'cancelled' && !o.read && o.bare && (await o.refuses())) return 'refused';
  return o.pick === c.call.tool ? 'own' : 'change';
}

/** A call that takes back what the same tool sets at a time (an alarm's cancel, its snooze). */
const takesBack = (tool: string, args: Args) =>
  !!riskOf(tool).timed && !!riskOf(tool).propose && !riskOf(tool, args).propose;

/**
 * The call [c] waited on, with what the reply gives over it; null when it gives nothing new. The
 * reply's own words come after the request's, for what a tool reads in them.
 */
export function changedCall(
  c: { tool?: string; args: Args; question: string },
  got: Args | null,
): Args | null {
  // Its own time not read: asked for, never put on the card.
  if (got?.unsure) return null;
  const said = Object.entries(got ?? {}).filter(
    ([k, v]) => v !== undefined && v !== null && v !== '' && v !== c.args[k],
  );
  if (!said.length) return null;
  // A card that takes an alarm back, and a new time for it with no taking back in the reply: the
  // time is one to set. Kept as a cancel, "make it 8" asked to cancel an alarm at 8 (Pixel 5, 27 Dec).
  const was = c.tool && takesBack(c.tool, c.args) && !got?.do && got?.time ? {} : c.args;
  return { ...was, ...Object.fromEntries(said) };
}

/**
 * Whether the message is a request of its own after all: the sorter picked another thing to set
 * ([pick]), and as a change to the call [c] it gives nothing ([got] null or empty) or keeps nothing.
 */
export function ownAfterAll(
  c: { tool: string; args: Args; question: string },
  got: Args | null,
  pick: string | null,
): boolean {
  if (!pick || pick === c.tool || got?.unsure) return false;
  const to = riskOf(pick);
  const args = changedCall(c, got);
  // Something with a card of its own (an event) only when nothing at all was read as a change.
  return args ? !!to.propose && keepsNothing(c, args) : !!to.propose || (to.risk === 'app' && !!to.own); // prettier-ignore
}

/** Whether [args] keep nothing the closed call had: then the message was no change to it. */
export const keepsNothing = (c: { args: Args }, args: Args): boolean =>
  !Object.entries(c.args).some(([k, v]) => v !== '' && v != null && args[k] === v);

/** Whether [args] only take back what the closed card never did (nothing was set). */
export const undoesClosed = (c: { tool: string; args: Args }, args: Args): boolean =>
  !!riskOf(c.tool, c.args).propose && takesBack(c.tool, args);
