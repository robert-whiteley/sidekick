/**
 * Forgetting a saved fact by asking ("Forget my locker code"): the words of the confirmation card
 * and of the reply. Nothing is said to be forgotten until the card is tapped and the delete ran.
 * Pure; tested in __tests__/forget-test.ts.
 */

const quoted = (facts: string[], max = 5) => {
  const shown = facts.slice(0, max).map((f) => `“${f}”`);
  const more = facts.length - shown.length;
  return `${shown.join(', ')}${more > 0 ? ` and ${more} more` : ''}`;
};

const count = (n: number) => `${n} saved fact${n === 1 ? '' : 's'}`;

/** The confirmation card: exactly what and how many. */
export function forgetCard(facts: string[]): { card: string; button: string } {
  return {
    card: `Forget ${count(facts.length)}: ${quoted(facts, 8)}? This can’t be undone.`,
    button: facts.length === 1 ? 'Forget' : `Forget ${facts.length}`,
  };
}

/** The reply while the card waits: nothing is forgotten yet. */
export function forgetAsk(facts: string[]): string {
  return `That is ${count(facts.length)}: ${quoted(facts)}. Tap Forget below to remove ${facts.length === 1 ? 'it' : 'them'}.`;
}

/**
 * Several saved facts fit the request: each has a card of its own, and none is removed until its
 * card is tapped. Never one card for all of them: the request asked for one.
 */
export function forgetWhich(facts: string[]): string {
  return `${facts.length} saved facts match that: ${quoted(facts)}. Nothing is forgotten yet: tap Forget on the one you mean.`;
}

/** Asked to forget everything, where the settings tool's sheet is not at hand: said, with the way. */
export const FORGET_ALL_WHERE =
  'Nothing was deleted. To delete all that Sidekick keeps, open Settings, Data, Delete everything.';

/** The request names no saved fact (a "forget it", or a thing never saved): said plainly. */
export const NOTHING_NAMED =
  'Nothing was forgotten: no saved fact matches that. To forget one, say what it is about, or remove it in Memory.';

/** Told to forget "that" with nothing it can mean: asked, and nothing is removed. */
export const FORGET_WHICH =
  'Which saved fact should I forget? Nothing is forgotten yet. Say what it is about, or remove it in Memory.';

/** Nothing saved matches: said plainly, never "forgotten". */
export function nothingToForget(what: string): string {
  return `I have no saved fact about “${what}”, so nothing was forgotten. What was heard while listening can be deleted in Memory.`;
}

export function forgottenLine(n: number, failed: number): string {
  if (!n) return 'Nothing was forgotten.';
  return `Forgot ${count(n)}${failed ? `; ${failed} could not be removed` : ''}.`;
}

/**
 * How long after saved facts were forgotten the answer is told so. Asked about one again, the
 * model, with the forget exchange still in its chat and nothing kept, said "I do not have access
 * to your personal information" (phone, vc17), as if it never kept anything.
 */
export const FORGOTTEN_NOTE_MS = 60 * 60_000;

/** For the answer's prompt while a forget is recent: that something is gone (never what). */
export const FORGOTTEN_NOTE =
  'Some saved facts were deleted at the user’s request a moment ago and are no longer kept. ' +
  'Asked about one, say you don’t have that saved any more, in one sentence.\n';

let forgottenAt: number | null = null;

/** Saved facts were just forgotten (the card was tapped and the delete ran). */
export function noteForgotten(at: number) {
  forgottenAt = at;
}

/** The answer's line about a recent forget at [now], or '' when there was none lately. */
export function forgottenNote(now: number): string {
  if (forgottenAt == null) return '';
  const since = now - forgottenAt;
  return since >= 0 && since < FORGOTTEN_NOTE_MS ? FORGOTTEN_NOTE : '';
}
