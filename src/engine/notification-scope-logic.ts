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
 * - whom they are from, copied out of the request alone (nothing of the other readings is
 *   shown), or ALL. Code holds the copy against the request: words it does not write are no
 *   reading.
 * A name the request writes stands: one of the phone's, or an app that is not on it (the reply
 * then says none is waiting from it). One of the phone's that the request does not write (its name
 * in another language) stands when the copy found a name too. All of them stands only when no
 * name is read, the copy says all and code finds none of the phone's names in the request either;
 * a copy of words the request does not write is replaced by one letter (one, or all). It then waits on its own card
 * (approval-logic.ts `everything`). Anything else (unsure, at odds, a name from nowhere) asks
 * which app: never the wider call.
 * Tried (snooze bench, 22 Dec, 35 requests in ten languages): the letter alone said "all" for 16
 * of 23 requests that named an app, in three wordings, so it never decides for all by itself; the
 * name with the list was right for 22 of 23, and NONE for 11 of 12 that named none. Beside the
 * name it still turned everything from an app that is not on the phone into all, and asked which
 * app when the request wrote the app's name in its own language (emulator, 23 Dec); worked cases
 * leaned it the other way. The copy found the name for each app not on the phone.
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
  if (act === 'snooze' && typeof args.minutes !== 'number')
    return 'Which notifications should I snooze, and for how long? Name an app or a person, or say all.';
  return `Which notifications should I ${act}? Name an app or a person.`;
}

// --- A snooze that became something else ---

const letters = (v: string) =>
  v
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '');

const holdCase = (request: string) => `Request: ${JSON.stringify(request)}\nLetter:`;

/** Made up; none is a bench line. */
const HOLD_CASES: [string, string][] = [
  ['Keep every ping away for 5 minutes', 'A'],
  ['Schieb den Wecker um 5 Minuten', 'B'],
  ['Halt alles, was reinkommt, eine Stunde zurück', 'A'],
  ['Remind me in an hour to stretch', 'B'],
  ['Mets les alertes de Mail en attente', 'A'],
  ['Wake me 5 minutes later', 'B'],
  ['Pospón los avisos de Reloj media hora', 'A'],
  ['Zet een timer van 5 minuten', 'B'],
  ['Pausa per gli avvisi di Calendario', 'A'],
  ['Sposta la riunione alle 5', 'B'],
  ['Mute the Phone app for a while', 'A'],
  ['Powiadom mnie o 5, że mam zadzwonić', 'B'],
  ['お知らせは全部あとで', 'A'],
  ['5分後にもう一度鳴らして', 'B'],
  ['Alle Meldungen vorlesen', 'C'],
  ['Wipe the whole list of alerts', 'C'],
];

/**
 * Whether a request filled as something to do later is one to hold notifications back. The wider
 * question about notifications (decide-logic.ts NOTIFIED_SYSTEM) names alarms, timers and
 * reminders in its "anything else", and said so for each of these ("all alerts away for 10
 * minutes", "snooze the Clock app": 5 of 5, probe, 24 Dec).
 */
export const HOLD_SYSTEM =
  'You read what a request to a phone assistant wants put off or kept quiet, in any language. One letter.\n' +
  'A: notifications, alerts or messages coming in, all of them or those of an app it names (also the clock, calendar or phone app)\n' +
  'B: an alarm, a timer, a reminder or an event itself: set, moved or put off; or a thing I have to do\n' +
  'C: anything else\n\n' +
  HOLD_CASES.map(([q, letter]) => `${holdCase(q)} ${letter}`).join('\n\n');

export const HOLD_TOKENS = 2;

export const holdPrompt = (question: string) => holdCase(question.slice(0, 300));

/** True: notifications; false: something else; null: no clear letter. */
export function parseHold(reply: string): boolean | null {
  const m = /^[\s"'`*([]*([ABC])(?![a-z])/i.exec(reply.normalize('NFKC'));
  return m ? m[1].toUpperCase() === 'A' : null;
}

/** Made up; none is a bench line. Both name notifications that wait, a word either may use. */
const LATER_CASES: [string, string][] = [
  ['Wipe the whole list of alerts', 'B'],
  ['Hide every ping for an hour', 'A'],
  ['Alle Meldungen löschen', 'B'],
  ['Alle Hinweise auf später', 'A'],
  ['Vide les alertes en attente', 'B'],
  ['Repousse toutes les alertes', 'A'],
  ['Quita los avisos que tengo ahí esperando', 'B'],
  ['Pausa todos los avisos', 'A'],
  ['Togli gli avvisi in sospeso', 'B'],
  ['Tieni in sospeso ogni avviso', 'A'],
  ['全部の通知を消して', 'B'],
  ['お知らせは全部あとで', 'A'],
];

/**
 * Whether a clear of all of them is one to put off. The question above has only "about
 * notifications" for both, and made a snooze of "Clear all my notifications" (snooze bench, 27 Dec).
 */
export const LATER_SYSTEM =
  'You read what a request wants done with all the notifications on a phone, in any language. One letter.\n' +
  'A: put off for a while and shown again later (snooze, pause, postpone)\n' +
  'B: gone for good (clear, delete, dismiss), also those that are waiting now; or anything else\n\n' +
  LATER_CASES.map(([q, letter]) => `${holdCase(q)} ${letter}`).join('\n\n');

/** From this share of the request on, what a reminder or routine is to say is the request itself. */
const WHOLE_SHARE = 0.7;

const wholeRequest = (question: string, said: unknown) => {
  const q = letters(question);
  const t = letters(text(said));
  return !!t && q.includes(t) && t.length >= q.length * WHOLE_SHARE;
};

/**
 * Whether a timer's request names one of the phone's apps: "snooze the Clock app for 10 minutes"
 * was a timer of 10 minutes, with nothing odd in the call itself (probe, 23 Dec).
 */
export const namesAnApp = (question: string, phone: Notifying) =>
  [...phone.waiting, ...phone.installed].some((label) => evident(question, label));

/** The hour of an alarm's filled time is a number the request says ("7", "19:30"). */
const hourSaid = (question: string, time: unknown) => {
  const h = Number(/^(\d{1,2})/.exec(text(time))?.[1] ?? NaN);
  const said = (question.normalize('NFKC').match(/\d+/g) ?? []).map(Number);
  return !said.length || said.some((n) => n === h || n % 12 === h % 12);
};

/**
 * Whether a filled call has the look of a request to put notifications off that was taken for
 * something else to do later: a reminder or a routine whose text is the request itself ("Alle
 * Hinweise 10 Minuten weg"), an alarm snoozed, with no time, or at an hour the request does not
 * say (now and the length added up), a timer with no length, an event moved to no time (probes,
 * 23 Dec). By the call alone, in any language, so an ordinary alarm, timer or reminder takes no
 * pass more; what it asks of the model is whether the request is about notifications (fillCall).
 * One that repeats puts nothing off: "every day at 18:49 add Eve to my contacts" was read as
 * notifications kept quiet, and nothing was set (emulator, 28 Dec, sa-routine).
 */
export function mayBeSnooze(
  tool: string,
  args: Record<string, unknown>,
  question: string,
): boolean {
  const does = text(args.do);
  switch (tool) {
    case 'reminder':
      return !text(args.repeat) && wholeRequest(question, args.what);
    case 'todo_list':
      return does === 'add' && wholeRequest(question, args.title);
    case 'routine':
      return (!does || does === 'add') && wholeRequest(question, args.instruction);
    case 'alarm':
      if (does === 'snooze') return true;
      return (!does || does === 'set') && (!text(args.time) || !hourSaid(question, args.time));
    case 'timer':
      return (!does || does === 'set') && typeof args.minutes !== 'number';
    case 'move_event':
      return !text(args.title) && !text(args.place);
    default:
      return false;
  }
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

// --- Whom they are from, copied out of the request ---

const fromCase = (request: string) => `Request: ${JSON.stringify(request)}\nFrom:`;

/** Made up; every one of them, and every one from one app or person. */
const FROM_CASES: [string, string][] = [
  ['Lösche die Hinweise vom Wecker', 'Wecker'],
  ['Clear the lot', 'ALL'],
  ['Quita todos los avisos', 'ALL'],
  ['Vide tout ce que Spotify a envoyé', 'Spotify'],
  ['Wis al mijn meldingen', 'ALL'],
  ['Nasconde le notifiche della Fotocamera', 'Fotocamera'],
  ['Alles Neue kurz stumm', 'ALL'],
  ['Get rid of whatever Ben sent', 'Ben'],
  ['全部の通知を消して', 'ALL'],
  ['ラジオの通知を消して', 'ラジオ'],
  ['Efface toutes mes notifications', 'ALL'],
  ['Wyczyść wszystko z Mapy', 'Mapy'],
];

export const FROM_SYSTEM =
  'You find whose notifications a request is about. Copy the name of the one app, person or chat ' +
  'they are from, as the request writes it. Reply ALL when it names none.\n\n' +
  FROM_CASES.map(([q, name]) => `${fromCase(q)} ${name}`).join('\n\n');

export const FROM_TOKENS = 12;

export const fromPrompt = (question: string) => fromCase(question);

/** A name is at most this much of the request's own words: more is the request copied back. */
const MAX_COPIED = 4;

/**
 * The copy held against the request: 'all', the name when the request writes it, 'unsure' when the
 * request itself was copied back (it may well name an app), or null for words it does not write.
 */
export function parseFrom(
  reply: string,
  question: string,
): 'all' | 'unsure' | { name: string } | null {
  const said = reply
    .trim()
    .split('\n')[0]
    .replace(/^From:\s*/, '')
    .replace(/^["'“”‘’`「『]+|["'“”‘’`」』.。]+$/gu, '')
    .trim();
  if (said === 'ALL') return 'all';
  if (!said || !evident(question, said)) return null;
  const words = spaced(said).trim().split(' ').length;
  const whole = plainName(said).length * 2 > plainName(question).length;
  return words > MAX_COPIED || whole || !looksLikeName(said) ? 'unsure' : { name: said };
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

// --- One app under two names ---

const englishCase = (name: string) => `Name: ${name}\nEnglish:`;

/** Made up: plain words that are apps, and names that stay as they are. */
const ENGLISH_CASES: [string, string][] = [
  ['Taschenlampe', 'Flashlight'],
  ['Skype', 'Skype'],
  ['Notizen', 'Notes'],
  ['Evernote', 'Evernote'],
  ['天気', 'Weather'],
  ['Deezer', 'Deezer'],
  ['Dateien', 'Files'],
  ['Tomek', 'Tomek'],
  ['Correo', 'Mail'],
  ['Pinterest', 'Pinterest'],
  ['Horloge', 'Clock'],
  ['Threema', 'Threema'],
];

/**
 * An app's name in English: code then holds two names against each other. Asked outright whether
 * two names are one app, the model said so of 11 of 14 pairs that were not (WhatsApp and Messages);
 * this way 32 of 35 pairs were right, and none that were two apps came out as one (probe, 23 Dec).
 */
export const ENGLISH_SYSTEM =
  'You give the name of a phone app in English. A plain word is translated (calculator, messages, clock). A brand name or a person’s name stays as it is.\n\n' +
  ENGLISH_CASES.map(([name, english]) => `${englishCase(name)} ${english}`).join('\n\n');

export const ENGLISH_TOKENS = 8;

/** The reply without the words it repeats in front ("English: Camera"), a plural as one. */
const englishName = (reply: string) =>
  plainName(reply.trim().split('\n')[0].split(/[:：]/).pop() ?? '').replace(/s$/, '');

/**
 * The app of the phone's ([labels]) that [written] is by its name in English, or [guess] when both
 * have one name in English (a phone that shows its apps in another language); else undefined.
 */
async function sameApp(
  written: string,
  guess: string | undefined,
  labels: string[],
  read: (prompt: string, system: string, tokens: number) => Promise<string>,
): Promise<string | undefined> {
  const english = async (name: string) =>
    englishName(await read(englishCase(name), ENGLISH_SYSTEM, ENGLISH_TOKENS));
  const name = await english(written);
  if (!name) return undefined;
  const shown = labels.find((l) => englishName(l) === name);
  if (shown) return shown;
  return guess && (await english(guess)) === name ? guess : undefined;
}

// --- The step ---

/** What the step did, for the log and the benches: never a word of the request. */
export type ScopeNote =
  | 'named by the fill'
  | 'named by the fill, asked again'
  | 'named by the fill, in another language'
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
  /** [held]: read as one to put notifications off; [moved]: another tool's pick moved here. */
  { held, moved }: { held?: boolean; moved?: boolean } = {},
): Promise<Record<string, unknown>> {
  let args = withLength(call);
  const putOff = async (system = HOLD_SYSTEM) =>
    parseHold(await ask(holdPrompt(question), system, HOLD_TOKENS).catch(() => '')) === true;
  // Filled as told or cleared, where it is to be put off: read as that already (held), or one letter
  // asked of a summary with a length or one that came here from a routine (moved). A plain summary
  // takes no pass more (probes, 24 Dec).
  const told = args.do === 'summary';
  const unsure =
    told && (typeof args.minutes === 'number' || (moved && !text(args.from) && !text(args.about)));
  if ((held && (told || args.do === 'clear')) || (unsure && (await putOff()))) {
    const { since: _since, ...rest } = args;
    args = { ...rest, do: 'snooze' };
  }
  if (!actsOn(args)) return call;
  const about = text(args.about);
  const done = (how: ScopeNote, from?: string) => {
    note?.(how, call);
    const { from: _from, about: _about, ...rest } = args;
    // What to find means nothing to a clear or snooze: it goes when the app is known.
    return from ? { ...rest, from } : { ...rest, ...(about ? { about } : {}) };
  };
  // A clear of all of them cannot be undone: it is read once for whether they are to be put off
  // ("Schlummern für alle Benachrichtigungen" was filled as a clear; probe, 24 Dec).
  const everyone = async () => {
    if (args.do === 'clear' && (await putOff(LATER_SYSTEM))) args = { ...args, do: 'snooze' };
    return done('all, read twice');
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
    const other = again && again !== 'none' && again.listed ? again.name : undefined;
    // The pass wrote another word of the request where the app goes: the name is in it too.
    if (other && (evident(question, other) || !evident(question, given)))
      return done('named by the fill, asked again', other);
    // The request writes the app the pass gave, and it is none of the phone's: the same app under
    // its name in another language, or one that is not here, which it stays (a snooze of WhatsApp,
    // not installed, would have been one of Messages; probe, 23 Dec).
    const same = await sameApp(given, other, [...phone.waiting, ...phone.installed], read);
    return done(
      same ? 'named by the fill, in another language' : 'named by the fill',
      same ?? given,
    );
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
  const from = parseFrom(await read(fromPrompt(question), FROM_SYSTEM, FROM_TOKENS), question);
  // One of the phone's that the request does not write (its name in another language, or a guess
  // from the list) stands when the copy found a name in the request too; no name of the phone's,
  // but one the request writes: an app that is not on it, never all.
  if (from && typeof from === 'object')
    return done('name asked again', name === 'none' ? (seen[0] ?? from.name) : name.name);
  // No name either way, and nothing that has notifications waiting is written: all of them.
  if (from === 'all' && name === 'none' && !waitingSeen) return everyone();
  // The copy was no reading, or is at odds with the name: one letter settles it, or the person
  // is asked. It leans to all, so it never settles that against a name, or where the request was
  // copied back: "everything from <an app not on the phone>" became all that way.
  const scope = parseScope(await read(scopePrompt(question), SCOPE_SYSTEM, SCOPE_TOKENS));
  if (!scope || scope === 'other') return done('asked which: unsure', ASK_WHICH);
  if (scope === 'one' && name !== 'none') return done('name asked again', name.name);
  if (scope === 'one' && seen.length === 1) return done('name asked again', seen[0]);
  if (scope === 'all' && name === 'none' && !waitingSeen && from !== 'unsure') return everyone();
  return done('asked which: readings at odds', ASK_WHICH);
}
