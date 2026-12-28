/**
 * Asking back when a request cannot be carried out as it stands: a word that points at something
 * the chat never named ("there", "it"), checked in code on the tool's arguments and the chat's
 * state instead of being left to the model's wording. Pure; tested in __tests__/clarify-test.ts.
 *
 * A stand-in ("it", "there", nothing) as the argument is always a question. A place or subject
 * the model wrote for a request that points ("what is the weather there") with nothing in the
 * chat to point at was made up, so it is a question too.
 */
import {
  namedDays,
  namesSeveralDays,
  parseReminderRequest,
  parseWhen,
  readUntil,
  splitWhen,
  TIME_WORDS,
} from '@/memory/followup-logic';
import { parseRepeat } from '@/memory/repeat-logic';

/** A word standing for what the request never said ("it", "that"), or nothing. */
export const STAND_IN =
  /^(?:about |to do |)?(?:|it|there|here|that|this|them|something|stuff|a thing|the thing)[^\p{L}\p{N}]*$/iu;

// "Is there a pharmacy", "there are two": not a place being pointed at.
const EXISTS =
  /\b(?:(?:is|are|was|were|be|been|if|whether|any|isn'?t|aren'?t|anyone|anybody|anything)\s+there|there(?:'s|\s+(?:is|are|was|were|will|has|have|had|isn'?t|aren'?t|should|would|could|might|must|exists?)))\b/gi;

// What is left of a subject once its time words are taken out: only these mean nothing by themselves.
const EMPTY_WORDS = new Set(
  'to do doing about please that it this them those these thing things there here something stuff the a one ones'.split(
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
  places: 'near',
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

/** Asked when a repeat is to stop and the words for its end are no day. */
export const ASK_REMINDER_STOP = 'When should the reminder stop? Say a day, e.g. 31 March.';
export const ASK_ROUTINE_STOP = 'When should the routine stop? Say a day, e.g. 31 March.';

/** The error for an end of a repeat the time reader cannot read (untilUnread). */
export const UNTIL_ERROR =
  'until: write the last day as English words (31 March, next Friday, in 3 months), or leave it empty';

/** Whether an end of a repeat is given and the time reader cannot read it. */
export function untilUnread(until: unknown, now: Date = new Date()): boolean {
  return typeof until === 'string' && !!until.trim() && readUntil(until, now) == null;
}

/** Whether time words are given and neither the time reader nor the repeat reader understands them. */
export function timeUnread(when: unknown, now: Date = new Date()): boolean {
  if (typeof when !== 'string' || !when.trim()) return false;
  return !parseWhen(when, now) && !parseRepeat(when);
}

/** Tools that go to a person, and the argument that names them. */
export const WHO_ARGS: Record<string, string> = { message: 'to', email: 'to', call: 'to' };
export const ASK_WHO = 'Who do you mean?';

/** Tools about one person, and the argument that names them: [WHO_ARGS]' and the contact tools. */
export const PERSON_ARGS: Record<string, string> = {
  ...WHO_ARGS,
  contact_number: 'name',
  change_contact: 'name',
};

/** The person a call of [tool] is about, as its arguments name them; null for a number or none. */
export function personOf(tool: string, args: Record<string, unknown>): string | null {
  const key = PERSON_ARGS[tool];
  const v = key && typeof args[key] === 'string' ? (args[key] as string).trim() : '';
  return v && !STAND_IN.test(v) && !/[\d@]/.test(v) ? v : null;
}

/**
 * The reason a message's recipient is asked for once more: the name written is no contact, and
 * the chat was just about a person who is ([person]). The model chooses: that person, when the
 * request points at them ("text him", in any language), else the name as the request says it.
 * Phone, 21 Dec: "Text him I will be late" while the card for Sam Okafor's number waited was
 * filled with the pointing word itself, and the reply was that no such contact was found.
 */
export const unknownWhoReason = (key: string, person: string): string =>
  `${key}: that is no one in my contacts. The chat was just about ${JSON.stringify(person)}: if the request points at that person without naming them, write ${JSON.stringify(person)}; else write the name just as the request says it`;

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

/**
 * Tools that act on one thing the person already has, and the argument that names it: a calendar
 * event to move or delete, a to-do to tick off, change or delete.
 */
export const TARGET_ARGS: Record<string, string> = {
  move_event: 'event',
  delete_event: 'event',
  todo_list: 'title',
};

/** The to-do list's operations that act on a thing already on it. */
const ON_EXISTING = new Set(['done', 'change', 'delete']);

export const ASK_WHICH = 'Which one do you mean?';
export const ASK_SEND_WHEN = 'When should it go? Say a time later today or after.';
export const FILES_GO_NOW = "I can't schedule a photo or file to send later.";

/** An event to change that the calendar does not hold: said, and which one is asked. */
export const noSuchEvent = (name: string) =>
  `There is no event called “${name.trim()}” in your calendar. ${ASK_WHICH}`;

/** The words of [s] of two letters or more, in any script, lower-cased. */
const wordsOf = (s: string) =>
  s
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length >= 2);

/**
 * Whether a move's target [target] holds every word of its new time (`to` for an event, `when` for
 * a reminder changed on the list; with none written, the request's own time words): the request
 * copied as the target, not a thing it names. The whole request filled as the event left the new
 * time empty, so the move asked when instead of which one (probe, 21 Dec).
 */
export function copiesNewTime(
  tool: string,
  args: Record<string, unknown>,
  target: string,
  question: string,
): boolean {
  const key = tool === 'move_event' ? 'to' : tool === 'todo_list' ? 'when' : null;
  if (!key) return false;
  const str = (k: string) => (typeof args[k] === 'string' ? (args[k] as string).trim() : '');
  const written = str(key);
  const own = wordsOf(target);
  if (written) {
    const to = wordsOf(written);
    return to.length > 0 && own.length > to.length && to.every((w) => own.includes(w));
  }
  // No new time written: the target is the request copied when it holds the request's time words
  // and nearly all its other words too, and nothing else changes (a rename keeps "my 3pm
  // meeting" as the event's name).
  if (tool !== 'move_event' || str('title') || str('place')) return false;
  const to = wordsOf(splitWhen(question).whenText);
  const all = wordsOf(question);
  return (
    to.length > 0 &&
    own.length > to.length &&
    to.every((w) => own.includes(w)) &&
    all.filter((w) => own.includes(w)).length >= all.length * 0.8
  );
}

/**
 * The thing an action works on, when it is a guess: only a pointing word ("move it to Friday"
 * filled as event "it"), or a name that neither the request nor the chat before it ([chat]: the
 * exchange before and the list of recent things; null when the chat holds nothing) says anywhere,
 * so the model made it up. Then the person is asked which one, before any card (blind round 14
 * Dec, f-002: a target was guessed instead of asked). Null: nothing to ask. A delete with no event
 * named deletes what is in the time it names, so an empty one is no guess.
 */
export function guessedTarget(
  tool: string,
  args: Record<string, unknown>,
  question: string,
  /** Undefined: the chat's words are not known here (a part, a task step): only a stand-in is asked. */
  chat: string | null | undefined,
): string | null {
  const key = TARGET_ARGS[tool];
  if (!key) return null;
  if (tool === 'todo_list' && !ON_EXISTING.has(String(args.do))) return null;
  const v = typeof args[key] === 'string' ? (args[key] as string).trim() : '';
  if (!v) return tool === 'move_event' ? ASK_WHICH : null;
  // Only pointing words, with or without time words ("that one on Friday", "the thing"): no
  // thing is named.
  if (STAND_IN.test(v) || isStandInSubject(v)) return ASK_WHICH;
  // The request itself written as the target: an event's name never holds the new time it moves
  // to, so a target that holds the move's own time words ("move it to Friday at 3" filled whole
  // as the event) names no event (blind round 14 Dec, f-002, open after #598: the request's words
  // became the thing to move). Two arguments compared, in any language.
  if (copiesNewTime(tool, args, v, question)) return ASK_WHICH;
  if (chat === undefined) return null;
  const said = [...wordsOf(question), ...wordsOf(chat ?? '')];
  // A word is said when the request or chat has it, or the same word with another ending
  // ("meeting", "meetings").
  const isSaid = (w: string) =>
    said.some(
      (x) => x === w || (Math.min(x.length, w.length) >= 4 && (x.startsWith(w) || w.startsWith(x))),
    );
  const own = wordsOf(v);
  // A move's target made up as much as it was taken from what was said ("the dentist appointment"
  // for "move my appointment"): which one is meant is the person's to say, not a guess on the
  // card (blind round 14 Dec, f-002, open after #582: an unclear move still got a guessed target).
  // Elsewhere only a target made up whole is asked: a delete or a to-do names its time or item.
  // A move (an event to a new time, a reminder on the list changed) asks also for one word of
  // four letters or more that nothing said: "the team meeting" for "move the meeting" took the
  // short words said ("the") as half of it, and the made-up "team" went on the card (f-002, open
  // after #585). Short words alone ("the dentist" for "move dentist") are no guess.
  const unsaidWords = own.filter((w) => !isSaid(w));
  const unsaid = unsaidWords.length;
  const moves = tool === 'move_event' || (tool === 'todo_list' && args.do === 'change');
  const guessed = moves
    ? unsaid >= own.length - unsaid || unsaidWords.some((w) => w.length >= 4)
    : unsaid === own.length;
  return own.length > 0 && guessed ? ASK_WHICH : null;
}

/** How the refusal of a list add whose title is not only the things begins (titleNotThings). */
export const TITLE_ERROR =
  'title: it holds words of the request that are not things to add; write only the things themselves, a comma between every two, without the words that ask, thank, say why or name the list';

/** Every word of [s] with where it starts and ends, in any script, lower-cased. */
const wordsAt = (s: string) =>
  [...s.toLowerCase().matchAll(/[\p{L}\p{N}]+/gu)].map((m) => ({
    w: m[0],
    from: m.index,
    to: m.index + m[0].length,
  }));

/**
 * Whether the title of a list add holds more of the request than the things to add, read from
 * where its words sit in the request, never from what they mean:
 * - the request copied: the title starts with the request's first word and holds nearly all of
 *   its words ("put … on my packing list before I forget" written whole as the one thing);
 * - closing words taken along: the title follows the request word for word, skips two or more
 *   of its words (the list's name) and then goes on to the request's end with no comma before
 *   that part, so the last thing ends in words said after the list was named.
 * The argument step is then asked once more (fill-call.ts), and the model says what the things
 * are: code only finds that the title joins parts of the request that stood apart. Several things
 * came back as one entry holding them all and the request's closing words (blind round 14 Dec,
 * f-029). A title in other words than the request's is left alone.
 */
export function titleNotThings(args: Record<string, unknown>, question: string): boolean {
  if (args.do !== 'add' || typeof args.title !== 'string') return false;
  const title = args.title;
  const t = wordsAt(title);
  const q = wordsAt(question).map((x) => x.w);
  if (!t.length || q.length < 5) return false;
  const at: number[] = [];
  let from = 0;
  for (const { w } of t) {
    const i = q.indexOf(w, from);
    if (i < 0) return false;
    at.push(i);
    from = i + 1;
  }
  if (at[0] === 0 && t.length >= q.length * 0.8) return true;
  for (let k = t.length - 1; k > 0; k--) {
    if (at[k] - at[k - 1] <= 2) continue;
    const between = title.slice(t[k - 1].to, t[k].from);
    return at[t.length - 1] >= q.length - 2 && !/[,;，、；]/u.test(between);
  }
  return false;
}

/**
 * The things a list add adds, asked of the model in a short pass of its own (fill-call.ts
 * thingsAsked): one thing a line, in the request's words. The argument step writes the tool's
 * arguments as JSON, and its title came back as the request copied, with the request's closing
 * words on the last thing, or with the things of another language's "and" left as one (blind
 * round 14 Dec, f-029; probes, 22 Dec: 2 of 7 list adds clean). Asked only this, with worked cases
 * in several languages, the 2B model named the things alone in 11 of 12 made-up adds (22 Dec).
 * Code only checks that every word it wrote is the request's own. The worked cases are made up.
 */
export const THINGS_SYSTEM =
  'You name the things a request asks to add to a list. You do not answer it.\n' +
  'Write only the things themselves, one on each line, in the request\'s own words: never the words that ask, thank, say why or when, and never the list\'s name. A thing with "and" in its name (fish and chips) stays on one line.\n\n' +
  (
    [
      [
        "Could you put gaffer tape, two paintbrushes and white spirit on the DIY list, I'm going on Sunday",
        ['gaffer tape', 'two paintbrushes', 'white spirit'],
      ],
      ['Schreib Batterien und Klebeband auf die Liste, danke dir', ['Batterien', 'Klebeband']],
      ['añade pan a la lista de la compra por favor', ['pan']],
      [
        'To-do list: add call the bank and renew the passport, cheers',
        ['call the bank', 'renew the passport'],
      ],
    ] as const
  )
    .map(([q, things]) => `Request: ${JSON.stringify(q)}\n${things.join('\n')}`)
    .join('\n\n');

export const thingsPrompt = (question: string) =>
  `Request: ${JSON.stringify(question.slice(0, 600))}`;

/** The most things one add holds: a longer reply is no list of things. */
export const THINGS_MAX = 20;

/**
 * The things pass's lines as the things, or null when it is no clean answer: no line, too many,
 * or a word that the request does not hold (the model made something up, or answered instead).
 */
export function parseThings(reply: string, question: string): string[] | null {
  const said = new Set(wordsAt(question).map((x) => x.w));
  const lines = reply
    .split('\n')
    .map((l) =>
      l
        .replace(/^\s*(?:[-*•]|\p{Nd}{1,2}[.)])\s*/u, '')
        .replace(/[,;，、；]+/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim(),
    )
    .filter(Boolean);
  if (!lines.length || lines.length > THINGS_MAX) return null;
  const own = (l: string) => {
    const w = wordsAt(l);
    return w.length > 0 && w.every((x) => said.has(x.w));
  };
  return lines.every(own) ? [...new Set(lines)] : null;
}

/**
 * Whether a list add's title may hold more than one thing, or more than the thing: a separator in
 * it or in the request, three words or more, or words of the request that are no thing
 * (titleNotThings). Then the things pass is asked; "add stamps" is not.
 */
export function mayListThings(args: Record<string, unknown>, question: string): boolean {
  if (args.do !== 'add' || typeof args.title !== 'string' || !args.title.trim()) return false;
  const sep = /[,;，、；\n]/u;
  return (
    sep.test(args.title) ||
    sep.test(question) ||
    wordsAt(args.title).length >= 3 ||
    titleNotThings(args, question)
  );
}

/** An event whose day or time could not be read, or was read two ways. */
export const askEventTime = (title: string) => `When should "${title}" be? Say a day and time.`;
export const ASK_EVENT_CLOCK = 'What time does it start?';
export const ASK_REMIND_TIME = 'What time should I remind you?';
export const ASK_ROUTINE_TIME = 'What time should I do it?';
export const ASK_REPEAT =
  'How often should it repeat? I can do just once, every day, every weekday, one day a week, every month or every year.';
/** A rhythm the app cannot keep (every other week, the first Monday): said, and what it can do. */
export const CANT_REPEAT_SO =
  'I can’t repeat something that way, so I haven’t set it. I can do just once, every day, every weekday, one day a week, every month or every year. Which would you like?';
export const ALARM_CANT_REPEAT_SO =
  'An alarm in the Clock app can’t repeat that way, so I haven’t set one. It can ring on days of the week. Which days should it ring on?';
export const ASK_REPEAT_DAY =
  'Which day should it repeat on? I can do one day a week, every weekday, or a day of the month.';
export const ASK_ALARM_DAYS = 'Which days should the alarm ring on?';
export const ALARM_HAS_NO_END =
  'An alarm in the Clock app can’t stop by itself on a set day, so I haven’t set one. I can remind you until then instead, or set the alarm with no end.';
export const ALARM_NOT_THAT_DAY =
  'The Clock app can’t set an alarm for that day: a single alarm rings within the next 24 hours, and a repeating one on days of the week. I can remind you on that day instead.';

/** What to ask for a part of a repeat that is not settled (repeat-parts-logic.ts `unsure`). */
function askUnsure(tool: string, unsure: unknown): string | null {
  switch (unsure) {
    case 'time':
      return tool === 'reminder' ? ASK_REMIND_TIME : tool === 'routine' ? ASK_ROUTINE_TIME : 'What time should the alarm ring?'; // prettier-ignore
    case 'when':
      return ASK_REMIND_WHEN;
    case 'repeat':
      return tool === 'alarm' ? ASK_ALARM_DAYS : ASK_REPEAT;
    case 'rhythm':
      return tool === 'alarm' ? ALARM_CANT_REPEAT_SO : CANT_REPEAT_SO;
    case 'day':
      return tool === 'alarm' ? ASK_ALARM_DAYS : ASK_REPEAT_DAY;
    case 'until':
      return tool === 'routine' ? ASK_ROUTINE_STOP : ASK_REMINDER_STOP;
    case 'alarm_end':
      return ALARM_HAS_NO_END;
    case 'alarm_day':
      return ALARM_NOT_THAT_DAY;
    default:
      return null;
  }
}

export const ASK_REMIND_WHEN = 'When should I remind you? Say a day or a time.';

/** How the error for a reminder's day left unchosen among several begins (dayNotChosen). */
export const DAY_NOT_CHOSEN = 'when: the request names more than one day';

/**
 * A reminder filled with no day of the ones its request names, when it names more than one ("in
 * October" for the reminder, "in March" as background): the argument step is asked once more,
 * told the days the time reader found in the request, to write the reminder's own in its when.
 * Filled with no when, the card had no date and asked when although the month was said, and the
 * request's words stayed in its text (blind round 14 Dec, f-024, open after #585). The model
 * chooses which day is the reminder's; code only finds the days and checks the when is one of
 * them. Null: nothing to ask again (one day or none named, a repeat, or the when is one of them).
 */
export function dayNotChosen(
  args: Record<string, unknown>,
  question: string,
  now: Date,
): string | null {
  const days = namedDays(question, now);
  if (days.length < 2) return null;
  const when = typeof args.when === 'string' ? args.when.trim() : '';
  if (args.repeat || (when && parseRepeat(when))) return null;
  const at = when ? parseWhen(when, now) : null;
  if (at && days.some((d) => d.day === new Date(at.at).setHours(0, 0, 0, 0))) return null;
  return `${DAY_NOT_CHOSEN} (${days.map((d) => `"${d.words}"`).join(', ')}): write in when the one the reminder is for, in the request's words`;
}

/**
 * A repeat the model wrote for a reminder whose request names more than one day and states no
 * repeat the repeat reader reads: two days named are a choice between them (the reminder's and one
 * told as background), not a rule, and "in September" beside "in December" came back "every month"
 * (blind round 14 Dec, f-024, open after #598). Only where the time reader reads the days, so a
 * repeat written for words it cannot read (another language) stands.
 */
export function withoutUnsaidRepeat(
  args: Record<string, unknown>,
  question: string,
  now: Date,
): Record<string, unknown> {
  if (!args.repeat || parseRepeat(question) || !namesSeveralDays(question, now)) return args;
  const out = { ...args };
  delete out.repeat;
  return out;
}

/** The repeat rules a reminder's `repeat` argument takes (tools-logic.ts). */
const REPEAT_RULES = new Set(['daily', 'weekdays', 'weekly', 'monthly', 'yearly']);

/**
 * A reminder filled with its repeat as the time words and no `repeat` ("daily", "monthly",
 * "every year" in `when`, written for "jeden Tag um 8 Uhr", "chaque mois", "todos os anos":
 * neutral bench, 22 Dec: 5 of 16): the rule goes to `repeat`, where the card and the reader look
 * for it, and the `when` is left empty, so the request's own clock time is read into it
 * (when-neutral-logic.ts saidWhen) and not lost. Only when the time words are nothing but the
 * repeat's own words, as the model writes them, in English.
 */
export function repeatOutOfWhen(args: Record<string, unknown>): Record<string, unknown> {
  const when = typeof args.when === 'string' ? args.when.trim() : '';
  if (!when || args.repeat) return args;
  const said = parseRepeat(when);
  if (!said || !REPEAT_RULES.has(said.repeat)) return args;
  if (/[\p{L}\p{N}]/u.test(when.replace(said.words, ''))) return args;
  const { when: _when, ...rest } = args;
  return { ...rest, repeat: said.repeat };
}

/**
 * Whether a reminder repeats, asked of the model with a yes or a no when the argument pass wrote
 * a repeat and the request has no repeat words the English reader reads (repeat-logic.ts
 * parseRepeat): a request in another language, or an English one with none. A reminder for one
 * named day came back weekly, and one for tomorrow daily (neutral bench, 22 Dec: an English, a
 * Japanese and a Polish request of five that do not repeat), and the English reader's rule, which
 * wins where it reads one, read nothing there (docs/ENGLISH-ONLY-AUDIT.md M7).
 * The question is whether the request has a word for "every": asked which of two it is by
 * letter (one time, again and again), the model gave the first letter 16 times of 16 in either
 * order; asked for the rule by its word it called a named weekday weekly; asked this, it was
 * right 16 of 16 in nine languages (local model, 22 Dec). Only a clear "no" takes the repeat out.
 */
export const REPEAT_SYSTEM = 'You read requests for reminders. Reply with yes or no.';

export const REPEAT_TOKENS = 3;

export const repeatPrompt = (question: string) =>
  `Request: ${JSON.stringify(question.slice(0, 300))}
Does the request have a word that means "every" or "each" (every day, each week, daily, weekly, monthly, yearly)? yes or no:`;

/** True for a repeat, false for none, null when the reply is neither a yes nor a no. */
export function parseRepeats(reply: string): boolean | null {
  const m = /^[\s"'`*([]*(yes|no)(?![a-z])/i.exec(reply.normalize('NFKC'));
  return m ? m[1].toLowerCase() === 'yes' : null;
}

/**
 * [args] without a repeat the request does not ask for ([repeatPrompt]); asked only when the
 * arguments hold a repeat and the English reader reads none in the request.
 */
export async function withAskedRepeat(
  args: Record<string, unknown>,
  question: string,
  ask: (prompt: string, system: string, maxTokens: number) => Promise<string>,
): Promise<Record<string, unknown>> {
  if (!args.repeat || parseRepeat(question)) return args;
  const reply = await ask(repeatPrompt(question), REPEAT_SYSTEM, REPEAT_TOKENS).catch(() => '');
  if (parseRepeats(reply) !== false) return args;
  const { repeat: _repeat, ...rest } = args;
  return rest;
}

/**
 * One question, asked when a reminder's request names more than one day and its arguments chose
 * none of them (dayNotChosen): which of the days, each as the request words it, the reminder is
 * for. A one-letter choice the 2B model keeps to better than writing the day into its arguments,
 * which left the when empty twice and the person was asked when although the day was said (blind
 * round 14 Dec, f-024, open after #598). The model chooses; code only lists the days the time
 * reader found. Its worked cases are made up.
 */
export const DAY_CHOICE_SYSTEM =
  'You read one reminder request that names more than one day. You do not answer it.\n' +
  'Say which day the reminder itself is for, not a day told only as background (when something happened before, or a date it is about).\n' +
  'One letter.\n\n' +
  (
    [
      [
        'Remind me in June to clear the gutters, they overflowed in February',
        ['in June', 'in February'],
        'A',
      ],
      [
        'The car tax ran out in April last time, so remind me in March to pay it',
        ['in April', 'in March'],
        'B',
      ],
      [
        'On Friday remind me to call the vet about the jab on Tuesday',
        ['On Friday', 'on Tuesday'],
        'A',
      ],
    ] as const
  )
    .map(([m, d, x]) => dayChoicePrompt(m, d) + ` ${x}`)
    .join('\n\n');

/** The day choice's prompt: the request, then each day as its words say it, lettered. */
export function dayChoicePrompt(question: string, days: readonly string[]): string {
  const lines = days.slice(0, 6).map((d, i) => `${String.fromCharCode(65 + i)}: "${d}"`);
  return `Request: "${question.slice(0, 600)}"\n${lines.join('\n')}\nLetter:`;
}

/** The day the choice's letter names, as the request words it, or null (no clear letter). */
export function parseDayChoice(text: string, days: readonly string[]): string | null {
  const m = /^\W*([A-F])\b/.exec(text.trim());
  const i = m ? m[1].charCodeAt(0) - 65 : -1;
  return i >= 0 && i < Math.min(days.length, 6) ? days[i] : null;
}

export const ASK_MOVE_TO = 'When should it move to? Say a day and time.';

/**
 * An event move with no new time the time reader can read ("move it later", "push it back a
 * bit", nothing) while nothing else about it changes: the move tool itself can only ask when to
 * (actions.ts moveEventTo), but only after its card was tapped, so the card showed a move with
 * no time (blind round 14 Dec, f-002). Asked before any card instead. Null: a time it reads, or
 * a rename or new place.
 */
export function unclearMove(tool: string, args: Record<string, unknown>, now: Date): string | null {
  if (tool !== 'move_event') return null;
  const str = (k: string) => (typeof args[k] === 'string' ? (args[k] as string).trim() : '');
  const to = str('to');
  if (to) return parseWhen(to, now) ? null : ASK_MOVE_TO;
  return str('title') || str('place') ? null : ASK_MOVE_TO;
}

/**
 * What to ask the person before a tool call goes any further, card or not: the place a "there"
 * never named, the thing a reminder is about when only a pointer was given, the one thing an
 * action works on when it is a guess, or the person a message goes to when the request never
 * names them (`who`: asked also when a contact has that name). One place for the app (tools.ts runTool, before its approval gate) and the blind
 * round's runner, so a card never shows a guess that a question should have settled (blind round
 * 14 Dec, f-002: these questions came only after the card, in the tool's own run).
 */
export function askBeforeCall(
  tool: string,
  args: Record<string, unknown>,
  question: string,
  o: {
    /** Nothing earlier in the chat for "there" or "it" to mean. */
    chatEmpty: boolean;
    /** The chat's words before the request (the exchange before, the recent things), when known. */
    chat?: string;
    now: Date;
  },
): { ask: string } | { who: string } | null {
  const where = askWhere(tool, args, question, o.chatEmpty);
  if (where) return { ask: where };
  // A time to send that the call lost (send-when.ts): asked, never sent or opened now.
  if (args.unsure === 'send') return { ask: args.attach ? FILES_GO_NOW : ASK_SEND_WHEN };
  // A date that does not exist, or not on the weekday said: the question is worked out already.
  if (['event', 'reminder', 'alarm', 'move_event', 'draft'].includes(tool) && String(args.unsure ?? '').includes(' ')) return { ask: String(args.unsure) }; // prettier-ignore
  const open = tool === 'event' ? null : askUnsure(tool, args.unsure);
  if (open) return { ask: open };
  if (tool === 'reminder') {
    const own = parseReminderRequest(question, o.now);
    // Its time was said in words that were read two ways (spoken-when.ts).
    if (args.unsure === 'time') return { ask: ASK_REMIND_TIME };
    if (args.unsure === 'when') return { ask: ASK_REMIND_WHEN };
    const what = typeof args.what === 'string' ? args.what : '';
    const unsaid = askWhat(own?.title ?? null, what, o.chatEmpty);
    if (unsaid) return { ask: unsaid };
    // Several days named and none written as the reminder's: which one is asked, never the first
    // taken (blind round 14 Dec, f-024).
    const when = typeof args.when === 'string' ? args.when.trim() : '';
    if (!when && !args.repeat && namesSeveralDays(question, o.now)) return { ask: ASK_REMIND_WHEN };
  }
  // Its day was read two ways, or its clock time was lost (said-day.ts).
  if (tool === 'event' && args.unsure === 'time') return { ask: ASK_EVENT_CLOCK };
  if (tool === 'event' && args.unsure === 'when') return { ask: askEventTime(String(args.title ?? '')) }; // prettier-ignore
  const target = guessedTarget(tool, args, question, o.chatEmpty ? null : o.chat);
  if (target) return { ask: target };
  const move = unclearMove(tool, args, o.now);
  if (move) return { ask: move };
  // The argument step found nobody named (who-named.ts) and left the person out.
  if (WHO_ARGS[tool] && args[WHO_ARGS[tool]] === '') return { who: '' };
  const who = guessedRecipient(tool, args, question, o.chat ?? (o.chatEmpty ? '' : null));
  return who ? { who } : null;
}

/** The error the argument check gives for a time taken from the prompt's clock; the retry is told it. */
export const NOW_COPIED_ERROR =
  'a time or day was taken from Now, not from the request: write only the time and days the request says (Now is only for times said from now, such as in 10 minutes)';

const hhmm = (d: Date): string =>
  `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

/**
 * The arguments whose time or day is the prompt's own clock, which the request never said: an
 * alarm "for 7" filled as the minute it is now, a single repeat day that is only today, time words
 * that read as this very minute (multi bench, 15 Dec: "Set an alarm for 7" came back 10:00 on
 * Saturday, the Now line of the argument prompt). Read by the time readers the app already has,
 * never word lists: a time is copied when it is now to the minute while the request's own words
 * do not give now (a relative "in 10 minutes" gives a later time, so it never matches); a day is
 * copied when it is only today and the request's days do not name it. Empty: nothing copied.
 */
export function nowCopied(
  args: Record<string, unknown>,
  question: string,
  now: Date,
  days: (said: string) => number[],
): string[] {
  const minute = (t: number) => Math.floor(t / 60_000);
  const saidNow = (() => {
    const w = parseWhen(question, now);
    return !!w && !w.allDay && minute(w.at) === minute(now.getTime());
  })();
  const hour = now.getHours();
  const hourSaid = new RegExp(`(^|\\D)0?(${hour}|${hour % 12 || 12})(\\D|$)`).test(question);
  const out: string[] = [];
  const drift = (h: number, m: number) => shiftedByNumber(h, m, question, now);
  for (const [k, v] of Object.entries(args)) {
    if (typeof v !== 'string' || !v.trim()) continue;
    if (/^\d{1,2}:\d{2}$/.test(v.trim())) {
      const [h, m] = v.trim().split(':').map(Number);
      if ((h === hour && m === now.getMinutes() && !hourSaid && !saidNow) || drift(h, m))
        out.push(k);
      continue;
    }
    if (k === 'days') {
      const d = days(v);
      if (d.length === 1 && d[0] === now.getDay() && !days(question).includes(d[0])) out.push(k);
      continue;
    }
    // Time words with a clock time in them (the copy is "Sat Nov 28 2026 10:00"); a message's
    // text with "now" in it is no time argument.
    if (!/\d{1,2}[:.]\d{2}/.test(v)) continue;
    // The reader moves a time already past to its next day, so the clock's minute is compared.
    const w = parseWhen(v, now);
    if (w && !w.allDay && hhmm(new Date(w.at)) === hhmm(now) && !saidNow && !hourSaid) out.push(k);
    else if (w && !w.allDay) {
      const d = new Date(w.at);
      if (drift(d.getHours(), d.getMinutes())) out.push(k);
    }
  }
  return out;
}

/**
 * Whether the clock time [h]:[m] is the prompt's Now moved on by one of the request's other
 * numbers, as minutes or hours, which the request never gives as that time: a length said for
 * another thing, carried into this one ("a timer for 5 minutes, no, an alarm for 6 instead" came
 * back as an alarm at Now plus five minutes; phone, 20 Dec). Only when the request says more than
 * one number (a time said as "in 20 minutes" alone is that time), the minute itself is not one of
 * them, and the request's own time words do not read as that time. Numbers by their digits, any
 * language.
 */
export function shiftedByNumber(h: number, m: number, question: string, now: Date): boolean {
  const said = (question.match(/\d+/g) ?? []).map(Number);
  if (said.length < 2 || said.includes(m)) return false;
  const cur = now.getHours() * 60 + now.getMinutes();
  const ahead = (h * 60 + m - cur + 1440) % 1440;
  if (!ahead || !said.some((n) => n === ahead || n * 60 === ahead)) return false;
  const w = parseWhen(question, now);
  return !(w && !w.allDay && hhmm(new Date(w.at)) === hhmm(new Date(0, 0, 0, h, m)));
}
