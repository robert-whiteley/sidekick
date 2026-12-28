/**
 * When a message or email is to go. The argument step sometimes leaves the time out ("Text Ana at
 * 14:32 that …" came back with no `at`, emulator run 51242392243) or puts it inside the message,
 * and the draft was then opened to be sent at once. Such a request is read once more for the words
 * that say when to send it, and those are read here: by the time readers, or, said in words, by the
 * checks a reminder's time goes through (spoken-when.ts). What cannot be read, or two readings that
 * do not agree, is asked (clarify-logic.ts); nothing is sent or opened now.
 */
import { parseWhen, splitWhen, timeRuns } from '@/memory/followup-logic';
import {
  marksIn,
  mayNameTime,
  momentsIn,
  namesHour,
  namesLengthOfTime,
  plainText,
  spanIn,
} from '@/memory/moment-words';

import { clockInDigits } from './clock-half-logic';
import { parseSaidDay, SAID_DAY_SYSTEM, SAID_DAY_TOKENS, saidDayPrompt } from './said-day';
import {
  clockWords,
  dayNamed,
  dayWords,
  parseSpokenTime,
  settledWhen,
  SPOKEN_TIME_SYSTEM,
  SPOKEN_TIME_TOKENS,
  spokenTimePrompt,
} from './spoken-when';
import { englishMisses, neutralWhen, type HalfPass } from './when-neutral-logic';

type Args = Record<string, unknown>;
type Ask = (prompt: string, system: string, maxTokens: number) => Promise<string>;

export const sendWhenPrompt = (question: string) =>
  `Request: ${JSON.stringify(question.slice(0, 400))}\nSend:`;

/** Made-up requests, in several languages: a time to send, a time inside the message, and none. */
export const SEND_WHEN_SYSTEM =
  'Someone asks to send a message or an email. Copy all the words of the request that say when it is to be sent, the day and the hour. A time that belongs to the message itself is not one. If the request does not say when to send it, write now. After a length of time, add it in minutes.\n\n' +
  [
    ['Text Rosa at 3pm that the plumber is done', 'at 3pm'],
    ['Text Rosa that the plumber comes at 3pm', 'now'],
    ['Message Karl the door is open', 'now'],
    ['On Friday at 6 text Karl the gate code', 'On Friday at 6'],
    ['In twenty minutes email Dana that I am leaving', 'In twenty minutes = 20'],
    ['Schreib Karl um halb neun, dass ich losfahre', 'um halb neun'],
    ['Schreib Karl, dass ich um halb neun losfahre', 'now'],
    ['Envoie un message à Rosa demain matin : bon anniversaire', 'demain matin'],
    ['Dis à Rosa que je passe demain matin', 'now'],
    ['Dans trois quarts d’heure écris à Karl que je pars', 'Dans trois quarts d’heure = 45'],
    ['Rappelle à Karl que le dîner commence à 20h', 'now'],
    ['Manda un mensaje a Dana a las siete y media diciendo que ya salgo', 'a las siete y media'],
    ['Scrivi a Karl che ci vediamo venerdì', 'now'],
    ['Stuur Rosa over een uur een bericht dat het eten klaar is', 'over een uur = 60'],
    ['Napisz do Karla, że będę o ósmej', 'now'],
    ['Stuur Karl dat ik dinsdag kom', 'now'],
    ['明日の朝8時にローザに「おめでとう」と送って', '明日の朝8時に'],
    ['ローザに8時に着くと送って', 'now'],
    ['カールに店は8時からだと伝えて', 'now'],
    ['カールに火曜は無理ですと送って', 'now'],
  ]
    .map(([q, when]) => `${sendWhenPrompt(q)} ${when}`)
    .join('\n\n');

export const SEND_WHEN_TOKENS = 24;

/**
 * The words of the request that say when to send it, and the minutes from now they come to;
 * [other]: what the pass wrote when those are not the request's words.
 */
export type SendWhen = { words: string; minutes?: number; other?: string };

/**
 * What the reply gives for when to send; null: now. No words: a time was read that is not written
 * so in the request, with the minutes only when the request names a length of time.
 */
export function parseSendWhen(reply: string, question: string, now: Date): SendWhen | null {
  const [said, sum] = reply.split('\n')[0].split('=');
  const words = said.replace(/^\s*Send:/, '').trim().replace(/^["'«「]+|["'»」.,:]+$/gu, ''); // prettier-ignore
  if (!words || /^(?:now|none)\b/i.test(words)) return null;
  const n = Number(/^\s*(\d{1,5})\b/.exec(sum ?? '')?.[1] ?? 0);
  const minutes = n ? { minutes: n } : {};
  if (plainText(question).includes(plainText(words))) return { words, ...minutes };
  if (!mayNameTime(question) && !splitWhen(question).whenText) return null;
  // The clock time said again in English ("at 5pm" for "午後5時"): the one the request names.
  const read = parseWhen(words, now);
  const [one, ...more] = momentsIn(question, now).filter((m) => m.clock);
  if (read && !read.allDay && one?.clock && !more.length) {
    const d = new Date(read.at);
    if (d.getHours() % 12 === one.clock.h % 12 && d.getMinutes() === one.clock.m)
      return { words: plainText(question).slice(one.a, one.b) };
  }
  return { words: '', other: words, ...(namesLengthOfTime(question) ? minutes : {}) };
}

/** Where [words] stand in the plain [question], with the rest of the time they are part of. */
function placeOf(words: string, question: string, now: Date): { a: number; b: number } {
  const plain = plainText(question);
  let a = plain.indexOf(plainText(words));
  let b = a + plainText(words).length;
  const span = spanIn(question);
  const runs = plain.length === question.length ? timeRuns(question) : [];
  const times = [...momentsIn(question, now), ...(span ? [span] : []), ...runs.map(([x, y]) => ({ a: x, b: y }))]; // prettier-ignore
  for (const t of times) if (t.a < b && a < t.b) [a, b] = [Math.min(a, t.a), Math.max(b, t.b)];
  b = a + plain.slice(a, b).trimEnd().length;
  return { a, b };
}

/**
 * Where a time the pass said in other words than the request's ("In twenty minutes" for "in 20
 * minutes", "tomorrow" for "domani") stands in the [question]: at the longest run of its words
 * found there, else the one time the request names; null when there is neither.
 */
function placeNear(said: string, question: string, now: Date): { a: number; b: number } | null {
  const words = wordsOf(said);
  const plain = ` ${plainText(question)} `;
  for (let n = words.length; n > 0; n--)
    for (let i = 0; i + n <= words.length; i++) {
      const run = words.slice(i, i + n);
      // A short word alone ("in", "at") is found anywhere.
      if (run.join('').length < 4) continue;
      const m = new RegExp(`(?<![\\p{L}\\p{N}])${run.join('[^\\p{L}\\p{N}]+')}(?![\\p{L}\\p{N}])`, 'u').exec(plain); // prettier-ignore
      if (m) return placeOf(m[0], question, now);
    }
  const span = spanIn(question);
  const marks = marksIn(question);
  const one = span && !marks.length ? span : !span && marks.length === 1 ? marks[0] : null;
  return one && { a: one.a, b: one.b };
}

const wordsOf = (s: string): string[] => plainText(s).match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u;

/**
 * Whether [question] may say a time that [args] do not hold: a day, a clock or a number that no
 * argument has, or several words in a row that none has. Without it nothing more is read.
 */
export function timeMayBeLost(question: string, args: Args): boolean {
  if (UNSPACED.test(question)) return true;
  const { at: _at, unsure: _unsure, ...rest } = args;
  const kept = Object.values(rest)
    .filter((v) => typeof v === 'string')
    .join(' ');
  const has = new Set(wordsOf(kept));
  const plain = plainText(question);
  const english = splitWhen(question).whenText;
  if (english && !wordsOf(english).every((w) => has.has(w))) return true;
  if (marksIn(question).some((m) => !wordsOf(plain.slice(m.a, m.b)).every((w) => has.has(w))))
    return true;
  if ((plain.match(/\p{Nd}+/gu) ?? []).some((n) => !has.has(n))) return true;
  let started = false;
  let run = 0;
  for (const w of wordsOf(question)) {
    if (has.has(w)) {
      started = true;
      run = 0;
    } else if (++run >= (started ? 3 : 4)) return true;
  }
  return false;
}

/** The time itself in the plain [words], without what was copied around it. */
function timeIn(words: string, now: Date): { a: number; b: number } {
  const span = spanIn(words);
  const marks = [...momentsIn(words, now), ...marksIn(words), ...(span ? [span] : [])];
  return marks[0] ?? { a: 0, b: words.length };
}

/**
 * Whether the time at [at] in the plain [question], in the message [text] too, is the message's own
 * ("that the shop opens at 8"), by the words on either side of it; null when they do not say.
 */
function belongsToText(
  text: string,
  question: string,
  at: { a: number; b: number },
  now: Date,
): boolean | null {
  const said = question.slice(at.a, at.b);
  const place = text.indexOf(said);
  const left = wordsOf(question.slice(0, at.a));
  const own = wordsOf(text.slice(0, place));
  // The words before it that are the same in both ("the shop opens" at 8; or only the "at").
  let same = 0;
  while (same < own.length && own.at(-1 - same) === left.at(-1 - same)) same++;
  if (same > 1) return true;
  const rest = `${text.slice(0, place)} ${text.slice(place + said.length)}`;
  const has = (word: string | undefined, edge: (w: string) => string): boolean =>
    !!word && (UNSPACED.test(word) ? rest.includes(edge(word)) : wordsOf(rest).includes(word));
  if (has(left.at(-1 - same), (w) => w.slice(-2))) return true;
  const after = wordsOf(question.slice(at.b))[0];
  if (!has(after, (w) => w.slice(0, 2))) return false;
  // Written without spaces, the same words after it in both ("10分" 後に着く), not only the particle.
  const next = wordsOf(text.slice(place + said.length))[0] ?? '';
  if (after && UNSPACED.test(after) && next.length > 3 && after.startsWith(next.slice(0, 4))) return true; // prettier-ignore
  // A day with no hour is seldom when to send it.
  const marks = marksIn(said);
  return marks.length && !marks.some((m) => m.kind === 'clock') && !/\p{Nd}/u.test(said)
    ? true
    : null;
}

/** The day [words] name: null for none, undefined when it cannot be read. */
async function dayOf(words: string, now: Date, ask: Ask): Promise<number | null | undefined> {
  const named = dayNamed(words, undefined, now);
  if (named !== undefined) return named ?? undefined;
  return parseSaidDay(
    await ask(saidDayPrompt(words), SAID_DAY_SYSTEM, SAID_DAY_TOKENS).catch(() => ''),
    now,
  );
}

/** [when], read from digits on the hour, with the half or minutes said in words ("8時半"). */
async function withMinutes(when: string, words: string, now: Date, ask: Ask): Promise<string> {
  const at = parseWhen(when, now);
  if (!at || at.allDay || /^in /.test(when) || new Date(at.at).getMinutes()) return when;
  // Nothing said beside the hour ("um 10 Uhr"): a reading with minutes made them up.
  if (clockInDigits(words)) return when;
  const said = parseSpokenTime(
    await ask(spokenTimePrompt(words), SPOKEN_TIME_SYSTEM, SPOKEN_TIME_TOKENS).catch(() => ''),
  );
  if (!said) return when;
  const d = new Date(at.at);
  const off = ((said.at - (d.getHours() % 12) * 60 + 1080) % 720) - 360;
  if (!off || Math.abs(off) >= 60) return when;
  const to = new Date(at.at + off * 60_000);
  return `${dayWords(to.getTime())} ${clockWords(to.getHours() * 60 + to.getMinutes())}`;
}

/** [words] as a time the outbox reads (parseWhen), or null when they cannot be read. */
export async function readSendWhen(
  { words, minutes }: SendWhen,
  question: string,
  now: Date,
  ask: Ask,
  half: HalfPass,
): Promise<string | null> {
  const reads = (w: string) => parseWhen(w, now);
  const english = splitWhen(words).whenText ? reads(words) : null;
  if (english && !englishMisses(words, english, now, reads)) return words;
  if (/\p{Nd}/u.test(words)) {
    const read = await neutralWhen({ when: words }, question, now, ask, half, true);
    return read && withMinutes(read, words, now, ask);
  }
  if (minutes) return `in ${minutes} minutes`;
  if (!words) return null;
  const settled = await settledWhen('reminder', words, { when: words }, now, ask, '', {
    // Its half not said: the next such time from now, or on a day said, the model's letter.
    hour: async (h, face) => {
      const day = await dayOf(words, now, ask);
      if (day === undefined) return null;
      if (day === null) {
        const later = face > (now.getHours() % 12) * 60 + now.getMinutes();
        return (h % 12) + (later === now.getHours() < 12 ? 0 : 12);
      }
      const said = half.parse(await ask(half.prompt(question, words), half.system, 2).catch(() => '')); // prettier-ignore
      return said && (h % 12) + (said === 'am' ? 0 : 12);
    },
    day: async (clock) => {
      const day = await dayOf(words, now, ask);
      return day === undefined ? null : day === null ? clock : `${dayWords(day)} ${clock}`;
    },
  });
  const when = String(settled.when ?? '');
  return !settled.unsure && reads(when) ? when : null;
}

/** [text] without the [words] that say when to send it; as it was when nothing would be left. */
function without(text: string, words: string): string {
  const [t, w] = [plainText(text), plainText(words)];
  const at = t.indexOf(w);
  if (at < 0 || t.length !== text.length) return text;
  const left = `${text.slice(0, at).trimEnd()} ${text.slice(at + w.length).trimStart()}`
    .replace(/\s+(?=[.,!?])|^[\s.,:]+/g, '')
    .trim();
  return wordsOf(left).length ? left : text;
}

/**
 * [args] of a message or email with the person's whole name, as far as the request says it and a
 * contact has it ([named]): with only the first of two names in the call, the second went into the
 * message with the time to send after it, and neither was read (emulator sl-2, 28 Dec). The rest
 * of the name is taken off the head of the message.
 */
export async function wholeName(
  question: string,
  args: Args,
  key: 'text' | 'body',
  named: (name: string) => Promise<boolean>,
): Promise<Args> {
  const to = String(args.to ?? '').trim();
  const plain = plainText(question);
  const at = to ? plain.indexOf(plainText(to)) : -1;
  if (at < 0 || plain.length !== question.length || UNSPACED.test(to)) return args;
  let end = at + plainText(to).length;
  const more: string[] = [];
  while (more.length < 3) {
    const next = /^ ([\p{L}\p{M}\p{N}'-]+)/u.exec(plain.slice(end));
    if (!next || [...wordsOf(to), ...more].includes(next[1])) break;
    if (!(await named(question.slice(at, end + next[0].length)))) break;
    more.push(next[1]);
    end += next[0].length;
  }
  if (!more.length) return args;
  const text = String(args[key] ?? '');
  const rest = plainText(text).startsWith(`${more.join(' ')} `) ? text.trimStart().slice(more.join(' ').length).trimStart() : text; // prettier-ignore
  return { ...args, to: question.slice(at, end), ...(rest === text ? {} : { [key]: rest }) };
}

/** [args] of a message or email with the time to send it, or marked `unsure: 'send'` to be asked. */
export async function settledSend(
  tool: string,
  question: string,
  args: Args,
  now: Date,
  ask: Ask,
  half: HalfPass,
  /** The message the argument step writes for the request without its time. */
  textOf?: (question: string) => Promise<string>,
): Promise<Args> {
  if (tool !== 'message' && tool !== 'email') return args;
  if (question.length > 400) return args;
  const key = tool === 'email' ? 'body' : 'text';
  const text = String(args[key] ?? '');
  const at = String(args.at ?? '').trim();
  const filled = at ? parseWhen(at, now) : null;
  const own = !!at && plainText(question).includes(plainText(at));
  const { at: _at, ...rest } = args;
  const open: Args = { ...rest, unsure: 'send' };
  const inText = mayNameTime(text) || !!splitWhen(text).whenText;
  if (own) {
    // The whole time it is part of: "Friday at ten", copied from "Friday at ten to six", went at 10.
    const spot = placeOf(at, question, now);
    const cut = plainText(question).slice(spot.a, spot.b);
    const words = cut.length > plainText(at).trim().length ? cut : at;
    const read = await readSendWhen({ words }, question, now, ask, half);
    if (read) return read === at ? args : { ...args, at: read };
  } else if (
    !at &&
    !inText &&
    !timeMayBeLost(question, args) &&
    plainText(text) !== plainText(question)
  )
    return args;
  const said = parseSendWhen(
    await ask(sendWhenPrompt(question), SEND_WHEN_SYSTEM, SEND_WHEN_TOKENS).catch(() => ''),
    question,
    now,
  );
  // Written as a time to send, and none by this reading: the message's own when it has it too. A
  // time that neither the call nor the message holds is lost, whatever this reading says: asked.
  if (!said) {
    if (at) return inText ? rest : open;
    const lost = !inText && marksIn(question).some((m) => m.kind === 'clock');
    return lost ? open : args;
  }
  const place = said.words ? placeOf(said.words, question, now) : placeNear(said.other ?? '', question, now); // prettier-ignore
  const there = place ? plainText(question).slice(place.a, place.b) : '';
  const words = said.words ? there : '';
  // Inside the message too: its own, or moved there by the argument step.
  const plain = plainText(text);
  const core = timeIn(there, now);
  const inner = !!place && plain.includes(there.slice(core.a, core.b)) && core.b > core.a;
  const both = !!words && plain.includes(words);
  const spot = place && { a: place.a + core.a, b: place.a + core.b };
  const its = inner && spot ? belongsToText(plain, plainText(question), spot, now) : false;
  // The argument step may copy the request from its time on, or whole ("Tomorrow at six, the shop
  // is open"): the words beside the time are then the same in both and say nothing of whose it is.
  // Right after the person's name it is when to send; elsewhere at the message's head it is asked.
  const before = place ? wordsOf(plainText(question).slice(0, place.a)).at(-1) : undefined;
  const named = !!before && before === wordsOf(String(args.to ?? '')).at(-1);
  // After the name it is so however the step worded its copy ("please text Ana at six tomorrow").
  const copied = its !== false && !UNSPACED.test(there) && (named ? inner : both && !wordsOf(plain.slice(0, plain.indexOf(words))).length); // prettier-ignore
  // This reading has a clock time for when to send it, and the message begins with that time, or
  // with a name or two before it that follow the person's in the request (the rest of the name,
  // for all the call says): two readings that differ are asked about, never sent now. Words copied
  // with the person's name among them, or said in others, are no such reading.
  const head = plain.slice(0, plain.indexOf(there.slice(core.a, core.b)));
  const lead = wordsOf(head);
  const who = wordsOf(String(args.to ?? '')).at(-1) ?? '';
  const led = place ? (question.slice(0, place.a).match(/[\p{L}\p{M}\p{N}]+/gu) ?? []).slice(-1 - lead.length) : []; // prettier-ignore
  const surname = lead.length < 3 && led.slice(1).every((w, i) => /^\p{Lu}/u.test(w) && plainText(w) === lead[i]); // prettier-ignore
  const near = both && !wordsOf(there).includes(who) && (!lead.length || (surname && plainText(led[0] ?? '') === who)); // prettier-ignore
  if (its && !copied && !near) return at ? open : args;
  if (its === null && !copied) return open;
  const read = await readSendWhen({ ...said, words }, question, now, ask, half);
  // A day with no hour stays the message's own ("Text Karl tomorrow is fine").
  if (its && !copied) {
    const day = read ? parseWhen(read, now)?.allDay : UNSPACED.test(there) && !namesHour(there) && !/\p{Nd}/u.test(there); // prettier-ignore
    return at || !day ? open : args;
  }
  if (copied && !named) return its && read && parseWhen(read, now)?.allDay ? args : open;
  // A day with no hour after the name is as likely the message's ("Text Karl tomorrow is fine").
  if (copied && its && (!read || parseWhen(read, now)?.allDay)) return read && !at ? args : open;
  const time = read && parseWhen(read, now);
  if (!time || args.attach) return open;
  if (filled && !own && Math.abs(filled.at - time.at) > 90_000 && !/\p{Nd}/u.test(words))
    return open;
  let left = both ? without(text, words) : text;
  if (copied && place && plainText(question).length === question.length) {
    // The message alone, with none of the words that led to it; else what the request says after
    // the time.
    const after = question
      .slice(place.b)
      .replace(/^[\s,.:;]+/, '')
      .trim();
    const again = await textOf?.(`${question.slice(0, place.a).trimEnd()} ${question.slice(place.b).trimStart()}`); // prettier-ignore
    const clean = again && !mayNameTime(again) && plainText(after).includes(plainText(again));
    left = (clean ? again : after) || left;
  }
  // Words the request says after the time are the message, also where none were found before
  // (carried.ts found the instruction again, with the person's name and the time in it).
  const { carries, ...found } = rest;
  const has = copied && left !== text && carries === 'nothing';
  return { ...(has ? found : rest), ...(left === text ? {} : { [key]: left }), at: read };
}
