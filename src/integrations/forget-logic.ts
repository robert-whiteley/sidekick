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

/** Nothing saved matches: said plainly, never "forgotten". */
export function nothingToForget(what: string): string {
  return `I have no saved fact about “${what}”, so nothing was forgotten. What was heard while listening can be deleted in Memory.`;
}

export function forgottenLine(n: number, failed: number): string {
  if (!n) return 'Nothing was forgotten.';
  return `Forgot ${count(n)}${failed ? `; ${failed} could not be removed` : ''}.`;
}
