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
  namesLengthOfTime,
  plainText,
  spanIn,
} from '@/memory/moment-words';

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

/** The words of the request that say when to send it, and the minutes from now they come to. */
export type SendWhen = { words: string; minutes?: number };

/**
 * What the reply gives for when to send; null: now. No words: a time was read that is not written
 * so in the request, with the minutes only when the request names a length of time.
 */
export function parseSendWhen(reply: string, question: string): SendWhen | null {
  const [said, sum] = reply.split('\n')[0].split('=');
  const words = said.trim().replace(/^["'«「]+|["'»」.,:]+$/gu, ''); // prettier-ignore
  if (!words || /^(?:now|none)\b/i.test(words)) return null;
  const n = Number(/^\s*(\d{1,5})\b/.exec(sum ?? '')?.[1] ?? 0);
  const minutes = n ? { minutes: n } : {};
  if (plainText(question).includes(plainText(words))) return { words, ...minutes };
  if (!mayNameTime(question) && !splitWhen(question).whenText) return null;
  return { words: '', ...(namesLengthOfTime(question) ? minutes : {}) };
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

/** Whether [words], found in the message [text] too, belong to it, by the words beside them. */
function belongsToText(
  text: string,
  question: string,
  at: { a: number; b: number },
  now: Date,
): boolean | null {
  const plain = plainText(question);
  const said = plain.slice(at.a, at.b);
  const rest = plainText(text).replace(said, ' ');
  // Copied with the words it is said in ("the shop opens at 8"): the message's own.
  const mark = [...marksIn(said), ...momentsIn(said, now)][0];
  if (mark && wordsOf(said.slice(0, mark.a)).length > 2) return true;
  const has = (before: string | undefined, after?: boolean): boolean => {
    if (!before) return false;
    if (!UNSPACED.test(before)) return wordsOf(rest).includes(before);
    return rest.includes(after ? before.slice(0, 2) : before.slice(-2));
  };
  if (has(wordsOf(plain.slice(0, at.a)).at(-1))) return true;
  return has(wordsOf(plain.slice(at.b))[0], true) ? null : false;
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
  if (/\d\s?[:.h]\s?\d\d(?!\d)/.test(plainText(words))) return when;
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

/** [args] of a message or email with the time to send it, or marked `unsure: 'send'` to be asked. */
export async function settledSend(
  tool: string,
  question: string,
  args: Args,
  now: Date,
  ask: Ask,
  half: HalfPass,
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
    const read = await readSendWhen({ words: at }, question, now, ask, half);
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
  );
  // Written as a time to send, and none by this reading: the message's own when it has it too.
  if (!said) return !at ? args : inText ? rest : open;
  const place = said.words ? placeOf(said.words, question, now) : null;
  const words = place ? plainText(question).slice(place.a, place.b) : '';
  const both = !!words && plainText(text).includes(words);
  // Inside the message too: its own, or moved there by the argument step.
  const its = both && place ? belongsToText(text, question, place, now) : false;
  if (its) return at ? open : args;
  if (its === null) return open;
  const read = await readSendWhen({ ...said, words }, question, now, ask, half);
  const time = read && parseWhen(read, now);
  if (!time || args.attach) return open;
  if (filled && !own && Math.abs(filled.at - time.at) > 90_000 && !/\p{Nd}/u.test(words))
    return open;
  return { ...rest, ...(both ? { [key]: without(text, words) } : {}), at: read };
}
