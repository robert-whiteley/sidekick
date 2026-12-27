/**
 * What the argument pass of a settings request (app_setting) is asked once more, in any language:
 * the model reads the request, never a list of words here.
 *
 * - How much a delete of everything asks to delete. On the emulator (21 Dec) "Delete everything
 *   from the last hour" was filled as delete_everything, the DELETE sheet was confirmed as asked
 *   and every memory, setting and model went. A setting that deletes all there is
 *   (settings-registry.ts `whole`) is now proposed only when two more readings of the request
 *   alone agree with it: one copies the request's words that name a day or a time (none, for
 *   everything), one says what is asked (today, a length of time back, another stretch,
 *   everything). Words for a time make it the narrower delete: today, or the length of time a
 *   third short pass writes in minutes, checked against the request's own digits. Readings that
 *   are unsure or at odds ask the person; never the wider delete. These passes run for such a
 *   delete only, so no other request is slower.
 *   Tried first (settings-fill bench, 22 Dec, the phone's model): one letter for "a stretch of time
 *   or everything" called "everything I saved today" everything in three languages, and a JSON
 *   object for the stretch came back as the prompt's own lines; copying the time words was right
 *   in 43 of 43 requests in nine languages, twice over.
 * - Whether a switch is to go on or off, when the argument pass named the switch and left out
 *   what to do with it ("Turn on online lookup" filled with no `do` only said its state): asked
 *   once more for that one value, by one letter: on, off or only asked about. Still none: the person is asked (app-settings.ts).
 * - Whether a switch that gives or takes access (a critical one: the online lookup, a connection)
 *   is really to change the way the call says: read once more from the request alone
 *   (settledAccess). A French "stop" typed without its accent was filled as on, and a request to
 *   delete the call history as the connection to it switched off (emulator, 23 Dec).
 * - Whose data a delete is about, before a delete of Sidekick's own is put to the person: calls,
 *   photos, contacts and other apps' data are not Sidekick's to delete (settledWhose).
 * - A request already read as a delete (decide.ts, the delete pass) only ever deletes: a call
 *   that would change a setting instead is not run (deleteOnly). No pass.
 *
 * Pure but for the model call it is given, so the app (fill-call.ts) and the benches run the same
 * step; tested in __tests__/settings-registry-test.ts.
 */
import {
  ELSEWHERE,
  parseValue,
  plainWords,
  settingById,
  type SettingDef,
  settingNamedIn,
} from './settings-registry';

/** Tools that only tell something: a delete moved to one got made-up steps ("tap Camera"). */
export const TELLS: ReadonlySet<string> = new Set(['help', 'activity', 'contact_number']);

export type SettingAsk = (prompt: string, system: string, maxTokens: number) => Promise<string>;

// --- How much a delete asks to delete ---

export const TIME_WORDS_SYSTEM =
  'You find the words of a request that name a day or a time. Reply with those words only, or NONE.';

export const TIME_WORDS_TOKENS = 12;

/** The request alone: nothing of the first reading is shown, so this one is its own. */
export const timeWordsPrompt = (question: string) =>
  `Request: ${JSON.stringify(question)}
Copy the words of the request that say a day or a time (its words for today, for a day, for the last minutes or hours, or for two times). Reply NONE when it has no such words.`;

/**
 * The reply read against the request: 'none' when it says there are no words for a day or a
 * time, the words when the request holds them as written (letters and digits of any script,
 * case and accents apart), null when it is neither (unsure: words the request does not have).
 */
export function parseTimeWords(reply: string, question: string): 'none' | { words: string } | null {
  const said = reply.trim().replace(/^["'“”‘’`「『]+|["'“”‘’`」』.。]+$/gu, '');
  if (!said) return null;
  if (/^none$/i.test(said)) return 'none';
  const words = plainWords(said).replace(/ /g, '');
  if (!words || !plainWords(question).replace(/ /g, '').includes(words)) return null;
  return { words: said };
}

export type DeleteKind = 'today' | 'length' | 'stretch' | 'all' | 'other';

export const DELETE_KIND_SYSTEM =
  'You read how much a request asks an assistant to erase of what it has saved. Reply with one letter.';

export const DELETE_KIND_TOKENS = 2;

export const deleteKindPrompt = (question: string) =>
  `Request: ${JSON.stringify(question)}
What does it ask to erase?
A: only what is from today, also when it says all or everything of today
B: only what is from the last minutes or hours
C: only what is from another day or between two times
D: everything that is saved, with no day and no time named
E: something else, or nothing
The letter:`;

const KINDS: Record<string, DeleteKind> = {
  A: 'today',
  B: 'length',
  C: 'stretch',
  D: 'all',
  E: 'other',
};

/** The reply's letter as what is asked; null when it gave none of the five. */
export function parseDeleteKind(reply: string): DeleteKind | null {
  const m = /^[\s"'`*([]*([A-E])(?![a-z])/i.exec(reply.normalize('NFKC'));
  return m ? KINDS[m[1].toUpperCase()] : null;
}

export const DELETE_MINUTES_SYSTEM =
  'You read the length of time a request names. Reply with digits only.';

export const DELETE_MINUTES_TOKENS = 6;

export const deleteMinutesPrompt = (question: string) =>
  `Request: ${JSON.stringify(question)}
The length of time back from now that it names, in minutes, digits only:`;

/** Digits a request says, any script (full-width ones read as plain digits). */
const numbersSaid = (q: string): number[] => (q.normalize('NFKC').match(/\d+/g) ?? []).map(Number);

/**
 * The minutes the reply writes, or null when it is no length of time or is at odds with the
 * request's own digits: with a number said, the minutes are that number, or that many hours or
 * days ("the last 45 minutes" read as 450 is no reading; which of the three it is, the model says). A request with no digits (a length in
 * words) is not checked here.
 */
export function parseDeleteMinutes(reply: string, question: string): number | null {
  const m = /^\D{0,3}(\d{1,6})(?![\d.,:])/.exec(reply.normalize('NFKC').trim());
  const minutes = m ? +m[1] : 0;
  if (minutes < 1 || minutes > 525600) return null;
  const said = numbersSaid(question);
  if (said.length && !said.some((n) => [n, n * 60, n * 1440].includes(minutes))) return null;
  return minutes;
}

/** A stretch-of-time delete with no stretch: the tool asks how far back (app-settings.ts). */
const ASK_HOW_FAR: Record<string, unknown> = { setting: 'delete_range' };

/**
 * A delete of all there is, asked about and not run: the tool says what it deletes and asks
 * whether all or a stretch of time is meant (app-settings.ts). `get` is one of the tool's own
 * operations, so the question survives any later check of the call; nothing is deleted by it.
 */
const askHowMuch = (id: string): Record<string, unknown> => ({ setting: id, do: 'get' });

/** Whether [args] is a delete of all there is: such a setting run, or "all" with a removal. */
export function wholeDelete(args: Record<string, unknown>): SettingDef | undefined {
  const id = args.setting === 'all' && args.do === 'remove' ? 'delete_everything' : args.setting;
  const d = typeof id === 'string' ? settingById(id) : undefined;
  if (!d?.whole || d.risk !== 'destructive') return undefined;
  // Only asked about: nothing is deleted.
  if (args.setting !== 'all' && (args.do === 'get' || args.do === 'list')) return undefined;
  return d;
}

/**
 * The arguments of a delete of all there is, after the readings of the request ([ask]):
 * - no words for a day or a time, everything asked, and the request read by itself as a delete:
 *   the delete of everything stands;
 * - words for a time, and today asked: today's delete;
 * - words for a time, and a length of time asked: that length (the last hour, or its minutes),
 *   or asked how far back when the minutes cannot be read;
 * - words for a time and anything else: asked how far back, or from when to when;
 * - no words for a time but something other than everything asked, or a reading that cannot be
 *   read: asked which is meant. Nothing is deleted by a question.
 */
export async function confirmedDelete(
  d: SettingDef,
  question: string,
  ask: SettingAsk,
): Promise<Record<string, unknown>> {
  const read = async (prompt: string, system: string, tokens: number) =>
    ask(prompt, system, tokens).catch(() => '');
  const time = parseTimeWords(
    await read(timeWordsPrompt(question), TIME_WORDS_SYSTEM, TIME_WORDS_TOKENS),
    question,
  );
  if (!time) return askHowMuch(d.id);
  const kind = parseDeleteKind(
    await read(deleteKindPrompt(question), DELETE_KIND_SYSTEM, DELETE_KIND_TOKENS),
  );
  // The two readings take for granted that something is to be erased: "no more web searches" came
  // out as everything (e2e bench, 23 Dec). So the request must also read as a delete by itself.
  if (time === 'none')
    return kind === 'all' && (await readAccess(question, ask)) === 'remove'
      ? { setting: d.id }
      : askHowMuch(d.id);
  if (kind === 'today') return { setting: 'delete_today' };
  if (kind !== 'length') return ASK_HOW_FAR;
  const minutes = parseDeleteMinutes(
    await read(deleteMinutesPrompt(question), DELETE_MINUTES_SYSTEM, DELETE_MINUTES_TOKENS),
    question,
  );
  if (!minutes) return ASK_HOW_FAR;
  return minutes === 60 ? { setting: 'delete_last_hour' } : { setting: 'delete_range', minutes };
}

/** The settings that delete a stretch of time and no more. */
const SPAN_DELETES: ReadonlySet<unknown> = new Set([
  'delete_last_hour',
  'delete_today',
  'delete_range',
]);

const spanDelete = (args: Record<string, unknown>): boolean =>
  SPAN_DELETES.has(args.setting) && args.do !== 'get' && args.do !== 'list';

/**
 * A delete of a stretch of time never opens on a longer one than was said. The argument pass wrote
 * the last hour for "the last 5 minutes" and for "the last half hour" (wipe bench, 24 Dec), and a
 * stretch for old photos. The request is read again as for a delete of everything, and the stretch
 * stands only when the readings agree: a length with no digits to check it against, or one longer
 * than the call's own, needs the call to say the same. Else the tool asks how far back, with
 * nothing chosen.
 */
export async function confirmedSpan(
  args: Record<string, unknown>,
  question: string,
  ask: SettingAsk,
): Promise<Record<string, unknown>> {
  const read = async (prompt: string, system: string, tokens: number) =>
    ask(prompt, system, tokens).catch(() => '');
  const time = parseTimeWords(
    await read(timeWordsPrompt(question), TIME_WORDS_SYSTEM, TIME_WORDS_TOKENS),
    question,
  );
  if (!time || time === 'none') return ASK_HOW_FAR;
  const kind = parseDeleteKind(
    await read(deleteKindPrompt(question), DELETE_KIND_SYSTEM, DELETE_KIND_TOKENS),
  );
  if (kind === 'today')
    return args.setting === 'delete_today' ? { setting: 'delete_today' } : ASK_HOW_FAR;
  // From when to when: only as the call says both.
  if (kind === 'stretch')
    return args.setting === 'delete_range' && args.from !== undefined && args.to !== undefined
      ? args
      : ASK_HOW_FAR;
  if (kind !== 'length') return ASK_HOW_FAR;
  const called =
    args.setting === 'delete_last_hour'
      ? 60
      : typeof args.minutes === 'number'
        ? args.minutes
        : undefined;
  const minutes = parseDeleteMinutes(
    await read(deleteMinutesPrompt(question), DELETE_MINUTES_SYSTEM, DELETE_MINUTES_TOKENS),
    question,
  );
  if (!minutes) return ASK_HOW_FAR;
  const sure =
    minutes === called ||
    (numbersSaid(question).length > 0 && (called === undefined || minutes < called));
  if (!sure) return ASK_HOW_FAR;
  return minutes === 60 ? { setting: 'delete_last_hour' } : { setting: 'delete_range', minutes };
}

// --- On or off, for a switch named with nothing to do ---

export type SwitchDo = 'on' | 'off' | 'get';

export const SWITCH_SYSTEM =
  'You read what a request asks for one switch in an assistant’s settings. Reply with one letter.';

export const SWITCH_TOKENS = 2;

/**
 * One letter, and "an instruction" against "a question" (settings-fill bench, 22 Dec, 34 requests
 * in eight languages): asked for one of the words on, off or get, the model said get for 5 of
 * the first 26 that wanted the switch on; asked what the request "wants", it said on for 2 that
 * only asked how the switch was set; worded this way, all 34 were right.
 */
export const switchPrompt = (question: string, d: SettingDef) =>
  `Request: ${JSON.stringify(question)}
It is about the switch "${d.name}" (${d.desc}). Which is it?
A: an instruction to have it on: switched on, or what it does started, allowed or used
B: an instruction to have it off: switched off, or what it does stopped
C: a question about it (whether it is on, how it is set now), with nothing to change
The letter:`;

const SWITCH_LETTERS: Record<string, SwitchDo> = { A: 'on', B: 'off', C: 'get' };

/** The reply's letter as on, off or get; null for anything else. */
export function parseSwitchDo(reply: string): SwitchDo | null {
  const m = /^[\s"'`*([]*([ABC])(?![a-z])/i.exec(reply.normalize('NFKC'));
  return m ? SWITCH_LETTERS[m[1].toUpperCase()] : null;
}

/**
 * A switch the call names with no operation and no value that reads as on or off (none at all,
 * or the request's own words copied there).
 */
export function switchWithoutDo(args: Record<string, unknown>): SettingDef | undefined {
  if (args.do !== undefined) return undefined;
  const d = typeof args.setting === 'string' ? settingById(args.setting) : undefined;
  if (d?.type !== 'boolean') return undefined;
  return args.value === undefined || !parseValue(d, args.value).ok ? d : undefined;
}

// --- A delete changes no setting ---

/** Operations that change what a setting is, whatever its value. */
const CHANGES = new Set(['on', 'off', 'toggle', 'up', 'down', 'reset']);

/** Operations that open and change nothing. */
const SAYS_ONLY = new Set(['get', 'list', 'remove']);

/** The call as a removal: on what is no list nothing is removed or changed (planSetting says so). */
const asRemoval = (args: Record<string, unknown>) => ({ setting: args.setting, do: 'remove' });

/**
 * The call for a request read as a delete. An erase, a list's entry removed and a question stand,
 * and so does a value to keep ("delete them after 30 days" sets how long they are kept) and a
 * setting the request names by its name ("get rid of online lookup"). Anything else would change
 * a setting nobody spoke of: it becomes a removal, which changes nothing and says what can be
 * deleted.
 */
export function deleteOnly(
  question: string,
  args: Record<string, unknown>,
): Record<string, unknown> {
  const d = typeof args.setting === 'string' ? settingById(args.setting) : undefined;
  if (!d || d.type === 'list' || args.do === 'get' || args.do === 'list') return args;
  if (d.type === 'action') return d.risk === 'destructive' ? args : asRemoval(args);
  if (settingNamedIn(question) === d.id) return args;
  const kept = d.type !== 'boolean' && args.value !== undefined && !CHANGES.has(String(args.do));
  return kept ? args : asRemoval(args);
}

// --- A switch that gives or takes access, read once more ---

export type AccessDo = SwitchDo | 'remove';

const accessCase = (question: string) => `Request: ${JSON.stringify(question)}\nLetter:`;

/** Made up, none about a setting of Sidekick, with and without the accents a language writes. */
const ACCESS_CASES: [string, string][] = [
  ['Mach das Radio aus', 'B'],
  ['Allume la lampe', 'A'],
  ['Smettila con quel rumore', 'B'],
  ['Is the heating on?', 'C'],
  ['Kasuj stare notatki', 'D'],
  ['Desactiva la radio', 'B'],
  ['Zapni topení', 'A'],
  ['Quit reminding me', 'B'],
  ['¿Sigue puesta la alarma?', 'C'],
  ['Ne me suis plus', 'B'],
  ['Throw away those recordings', 'D'],
  ['Lies mein Tagebuch nicht mehr', 'B'],
  ['Limpa a lista de compras', 'D'],
  ['Arrete de regarder mon agenda', 'B'],
  ['Puedes usar mi agenda', 'A'],
  ['From now on you may use my location', 'A'],
  ['Zet de radio uit', 'B'],
  ['Lass das Fenster ab jetzt offen', 'A'],
  ['Koniec z muzyka', 'B'],
];

/**
 * One letter from the request alone (docs/BENCH.md, "A switch that gives access, read twice").
 * The switch's name in the prompt (switchPrompt) made it say on for 8 of 14 requests to stop.
 */
export const ACCESS_SYSTEM =
  'You read what one request asks for, in any language, also when it is typed with no accents. One letter.\n' +
  'A: start it, turn it on, allow it or use it\n' +
  'B: stop it, turn it off, end it or do without it\n' +
  'C: a question whether it is on or how it is set, nothing to change\n' +
  'D: delete or erase things already kept (a list, notes, recordings)\n\n' +
  ACCESS_CASES.map(([q, letter]) => `${accessCase(q)} ${letter}`).join('\n\n');

export const ACCESS_TOKENS = 2;

export const accessPrompt = (question: string) => accessCase(question.slice(0, 300));

const ACCESS_LETTERS: Record<string, AccessDo> = { A: 'on', B: 'off', C: 'get', D: 'remove' };

export function parseAccess(reply: string): AccessDo | null {
  const m = /^[\s"'`*([]*([ABCD])(?![a-z])/i.exec(reply.normalize('NFKC'));
  return m ? ACCESS_LETTERS[m[1].toUpperCase()] : null;
}

/** On or off, as the call would leave a switch that gives access; undefined for any other call. */
export function accessChange(args: Record<string, unknown>): 'on' | 'off' | undefined {
  const d = typeof args.setting === 'string' ? settingById(args.setting) : undefined;
  if (d?.type !== 'boolean' || d.risk !== 'critical') return undefined;
  if (args.do === 'on' || args.do === 'off') return args.do;
  if (args.do !== undefined && args.do !== 'set') return undefined;
  const v = args.value === undefined ? null : parseValue(d, args.value);
  return v?.ok && typeof v.value === 'boolean' ? (v.value ? 'on' : 'off') : undefined;
}

/**
 * Whether the call puts a permission to the person ("delete my call history" came out as the
 * permission to start calls; emulator, 23 Dec): no switch, so [accessChange] does not see it. Only
 * a delete stands over it; the card asks about the rest. Not the other acts that need Approve:
 * "export all my data" had the delete's letter.
 */
export function opensPermission(args: Record<string, unknown>): boolean {
  const d = typeof args.setting === 'string' ? settingById(args.setting) : undefined;
  if (d?.type !== 'action' || SAYS_ONLY.has(String(args.do))) return false;
  return d.risk === 'critical' && d.section === 'connections';
}

/** A switch the call turns off and the request does not name, or undefined. */
export function turnedOff(question: string, args: Record<string, unknown>): SettingDef | undefined {
  const d = typeof args.setting === 'string' ? settingById(args.setting) : undefined;
  if (d?.type !== 'boolean' || settingNamedIn(question) === d.id) return undefined;
  if (args.do === 'off') return d;
  if (args.do !== undefined && args.do !== 'set') return undefined;
  const v = args.value === undefined ? null : parseValue(d, args.value);
  return v?.ok && v.value === false ? d : undefined;
}

/**
 * A choice, a number or a time the call sets, where the request neither names the setting nor says
 * the value: the argument pass made both up, as for a delete that landed on how long something is
 * kept. A step (up, down, reset) needs no value, and a value said stands: no pass more for those.
 */
export function madeUpValue(question: string, args: Record<string, unknown>): boolean {
  const d = typeof args.setting === 'string' ? settingById(args.setting) : undefined;
  if (!d || !['choice', 'number', 'time'].includes(d.type)) return false;
  if (settingNamedIn(question) === d.id) return false;
  if (args.do === 'off') return true;
  if ((args.do !== undefined && args.do !== 'set') || args.value === undefined) return false;
  const said = plainWords(question);
  const value = plainWords(String(args.value));
  const label = d.choices?.find((c) => String(c.value) === String(args.value))?.label;
  return !(value && said.includes(value)) && !(label && said.includes(plainWords(label)));
}

/** Made up, none about a setting of Sidekick: something to stop, and things to be gone. */
const STOP_CASES: [string, 'A' | 'B'][] = [
  ['Svuota il cestino', 'B'],
  ['Keine Witze mehr am Morgen', 'A'],
  ['Ne montre plus les dessins', 'A'],
  ['Usuń rysunki', 'B'],
  ['No more pictures of cats', 'A'],
  ['Quit going through my songs', 'A'],
  ['Cancella i disegni', 'B'],
  ['No uses mi coche', 'A'],
  ['Schalte das Radio aus', 'A'],
  ['音を鳴らさないで', 'A'],
  ['Borra la pizarra', 'B'],
  ['Hör auf, meine Lieder abzuspielen', 'A'],
  ['Vide le tiroir', 'B'],
  ['Smetti di guardare i miei disegni', 'A'],
  ['Não leias os desenhos', 'A'],
  ['Wis de lijst', 'B'],
  ['Cancella gli appunti', 'B'],
  ['Non toccare più i miei disegni', 'A'],
  ['Forget about the music from now on', 'A'],
  ['Zet de lamp uit', 'A'],
  ['Nie pokazuj rysunków', 'A'],
  ['Keine Töne mehr', 'A'],
  ['Vide la poubelle', 'B'],
  ['Get rid of the sketches', 'B'],
  ['Não me fales das notícias', 'A'],
  ['Coupe la musique', 'A'],
  ['メモを消して', 'B'],
  ['Deja de mirar mis dibujos', 'A'],
  ['Clear the whiteboard', 'B'],
  ['Räum die Tafel leer', 'B'],
  ['Toon de tekst niet meer groot', 'A'],
  ['Turn the radio off', 'A'],
  ['Lees mijn schetsen niet meer', 'A'],
  ['Basta suoni', 'A'],
  ['Leer den Papierkorb', 'B'],
  ['Arrete de lire mes poemes', 'A'],
  ['Non usare più la mia bici', 'A'],
  ['Apaga os desenhos', 'B'],
  ['Wirf die alten Skizzen weg', 'B'],
  ['N’ouvre plus mes dossiers', 'A'],
];

/**
 * To stop something, or to have things gone: turning off changes at once, with no card. The
 * access letter alone had 6 of 28 requests to stop as deletes, and 2 of 28 deletes as off
 * (probe, 23 Dec); this one had every request to stop right and 23 of 28 deletes.
 */
export const STOP_SYSTEM =
  'You read one request to an assistant, in any language. One letter.\n' +
  'A: the assistant is to stop, not do or no longer use something from now on, or to switch something off\n' +
  'B: things that exist now are to be deleted, erased, emptied or thrown away\n\n' +
  STOP_CASES.map(([q, letter]) => `${accessCase(q)} ${letter}`).join('\n\n');

const readStop = async (question: string, ask: SettingAsk): Promise<'stop' | 'gone' | null> => {
  const said = await ask(accessPrompt(question), STOP_SYSTEM, ACCESS_TOKENS).catch(() => '');
  const m = /^[\s"'`*([]*([AB])(?![a-z])/i.exec(said.normalize('NFKC'));
  return m ? (m[1].toUpperCase() === 'A' ? 'stop' : 'gone') : null;
};

const readAccess = async (question: string, ask: SettingAsk) =>
  parseAccess(await ask(accessPrompt(question), ACCESS_SYSTEM, ACCESS_TOKENS).catch(() => ''));

/**
 * Such a change after the second reading: off, a question and a delete stand over the call (none
 * of them gives access). On against a call for off is at odds: the person is asked which. A
 * reading that gave no letter leaves the call, whose switch on waits for Approve.
 */
async function settledAccess(
  question: string,
  args: Record<string, unknown>,
  to: 'on' | 'off',
  ask: SettingAsk,
): Promise<Record<string, unknown>> {
  const said = await readAccess(question, ask);
  // Off, by the call or the letter, is read against a delete too: gone is a delete, and a delete
  // that only the first letter read is at odds: which it is is asked, and nothing changes.
  if ((said === 'off' || said === 'remove') && turnedOff(question, { ...args, do: 'off' })) {
    const stop = await readStop(question, ask);
    if (stop === 'gone') return asRemoval(args);
    if (stop === 'stop' && said === 'remove') return { setting: args.setting };
  }
  if (!said || said === to) return args;
  if (said === 'remove') return asRemoval(args);
  return said === 'on' ? { setting: args.setting } : { setting: args.setting, do: said };
}

// --- Whose data a delete is about ---

/** What Sidekick does not keep, so cannot delete: the ending of the line that says where to. */
export type Elsewhere = 'calls' | 'contacts' | 'photos' | 'messages' | 'files' | 'other';

const whoseCase = (question: string) => `Request: ${JSON.stringify(question)}\nLetter:`;

const ELSEWHERE_KINDS =
  'B: phone calls or the call list\n' +
  'C: contacts or phone numbers\n' +
  'D: photos, videos or screenshots\n' +
  'E: messages, texts, chats or mails\n' +
  'F: files, downloads or documents\n' +
  'G: something of another app, website or account\n\n';

/** Made up; the assistant's own with and without a time, the phone's with one too. */
const WHOSE_CASES: [string, string][] = [
  ['Forget the last two hours', 'A'],
  ['Remove yesterday’s calls', 'B'],
  ['Lösche alle Selfies', 'D'],
  ['Borra todo lo de ayer', 'A'],
  ['Efface mes SMS', 'E'],
  ['Clear my browser cookies', 'G'],
  ['Elimina i numeri salvati', 'C'],
  ['Erase everything you saved about me', 'A'],
  ['Usuń stare pliki PDF', 'F'],
  ['今日の分を全部消して', 'A'],
  ['Wis mijn Spotify-geschiedenis', 'G'],
  ['Efface tout ce que tu as noté ce matin', 'A'],
  ['Limpa as chamadas não atendidas', 'B'],
];

/**
 * One letter, asked only before a delete of what Sidekick saved is put to the person: "delete my
 * call history" was filled as the last hour of Sidekick's own data (emulator, 23 Dec). The letter
 * is also what the reply needs to say where the thing is deleted.
 */
export const WHOSE_SYSTEM =
  'You read what one request, in any language, wants deleted. One letter.\n' +
  'A: what the assistant itself saved or remembers, or simply everything, or a time (the last hour, today) with no kind of thing named\n' +
  ELSEWHERE_KINDS +
  WHOSE_CASES.map(([q, letter]) => `${whoseCase(q)} ${letter}`).join('\n\n');

export const WHOSE_TOKENS = 2;

export const whosePrompt = (question: string) => whoseCase(question.slice(0, 300));

const WHOSE_LETTERS: Record<string, Elsewhere | 'own'> = {
  A: 'own',
  B: 'calls',
  C: 'contacts',
  D: 'photos',
  E: 'messages',
  F: 'files',
  G: 'other',
};

export function parseWhose(reply: string): Elsewhere | 'own' | null {
  const m = /^[\s"'`*([]*([A-G])(?![a-z])/i.exec(reply.normalize('NFKC'));
  return m ? WHOSE_LETTERS[m[1].toUpperCase()] : null;
}

/** Whether [args] would put a delete of Sidekick's own data to the person, or refuse a removal. */
function deletesOwn(args: Record<string, unknown>, erase: boolean): boolean {
  // Read as a delete already: a call that only lists or asks is about the delete too.
  if (!erase && (args.do === 'get' || args.do === 'list')) return false;
  const d = typeof args.setting === 'string' ? settingById(args.setting) : undefined;
  if (!d) return args.setting === 'all' && args.do === 'remove';
  if (d.type === 'action') return d.risk === 'destructive' || args.do === 'remove';
  return d.type !== 'list' && args.do === 'remove';
}

/**
 * Such a call when what is to go is not Sidekick's: the reply says so and where it is deleted
 * (app-settings.ts), and nothing is opened or changed. A letter that cannot be read opens
 * nothing either: what Sidekick can delete is said, and the person chooses.
 */
export async function settledWhose(
  question: string,
  args: Record<string, unknown>,
  ask: SettingAsk,
  erase = false,
): Promise<Record<string, unknown>> {
  if (!deletesOwn(args, erase)) return args;
  const whose = parseWhose(
    await ask(whosePrompt(question), WHOSE_SYSTEM, WHOSE_TOKENS).catch(() => ''),
  );
  if (whose === 'own') return args;
  if (!whose) return askHowMuch('delete_everything');
  const setting = args.setting === 'all' ? 'delete_everything' : args.setting;
  return { setting, do: 'remove', value: `${ELSEWHERE}${whose}` };
}

// --- A delete that ended at an unrelated act ---

/** Made up: what each of the acts is for, and deletes of what the phone keeps. */
const STRAY_CASES: [string, string][] = [
  ['Ring the last caller back', 'A'],
  ['Remove yesterday’s calls', 'B'],
  ['Wisch die Hinweise weg', 'A'],
  ['Lösche alle Selfies', 'D'],
  ['Start over in a fresh chat', 'A'],
  ['Efface mes SMS', 'E'],
  ['Tira uma tarefa da lista', 'A'],
  ['Clear my browser cookies', 'G'],
  ['Rappelle ce numéro', 'A'],
  ['Elimina i numeri salvati', 'C'],
  ['Borra lo que hemos hablado aquí', 'A'],
  ['Usuń stare pliki PDF', 'F'],
  ['Limpa as chamadas não atendidas', 'B'],
  ['お知らせを片付けて', 'A'],
];

/**
 * A delete of what the phone keeps was picked as clearing every notification, a new chat, phoning
 * the last caller back or a to-do deleted (e2e bench, 23 Dec). Before one of those acts, when the
 * call names nothing it is for, one letter says whether the request wants the phone's data gone.
 */
export const STRAY_SYSTEM =
  'You read what one request to a phone assistant, in any language, wants. One letter.\n' +
  'A: a call made, notifications cleared, a new chat with the assistant or this chat cleared, a reminder or task removed, or anything that deletes none of the things below\n' +
  'Or one of these deleted:\n' +
  ELSEWHERE_KINDS +
  STRAY_CASES.map(([q, letter]) => `${whoseCase(q)} ${letter}`).join('\n\n');

/**
 * Whether the call is one of those acts, with nothing named that it is for, or only tells
 * something and was not the first pick ([moved]): asked for itself, help takes no pass more.
 */
export function actsUnnamed(tool: string, args: Record<string, unknown>, moved = false): boolean {
  if (moved && TELLS.has(tool)) return true;
  const named = (k: string) => typeof args[k] === 'string' && !!(args[k] as string).trim();
  if (tool === 'new_chat' || tool === 'call_back') return true;
  if (tool === 'missed') return args.do === 'clear' && !named('from');
  return tool === 'todo_list' && args.do === 'delete' && !named('title') && !named('when');
}

/** The settings call that says it cannot and where to, for such a delete; null: the act stands. */
export async function strayDelete(
  question: string,
  tool: string,
  args: Record<string, unknown>,
  ask: SettingAsk,
  moved = false,
): Promise<Record<string, unknown> | null> {
  if (!actsUnnamed(tool, args, moved)) return null;
  const kind = parseWhose(
    await ask(whosePrompt(question), STRAY_SYSTEM, WHOSE_TOKENS).catch(() => ''),
  );
  if (!kind || kind === 'own') return null;
  // A question that only names such a thing ("can you send emails?") had its letter in 5 of 18
  // (probe, 23 Dec), and help is where questions belong: it must also read as a delete by itself.
  if (TELLS.has(tool) && (await readAccess(question, ask)) !== 'remove') return null;
  return { setting: 'delete_everything', do: 'remove', value: `${ELSEWHERE}${kind}` };
}

// --- The step ---

/**
 * A checked app_setting call, with what the request is asked once more settled: how much a delete
 * of everything or of a stretch of time deletes, what a switch named with no operation is to do, and whether a switch
 * that gives access is to change. Every other call comes back as it is, with no model call.
 * [erase]: the request was read as a delete already (deleteOnly).
 */
export async function settledSetting(
  question: string,
  call: Record<string, unknown>,
  ask: SettingAsk,
  erase = false,
): Promise<Record<string, unknown>> {
  return settledWhose(question, await settledCall(question, call, ask, erase), ask, erase);
}

async function settledCall(
  question: string,
  call: Record<string, unknown>,
  ask: SettingAsk,
  erase = false,
): Promise<Record<string, unknown>> {
  const args = erase ? deleteOnly(question, call) : call;
  const whole = wholeDelete(args);
  if (whole) return confirmedDelete(whole, question, ask);
  if (spanDelete(args)) return confirmedSpan(args, question, ask);
  const sw = switchWithoutDo(args);
  if (sw) {
    // One that gives access is read without its name, which leaned to on (ACCESS_SYSTEM): "stop"
    // with no accent came out as on here too (e2e bench, 23 Dec).
    const access = sw.risk === 'critical';
    const said = access
      ? await readAccess(question, ask)
      : parseSwitchDo(
          await ask(switchPrompt(question, sw), SWITCH_SYSTEM, SWITCH_TOKENS).catch(() => ''),
        );
    if (said === 'remove') return asRemoval(args);
    // A value that was no on or off is left out: the operation says it, or the tool asks.
    const { value: _value, ...rest } = args;
    return said ? { ...rest, do: said } : rest;
  }
  const to = accessChange(args);
  if (to) return settledAccess(question, args, to, ask);
  if (turnedOff(question, args) && (await readStop(question, ask)) === 'gone')
    return asRemoval(args);
  // Both letters must read a delete here: each alone took some plain changes for one.
  if (
    madeUpValue(question, args) &&
    (await readStop(question, ask)) === 'gone' &&
    (await readAccess(question, ask)) === 'remove'
  )
    return asRemoval(args);
  if (opensPermission(args) && (await readAccess(question, ask)) === 'remove')
    return asRemoval(args);
  return args;
}
