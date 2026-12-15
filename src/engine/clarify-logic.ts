/**
 * Asking back when a request cannot be carried out as it stands: a word that points at something
 * the chat never named ("there", "it"), checked in code on the tool's arguments and the chat's
 * state instead of being left to the model's wording. Pure; tested in __tests__/clarify-test.ts.
 *
 * A stand-in ("it", "there", nothing) as the argument is always a question. A place or subject
 * the model wrote for a request that points ("what is the weather there") with nothing in the
 * chat to point at was made up, so it is a question too.
 */
import { parseWhen, TIME_WORDS } from '@/memory/followup-logic';
import { parseRepeat } from '@/memory/repeat-logic';

/** A word standing for what the request never said ("it", "that"), or nothing. */
export const STAND_IN =
  /^(?:about |to do |)?(?:|it|there|here|that|this|them|something|stuff|a thing|the thing)\W*$/i;

// "Is there a pharmacy", "there are two": not a place being pointed at.
const EXISTS =
  /\b(?:(?:is|are|was|were|be|been|if|whether|any|isn'?t|aren'?t|anyone|anybody|anything)\s+there|there(?:'s|\s+(?:is|are|was|were|will|has|have|had|isn'?t|aren'?t|should|would|could|might|must|exists?)))\b/gi;

// What is left of a subject once its time words are taken out: only these mean nothing by themselves.
const EMPTY_WORDS = new Set(
  'to do doing about please that it this them those these thing things there here something stuff the a'.split(
    ' ',
  ),
);

/**
 * Whether a reminder's subject is only a pronoun ("do that on Monday morning", "it"): the time
 * words taken out, nothing but pointing words is left.
 */
export function isStandInSubject(what: string): boolean {
  let s = ` ${what.toLowerCase()} `;
  for (const re of TIME_WORDS) s = s.replace(new RegExp(re.source, 'gi'), ' ');
  return s
    .split(/[^\p{L}']+/u)
    .filter(Boolean)
    .every((w) => EMPTY_WORDS.has(w));
}

/** The error the argument check gives for such a subject; the retry is told it. */
export const STAND_IN_ERROR =
  'what is only a pointing word (it, that): write the thing itself, as the exchange just before says';

/** Whether the request points at a place with "there" (not "is there …"). */
export function pointsAtPlace(question: string): boolean {
  return /\bthere\b/i.test(question.replace(EXISTS, ' '));
}

/** Each tool that takes a place, and the argument it goes in. */
export const PLACE_ARGS: Record<string, string> = {
  navigate: 'destination',
  trip: 'to',
  time_in: 'place',
  weather: 'place',
  sun_moon: 'place',
  alerts: 'place',
  links: 'near',
  event: 'place',
};

export const ASK_WHERE = 'Which place do you mean?';
export const ASK_WHERE_TO = 'Where do you want to go?';

/**
 * The question to ask when the request says "there" and no place stands behind it: the tool's
 * place argument is empty or a stand-in, or is a place the request never names while the chat
 * (empty here) held nothing it could have come from. Null: nothing to ask.
 */
export function askWhere(
  tool: string,
  args: Record<string, unknown>,
  question: string,
  chatEmpty: boolean,
): string | null {
  const key = PLACE_ARGS[tool];
  if (!key || !pointsAtPlace(question)) return null;
  const v = typeof args[key] === 'string' ? (args[key] as string).trim() : '';
  const ask = tool === 'navigate' || tool === 'trip' ? ASK_WHERE_TO : ASK_WHERE;
  if (!v || STAND_IN.test(v)) return ask;
  const named = question.toLowerCase().includes(v.toLowerCase());
  return !named && chatEmpty ? ask : null;
}

export const ASK_WHAT = 'What should I remind you about?';

/**
 * A reminder whose own words give only a pronoun as the thing ("remind me about it tomorrow"):
 * asked when the model found nothing to put there, or when the chat holds nothing it could have
 * meant. [own]: the thing as the request words it; [what]: the tool's argument.
 */
export function askWhat(own: string | null, what: string, chatEmpty: boolean): string | null {
  if (STAND_IN.test(what.trim()) || isStandInSubject(what)) return ASK_WHAT;
  return own !== null && STAND_IN.test(own.trim()) && chatEmpty ? ASK_WHAT : null;
}

/**
 * The error the argument check gives for time words the code cannot read (a time left in the
 * person's own language, or too vague): the retry is told to write them in English words the
 * reminder reader knows. Still unread after the retry, the call goes on as it is (tools.ts): the
 * card then shows the words as written, never a time the code made up.
 */
export const WHEN_ERROR =
  'when: write the time as English words (tomorrow at 9am, in 20 minutes, next Monday at 5pm, every weekday at 8)';

/** Whether time words are given and neither the time reader nor the repeat reader understands them. */
export function timeUnread(when: unknown, now: Date = new Date()): boolean {
  if (typeof when !== 'string' || !when.trim()) return false;
  return !parseWhen(when, now) && !parseRepeat(when);
}

/** Tools that go to a person, and the argument that names them. */
export const WHO_ARGS: Record<string, string> = { message: 'to', email: 'to', call: 'to' };
export const ASK_WHO = 'Who do you mean?';

/** Whether two words are one name written a little differently ("Jon", "Jonathan"; "Mum", "Mom"). */
function sameName(said: string, written: string): boolean {
  if (said.length < 3 || written.length < 3) return false;
  if (written.startsWith(said) || said.startsWith(written)) return true;
  if (Math.abs(said.length - written.length) > 1) return false;
  // One letter changed, added or left out.
  let i = 0;
  while (i < said.length && said[i] === written[i]) i++;
  const a = said.slice(i);
  const b = written.slice(i);
  return a.slice(1) === b.slice(1) || a.slice(1) === b || a === b.slice(1);
}

/**
 * A recipient the model wrote that neither the request nor the chat it read (the exchange before
 * it and the list of recent things, [chat]) names: a guess, so it is a question, also when the
 * phone's contacts know the name (phone, 15 Dec: a message to a pronoun with nothing before it
 * went to a contact, "Which Sam…?", instead of asking who). [chat] null: the chat is not known
 * here (a step of a longer request), and nothing is asked. Letters only, so a name in any script
 * is compared as written; an address or number (digits, @) is the person's own and stands.
 */
export function guessedRecipient(
  tool: string,
  args: Record<string, unknown>,
  question: string,
  chat: string | null,
): string | null {
  const key = WHO_ARGS[tool];
  if (!key || chat === null) return null;
  const v = typeof args[key] === 'string' ? (args[key] as string).trim() : '';
  if (!v || STAND_IN.test(v) || /[\d@]/.test(v)) return null;
  const said = `${question}\n${chat}`.toLowerCase();
  const saidWords = said.split(/[^\p{L}]+/u).filter(Boolean);
  const words = v
    .toLowerCase()
    .split(/[^\p{L}]+/u)
    .filter((w) => w.length >= 2);
  const named = (w: string) => said.includes(w) || saidWords.some((s) => sameName(s, w));
  return words.length > 0 && !words.some(named) ? v : null;
}
