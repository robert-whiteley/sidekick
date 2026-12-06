/**
 * "What do you know about me?" (show_saved, the facts page): everything kept about the owner in
 * one reply, written in code from the counts so nothing is left out or made up: every saved fact
 * as said, what waits for a yes, what else is kept and where it is shown, and how to take
 * something out again.
 */
export type AboutYou = {
  /** The saved facts, newest first. */
  saved: string[];
  /** Facts Sidekick suggested that wait for the owner's yes (not used in answers yet). */
  suggested: number;
  people: number;
  todos: number;
  notes: number;
  /** Everything in memory: heard lines, questions and answers, photos, imported items. */
  moments: number;
};

/** Facts listed in full up to this many; the rest are on the Memory page. */
export const FACTS_LISTED = 30;

const n = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

export function aboutYou(a: AboutYou): string {
  const shown = a.saved.slice(0, FACTS_LISTED);
  const more = a.saved.length - shown.length;
  const facts = a.saved.length
    ? `Facts I have saved about you (${a.saved.length}):\n${shown.map((f) => `- ${f}`).join('\n')}` +
      (more > 0 ? `\n- and ${more} more in Memory` : '')
    : 'I have no facts saved about you yet. Tell me one with “remember that …”.';
  const waiting = a.suggested
    ? `\n${n(a.suggested, 'suggested fact')} from what you said ${a.suggested === 1 ? 'waits' : 'wait'} for your yes in Memory; I don’t use ${a.suggested === 1 ? 'it' : 'them'} until then.`
    : '';
  const also = [
    a.people ? n(a.people, 'person', 'people') : '',
    a.todos ? n(a.todos, 'to-do') : '',
    a.notes ? n(a.notes, 'note') : '',
    a.moments ? `${n(a.moments, 'memory', 'memories')} (things said, asked, seen or imported)` : '',
  ].filter(Boolean);
  const kept = also.length ? `\nAlso kept on this phone: ${also.join(', ')}.` : '';
  return (
    `${facts}${waiting}${kept}\n` +
    'To take something out, say “forget …” (I ask before removing it), or open Memory to change or delete anything.'
  );
}
