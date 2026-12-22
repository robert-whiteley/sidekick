/**
 * Whose notifications a clear or a snooze is for, settled after the argument pass (fill-call.ts),
 * in any language: the model reads the request, never a list of words here.
 *
 * The argument pass left the app out of most requests that named one (snooze bench, 22 Dec: 11 of
 * 16 in ten languages), and a call with no app is every notification waiting. Before such a call
 * may mean all of them the request is read twice more:
 * - the one argument is asked for again: the name of the app or person, among the apps that have
 *   notifications waiting and the installed apps the request could mean (app-name matching as for
 *   opening an app, phone-controls-logic.ts matchApp), or as the request writes it, or NONE;
 * - one letter, from the request alone (nothing of the other readings is shown): one app's or
 *   person's, all of them, or something else.
 * A name that is one of the phone's stands. A name the request writes that is none of them stands
 * when the letter says one. All of them stands only when the first says NONE and the letter says
 * all; it then waits on its own card (approval-logic.ts `everything`). Anything else (unsure, at
 * odds, a name from nowhere) asks which app: never the wider call.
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

/**
 * The installed apps the request could mean: each run of up to three of its words is looked up
 * as an app's name the way a request to open an app is (exact, then the start of a label, then
 * inside one), and a label is also taken when the request writes it whole.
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

/**
 * The names the argument may be: the apps with notifications waiting, the people and chats among
 * them that the request writes, and the installed apps the request could mean.
 */
export function candidates(question: string, phone: Notifying): string[] {
  return unique([
    ...phone.waiting.slice(0, MAX_WAITING),
    ...phone.people.filter((p) => writtenIn(question, p)),
    ...appsMeant(question, phone.installed),
  ]);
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
  if (!actsOn(call)) return call;
  // A clear has no length of time: with one, the request is to put them off for that long.
  const args: Record<string, unknown> =
    call.do === 'clear' && typeof call.minutes === 'number' ? { ...call, do: 'snooze' } : call;
  const done = (how: ScopeNote, from?: string) => {
    note?.(how, call);
    const { from: _from, ...rest } = args;
    return from ? { ...rest, from } : rest;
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
  const about = text(args.about);
  const inAbout = about ? names.filter((n) => writtenIn(about, n) || listed(about, [n])) : [];
  if (inAbout.length === 1) return done('name found where "what to find" goes', inAbout[0]);
  const name = await readName();
  if (!name) return done('asked which: no usable name', ASK_WHICH);
  if (name !== 'none' && name.listed) return done('name asked again', name.name);
  const scope = parseScope(await read(scopePrompt(question), SCOPE_SYSTEM, SCOPE_TOKENS));
  if (!scope || scope === 'other') return done('asked which: unsure', ASK_WHICH);
  if (name === 'none')
    return scope === 'all'
      ? done('all, read twice')
      : done('asked which: readings at odds', ASK_WHICH);
  return scope === 'one'
    ? done('name asked again', name.name)
    : done('asked which: readings at odds', ASK_WHICH);
}
