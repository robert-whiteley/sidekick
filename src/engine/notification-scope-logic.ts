/**
 * Whose notifications a clear or a snooze is for, settled after the argument pass (fill-call.ts),
 * in any language: the model reads the request, never a list of words here.
 *
 * The argument pass left the app out of most requests that named one (snooze bench, 22 Dec: 16 of
 * 23 in ten languages), and a call with no app is every notification waiting. Before such a call
 * may mean all of them the request is read twice more:
 * - the one argument is asked for again: the name of the app or person, among the apps that have
 *   notifications waiting and the installed apps the request could mean (app-name matching as for
 *   opening an app, phone-controls-logic.ts matchApp), or as the request writes it, or NONE;
 * - one letter, from the request alone (nothing of the other readings is shown): one app's or
 *   person's, all of them, or something else.
 * A name the request writes stands: one of the phone's, or an app that is not on it (the reply
 * then says none is waiting from it). One of the phone's that the request does not write stands
 * when the letter says one. All of them stands only when no name is read, the letter says all and
 * code finds none of the phone's names in the request either; it then waits on its own card
 * (approval-logic.ts `everything`). Anything else (unsure, at odds, a name from nowhere) asks
 * which app: never the wider call.
 * Tried (snooze bench, 22 Dec, 35 requests in ten languages): the letter alone said "all" for 16
 * of 23 requests that named an app, in three wordings, so it never decides for all by itself; the
 * name with the list was right for 22 of 23, and NONE for 11 of 12 that named none.
 *
 * Settled by code, with no pass: the app written where "what to find" goes (a clear or snooze
 * finds nothing) is the app; a clear for a length of time is a snooze (a clear has no length).
 * A name the pass gave that is no app or person of this phone is asked for once more with the
 * list, and replaced only by one that is.
 *
 * Pure but for the model call it is given, so the app (fill-call.ts) and the benches run the same
 * step; tested in __tests__/notification-scope-test.ts.
 */
import { looksLikeName, nameFromModel } from '@/integrations/name-filter';
import { type LaunchableApp, matchApp, plainName } from '@/integrations/phone-controls-logic';

export type ScopeAsk = (prompt: string, system: string, maxTokens: number) => Promise<string>;

/** What the phone has now: read when the step runs, never kept. */
export type Notifying = {
  /** The apps that have notifications waiting, as the shade names them. */
  waiting: string[];
  /** The people and chats those notifications are from. */
  people: string[];
  /** The labels of the installed apps. */
  installed: string[];
};

const NOTHING: Notifying = { waiting: [], people: [], installed: [] };

/** Written as `from` when the person is to be asked which app: no name, so never "all". */
export const ASK_WHICH = '?';

/** The call acts on the notifications themselves: 'clear' or 'snooze', else null (a summary). */
export const actsOn = (args: Record<string, unknown>): 'clear' | 'snooze' | null =>
  args.do === 'clear' || args.do === 'snooze' ? args.do : null;

const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

/**
 * The question asked in place of the call when its app or person is no usable name (the marker
 * above, or the request copied into the slot): before any card, so no card shows a guess.
 */
export function whichNotifications(
  tool: string,
  args: Record<string, unknown>,
  question: string,
): string | null {
  const act = tool === 'missed' ? actsOn(args) : null;
  if (!act || !text(args.from) || nameFromModel(text(args.from), question)) return null;
  return `Which notifications should I ${act}? Name an app or a person.`;
}

// --- One or all, from the request alone ---

export type Scope = 'one' | 'all' | 'other';

export const SCOPE_SYSTEM =
  'You read whose notifications a request to an assistant is about. Reply with one letter.';

export const SCOPE_TOKENS = 2;

/** The request alone: nothing of the argument pass is shown, so this reading is its own. */
export const scopePrompt = (question: string) =>
  `Request: ${JSON.stringify(question)}
Whose notifications is it about?
A: only those of one app, one person or one chat, which it names
B: the notifications in general, all of them: it names no app, no person and no chat
C: something else, or it is not clear
The letter:`;

const SCOPES: Record<string, Scope> = { A: 'one', B: 'all', C: 'other' };

/** The reply's letter; null when it gave none of the three. */
export function parseScope(reply: string): Scope | null {
  const m = /^[\s"'`*([]*([ABC])(?![a-z])/i.exec(reply.normalize('NFKC'));
  return m ? SCOPES[m[1].toUpperCase()] : null;
}

// --- The name, among the apps it could be ---

/** Writing that puts no spaces between words: a name is found inside the text. */
const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u;

const spaced = (t: string) =>
  ` ${t
    .normalize('NFKD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()} `;

/**
 * Whether the request writes [name]: as whole words, letters and digits of any script, case and
 * accents apart ("Mail" is not in "Gmail"); inside the text where words are not spaced.
 */
export function writtenIn(question: string, name: string): boolean {
  const n = spaced(name);
  if (n.trim().length < 2) return false;
  const q = spaced(question);
  if (q.includes(n)) return true;
  return (
    (UNSPACED.test(name) || UNSPACED.test(question)) &&
    plainName(question).includes(plainName(name))
  );
}

const MAX_WAITING = 10;
const MAX_MEANT = 6;
/** A word of the request this short is not tried as the start of an app's name. */
const MIN_PART = 4;
/** An ending a language puts on a name is at most this long. */
const MAX_ENDING = 3;

/** A name with an ending the language puts on it ("z Messengera"): a word starts with the label. */
const withEnding = (words: string[], label: string) => {
  const l = plainName(label);
  return (
    l.length >= MIN_PART &&
    words.some((w) => w.startsWith(l) && w.length > l.length && w.length - l.length <= MAX_ENDING)
  );
};

/** The request writes [name] whole, or as a word with a short ending. */
export const evident = (question: string, name: string) =>
  writtenIn(question, name) || withEnding(spaced(question).trim().split(' '), name);

/**
 * The installed apps the request could mean: each run of up to three of its words is looked up
 * as an app's name the way a request to open an app is (exact, then the start of a label, then
 * inside one); a label is also taken when the request writes it whole, or with a short ending.
 */
export function appsMeant(question: string, installed: string[]): string[] {
  const apps: LaunchableApp[] = installed.map((label) => ({ label, pkg: label }));
  const words = spaced(question).trim().split(' ').filter(Boolean);
  const out = new Set<string>();
  for (const label of installed) if (writtenIn(question, label)) out.add(label);
  for (let n = 3; n >= 1; n--)
    for (let i = 0; i + n <= words.length; i++) {
      const part = words.slice(i, i + n).join(' ');
      if (plainName(part).length < MIN_PART) continue;
      const hit = matchApp(part, apps);
      if (hit) out.add(hit.label);
    }
  for (const label of installed) if (withEnding(words, label)) out.add(label);
  return [...out].slice(0, MAX_MEANT);
}

const unique = (names: string[]) => {
  const seen = new Set<string>();
  return names.filter((n) => {
    const k = plainName(n);
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
};

/** The list shown is at least this long where the phone has that many apps. */
const MIN_NAMES = 6;

/**
 * The names the argument may be: the apps with notifications waiting, the people and chats among
 * them that the request writes, and the installed apps the request could mean. A short list is
 * filled up with other installed apps: with no list at all the reading copied the request back
 * for 8 of 12 requests that named no app, and with one it said NONE for 11 of 12 (snooze bench,
 * 22 Dec). A name taken from the list that the request does not write never stands by itself
 * (settledNotifications).
 */
export function candidates(question: string, phone: Notifying): string[] {
  const own = unique([
    ...phone.waiting.slice(0, MAX_WAITING),
    ...phone.people.filter((p) => writtenIn(question, p)),
    ...appsMeant(question, phone.installed),
  ]);
  return own.length >= MIN_NAMES ? own : unique([...own, ...phone.installed]).slice(0, MIN_NAMES);
}

export const NAME_SYSTEM =
  'You find the one app or person whose notifications a request is about. Reply with that name only, or NONE.';

export const NAME_TOKENS = 12;

export const namePrompt = (question: string, names: string[]) =>
  `Request: ${JSON.stringify(question)}${
    names.length ? `\nApps and people on this phone it could mean: ${names.join(', ')}` : ''
  }
The one app or person whose notifications the request is about: ${
    names.length
      ? 'the name from that list when the request means it, otherwise the name as the request writes it'
      : 'the name as the request writes it'
  }. Reply NONE when the request names no app and no person.`;

/** The name of the list that [said] is, found the way an app is found by name; else undefined. */
export function listed(said: string, names: string[]): string | undefined {
  return (
    names.find((n) => plainName(n) === plainName(said)) ??
    matchApp(
      said,
      names.map((label) => ({ label, pkg: label })),
    )?.label
  );
}

/**
 * The reply read against the list and the request: 'none' when it says no app or person is named;
 * the listed name it gives; the name as written when the request holds it (`listed` false); null
 * when it is neither (a name from nowhere: unsure).
 */
export function parseName(
  reply: string,
  question: string,
  names: string[],
): 'none' | { name: string; listed: boolean } | null {
  const said = reply
    .trim()
    .split('\n')[0]
    .replace(/^["'“”‘’`「『]+|["'“”‘’`」』.。]+$/gu, '')
    .trim();
  if (!said) return null;
  if (/^none$/i.test(said)) return 'none';
  if (!looksLikeName(said)) return null;
  const one = listed(said, names);
  if (one) return { name: one, listed: true };
  return writtenIn(question, said) ? { name: said, listed: false } : null;
}

// --- The step ---

/** What the step did, for the log and the benches: never a word of the request. */
export type ScopeNote =
  | 'named by the fill'
  | 'named by the fill, asked again'
  | 'name found where "what to find" goes'
  | 'all, read twice'
  | 'name asked again'
  | 'asked which: unsure'
  | 'asked which: readings at odds'
  | 'asked which: no usable name';

/**
 * Only a snooze has a length of time. With one, a clear is to put them off for that long, and so is
 * a call that says no operation, or a summary of one app's with no time it starts from (snooze
 * bench, 22 Dec: "mute <app> for 30 minutes" came back as the app and the minutes alone).
 */
function withLength(call: Record<string, unknown>): Record<string, unknown> {
  if (typeof call.minutes !== 'number' || call.do === 'snooze') return call;
  const summary = call.do === 'summary' && (!text(call.from) || call.since !== undefined);
  return summary ? call : { ...call, do: 'snooze' };
}

/**
 * A checked `missed` call with whose notifications settled. A summary comes back as it is, and so
 * does a clear or snooze whose app or person is one of the phone's, with no model call.
 */
export async function settledNotifications(
  question: string,
  call: Record<string, unknown>,
  ask: ScopeAsk,
  notifying?: () => Promise<Notifying> | Notifying,
  note?: (how: ScopeNote, before: Record<string, unknown>) => void,
): Promise<Record<string, unknown>> {
  const args = withLength(call);
  if (!actsOn(args)) return call;
  const about = text(args.about);
  const done = (how: ScopeNote, from?: string) => {
    note?.(how, call);
    const { from: _from, about: _about, ...rest } = args;
    // What to find means nothing to a clear or snooze: it goes when the app is known.
    return from ? { ...rest, from } : { ...rest, ...(about ? { about } : {}) };
  };
  const read = (prompt: string, system: string, tokens: number) =>
    ask(prompt, system, tokens).catch(() => '');
  const phone = await Promise.resolve()
    .then(() => notifying?.() ?? NOTHING)
    .catch(() => NOTHING);
  const names = candidates(question, phone);
  const readName = async () =>
    parseName(await read(namePrompt(question, names), NAME_SYSTEM, NAME_TOKENS), question, names);
  const given = text(args.from);
  if (given) {
    // One of the phone's, or nothing known of the phone to hold it against: it stands.
    const known = listed(given, names);
    if (known || !names.length) return done('named by the fill', known ?? given);
    const again = await readName();
    return again && again !== 'none' && again.listed
      ? done('named by the fill, asked again', again.name)
      : done('named by the fill', given);
  }
  // The app written as what to find: the one name of the phone's it holds.
  const inAbout = about ? names.filter((n) => writtenIn(about, n) || listed(about, [n])) : [];
  if (inAbout.length === 1) return done('name found where "what to find" goes', inAbout[0]);
  // The names of the phone's that code finds in the request's own words: any of them, and those
  // that have notifications waiting (written whole, or with a short ending).
  const seen = unique([
    ...names.filter((n) => evident(question, n)),
    ...appsMeant(question, [...phone.waiting, ...phone.installed]),
  ]);
  const waitingSeen = [...phone.waiting, ...phone.people].some((n) => evident(question, n));
  const name = await readName();
  if (!name) return done('asked which: no usable name', ASK_WHICH);
  // A name the request writes: one of the phone's, or an app that is not on it (never all).
  if (name !== 'none' && (!name.listed || seen.includes(name.name)))
    return done('name asked again', name.name);
  const scope = parseScope(await read(scopePrompt(question), SCOPE_SYSTEM, SCOPE_TOKENS));
  if (!scope || scope === 'other') return done('asked which: unsure', ASK_WHICH);
  // One of the phone's that the request does not write (another word for it, or a guess from the
  // list): it stands only when the letter says the request is about one.
  if (name !== 'none')
    return scope === 'one'
      ? done('name asked again', name.name)
      : done('asked which: readings at odds', ASK_WHICH);
  // No name read. All of them stands when the letter says so and the request writes the name of
  // nothing that has notifications waiting.
  if (scope === 'all')
    return waitingSeen ? done('asked which: readings at odds', ASK_WHICH) : done('all, read twice');
  // The letter says one: the one name of the phone's that code finds, or the person is asked.
  return seen.length === 1
    ? done('name asked again', seen[0])
    : done('asked which: readings at odds', ASK_WHICH);
}
