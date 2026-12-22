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
 *
 * Pure but for the model call it is given, so the app (fill-call.ts) and the benches run the same
 * step; tested in __tests__/settings-registry-test.ts.
 */
import {
  parseValue,
  plainWords,
  settingById,
  settingsNamedIn,
  type SettingDef,
} from './settings-registry';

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
 * - no words for a day or a time, and everything asked: the delete of everything stands;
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
  if (time === 'none') return kind === 'all' ? { setting: d.id } : askHowMuch(d.id);
  if (kind === 'today') return { setting: 'delete_today' };
  if (kind !== 'length') return ASK_HOW_FAR;
  const minutes = parseDeleteMinutes(
    await read(deleteMinutesPrompt(question), DELETE_MINUTES_SYSTEM, DELETE_MINUTES_TOKENS),
    question,
  );
  if (!minutes) return ASK_HOW_FAR;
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

// --- A setting described, not named ---

export const DESCRIBED_SYSTEM =
  'You read which setting of an assistant app a request is about. Reply with one letter.';

export const DESCRIBED_TOKENS = 2;

/** The settings near a request, in its language, and each as Settings shows it (tools-logic.ts). */
export type NearSettings = {
  near: (question: string) => { lang: string; ids: string[] } | null;
  shown: (id: string, lang: string) => string;
};

const LETTERS = 'ABCDE';

/**
 * The choice among the setting the argument pass chose and the ones nearest the request, each
 * with its name and what it does, in the request's language, as Settings shows them. The one
 * chosen comes first; "none of these" comes last.
 */
export const describedPrompt = (question: string, shown: string[]) =>
  `Request: ${JSON.stringify(question)}
Which setting does it ask to change or ask about?
${shown.map((line, i) => `${LETTERS[i]}: ${line}`).join('\n')}
${LETTERS[shown.length]}: none of these
The letter:`;

/** The place in the list the reply's letter names; null for none of them, or no clear letter. */
export function parseDescribed(reply: string, count: number): number | null {
  const m = /^[\s"'`*([]*([A-E])(?![a-z])/i.exec(reply.normalize('NFKC'));
  const i = m ? LETTERS.indexOf(m[1].toUpperCase()) : -1;
  return i >= 0 && i < count ? i : null;
}

/**
 * A setting the request describes without naming it. The argument pass chooses among ids
 * (English words), and for a request in another language it took a neighbour: the app lock's
 * "ask again" for the lock itself, read-back for speaking answers (neutral bench, 22 Dec: 7 of 14
 * right; docs/ENGLISH-ONLY-AUDIT.md M2). The names and one-line descriptions of the settings are
 * in the locale tables, but 20 of them do not fit the first prompt (its size is what a settings
 * request waits for: tools-logic.ts narrowedSpec). So the choice is read once more, one letter,
 * among the setting chosen and the few whose own text in the request's language is nearest the
 * request, each with its name and description in that language.
 * Asked for a request in another of the app's languages only (the near settings say which): an
 * English request reads the ids and descriptions as they are, and the pass moved none of them.
 * Not asked when the request names the setting chosen (its name as Settings shows it in any
 * language), for a delete or another action (those have their own readings above), for a group
 * of settings, or when no other setting is near. A reply that is no clear letter, or "none of
 * these", leaves the first choice.
 */
export async function describedSetting(
  question: string,
  args: Record<string, unknown>,
  ask: SettingAsk,
  settings: NearSettings,
): Promise<Record<string, unknown>> {
  const d = typeof args.setting === 'string' ? settingById(args.setting) : undefined;
  if (!d || d.type === 'action' || d.risk === 'destructive') return args;
  if (settingsNamedIn(question).includes(d.id)) return args;
  const near = settings.near(question);
  const others = (near?.ids ?? []).filter((id) => {
    const o = settingById(id);
    return id !== d.id && !!o && o.type !== 'action' && o.risk !== 'destructive';
  });
  if (!near || near.lang === 'en' || !others.length) return args;
  const ids = [d.id, ...others].slice(0, LETTERS.length - 1);
  const reply = await ask(
    describedPrompt(
      question,
      ids.map((id) => settings.shown(id, near.lang)),
    ),
    DESCRIBED_SYSTEM,
    DESCRIBED_TOKENS,
  ).catch(() => '');
  const at = parseDescribed(reply, ids.length);
  return at === null || at === 0 ? args : { ...args, setting: ids[at] };
}

// --- The step ---

/**
 * A checked app_setting call, with what the request is asked once more settled: how much a delete
 * of everything deletes, and what a switch named with no operation is to do. Every other call
 * comes back as it is, with no model call.
 */
export async function settledSetting(
  question: string,
  args: Record<string, unknown>,
  ask: SettingAsk,
): Promise<Record<string, unknown>> {
  const whole = wholeDelete(args);
  if (whole) return confirmedDelete(whole, question, ask);
  const sw = switchWithoutDo(args);
  if (sw) {
    const said = parseSwitchDo(
      await ask(switchPrompt(question, sw), SWITCH_SYSTEM, SWITCH_TOKENS).catch(() => ''),
    );
    // A value that was no on or off is left out: the operation says it, or the tool asks.
    const { value: _value, ...rest } = args;
    return said ? { ...rest, do: said } : rest;
  }
  return args;
}
