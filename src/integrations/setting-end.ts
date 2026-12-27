/**
 * A phone setting changed "until" a time or "for" a length of time ("mute the ringer until
 * noon", "switch off Bluetooth for the next two hours"): where the end is, which setting and
 * value the request names, and what Sidekick can honestly do at that end. Pure; tested in
 * __tests__/setting-end-test.ts. Android lets an app end only Do Not Disturb and the ringer by
 * itself; Wi-Fi, Bluetooth, airplane mode and the other switches are the user's to flip, so for
 * those the reply says so and offers a reminder.
 */
import { t } from '@/i18n';
import { parseWhen } from '@/memory/followup-logic';
import { mayNameTime, momentsIn, namesHours } from '@/memory/moment-words';

const NUMBER_WORDS: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, couple: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8,
  nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, ninety: 90,
}; // prettier-ignore
const UNIT_MS: Record<string, number> = {
  min: 60_000,
  hour: 3_600_000,
  hr: 3_600_000,
  day: 86_400_000,
};

const DURATION =
  /\bfor\s+(?:the\s+next\s+|the\s+following\s+|about\s+|another\s+)?(half\s+an?|an?|a\s+couple\s+of|\d+(?:\.\d+)?|[a-z]+)\s+(minutes?|mins?|hours?|hrs?|days?)\b/i;
const REST_OF =
  /\bfor\s+the\s+rest\s+of\s+(?:the\s+|my\s+|this\s+)?(day|afternoon|evening|night|morning)\b/i;
const OVERNIGHT = /\b(?:overnight|for\s+the\s+night|through\s+the\s+night)\b/i;
const UNTIL = /\b(?:until|till|til)\s+(.+?)[.!?]*$/i;

/** A bare clock time ("6:30", "8") with no am/pm or part of the day: the next one, am or pm. */
function nextClock(h: number, m: number, now: Date): number | null {
  if (h > 23 || m > 59) return null;
  const at = (hh: number) =>
    new Date(now.getFullYear(), now.getMonth(), now.getDate(), hh, m).getTime();
  const cands = h >= 1 && h <= 12 ? [at(h % 12), at((h % 12) + 12)] : [at(h)];
  const future = cands.filter((c) => c > now.getTime()).sort((a, b) => a - b)[0];
  return future ?? Math.min(...cands) + 86_400_000;
}

/**
 * When the change ends, as a time in ms after [now], or null when the request names no end this
 * can read (the setting then stays as it is until the user changes it). Every way of saying it:
 * until / till a clock time, a part of the day or a day ("until noon", "until half past six",
 * "until tomorrow morning"), for a length ("for an hour", "for the next two hours", "for half an
 * hour", "for ten minutes"), for the rest of the day or evening, and overnight.
 */
export function settingEnd(question: string, now: Date = new Date()): number | null {
  const q = question.trim();
  const until = UNTIL.exec(q);
  if (until) {
    const x = until[1].trim();
    // A bare hour ("until 8", "until 6:30"): the next time the clock shows it.
    const bare = /^(\d{1,2})(?::(\d{2}))?\s*(?:o'?clock)?$/i.exec(x);
    if (bare) return nextClock(+bare[1], bare[2] ? +bare[2] : 0, now);
    const withDay = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s+(.+)$/i.exec(x);
    if (withDay) {
      const rest = withDay[4];
      const part = /\b(afternoon|evening|night|tonight|pm)\b/i.test(rest) ? 'pm' : 'am';
      const day = rest.replace(/\b(in the )?(morning|afternoon|evening|night)\b/gi, '').trim();
      const meridiem = withDay[3]?.toLowerCase() ?? part;
      const at = parseWhen(
        `${day} at ${withDay[1]}${withDay[2] ? ':' + withDay[2] : ''}${meridiem}`.trim(),
        now,
      );
      return at && at.at > now.getTime() ? at.at : null;
    }
    const at = parseWhen(x.replace(/^(at|by)\s+/i, ''), now);
    if (at && !at.allDay && at.at > now.getTime()) return at.at;
    // Only a day ("until tomorrow"): the morning of it.
    if (at && at.allDay && at.at > now.getTime()) return at.at;
    return null;
  }
  const d = DURATION.exec(q);
  if (d) {
    const word = d[1].toLowerCase().replace(/\s+/g, ' ');
    const n = /^half an?$/.test(word)
      ? 0.5
      : /^a couple of$/.test(word)
        ? 2
        : /^\d/.test(word)
          ? parseFloat(word)
          : NUMBER_WORDS[word];
    const unit = d[2].toLowerCase();
    const ms = unit.startsWith('min')
      ? UNIT_MS.min
      : unit.startsWith('h')
        ? UNIT_MS.hour
        : UNIT_MS.day;
    // "for a day" cannot be told from "for a hour" by the number alone; both are n x unit.
    if (n === undefined || Number.isNaN(n) || n <= 0) return null;
    return now.getTime() + n * ms;
  }
  const rest = REST_OF.exec(q);
  if (rest) {
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0);
    const end: Record<string, number> = {
      morning: 12,
      afternoon: 17,
      evening: 22,
      night: 24,
      day: 24,
    };
    at.setHours(end[rest[1].toLowerCase()]);
    return at.getTime() > now.getTime() ? at.getTime() : null;
  }
  if (OVERNIGHT.test(q)) {
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 7, 0);
    if (at.getTime() <= now.getTime()) at.setDate(at.getDate() + 1);
    return at.getTime();
  }
  return null;
}

// --- The end, asked of the model: a request in any language ---

/**
 * Where a setting's change ends when the patterns above (English wording) read no end: the model
 * reads the request, in any language, and code reads only its letters and digits. Without this a
 * "Do Not Disturb until 8" said in German, Spanish or Japanese switched it on with no end, and the
 * phone stayed silent past the time asked (English-only audit, 22 Dec). Three short passes at
 * most, each its own question (as for a settings delete, setting-fill-logic.ts):
 * 1. one letter: a clock time, a length of time, a part of a day with no clock, or no end;
 * 2. a clock time: the hour and minute as said and, apart, am or pm only when the request says
 *    or means it (the alarm's way, clock-half-logic.ts), checked against the request's own digits;
 *    a length: its minutes, checked against the request's own digits;
 *    a part of a day: the day the request's own words name (moment-words.ts), its morning.
 * An hour with no half of the day is the next time the clock shows it, as the patterns have it.
 * Anything unsure reads as no end: the setting then stays until the person changes it, which the
 * card shows, never an end that was guessed.
 *
 * Asked only when the request has a digit or a word for a day, a part of the day, hours or
 * minutes (moment-words.ts mayNameTime, from the platform's locale data): a plain "torch on" is
 * asked nothing.
 */
export type EndAsk = (prompt: string, system: string, maxTokens: number) => Promise<string>;

export const END_KIND_SYSTEM =
  'You read whether a request to change a phone setting says when the change should stop. Reply with one letter.';

export const END_KIND_TOKENS = 2;

export const endKindPrompt = (question: string) =>
  `Request: ${JSON.stringify(question)}
Does it say when the change should stop?
A: at a clock time (until an hour, till a time)
B: after a length of time (for some minutes or hours)
C: at a part of a day with no clock time (until the morning, for the night, until tomorrow)
D: it does not say when the change should stop
The letter:`;

export type EndKind = 'clock' | 'length' | 'part' | 'none';

const END_KINDS: Record<string, EndKind> = { A: 'clock', B: 'length', C: 'part', D: 'none' };

/** The reply's letter; null when it gave none of the four. */
export function parseEndKind(reply: string): EndKind | null {
  const m = /^[\s"'`*([]*([A-D])(?![a-z])/i.exec(reply.normalize('NFKC'));
  return m ? END_KINDS[m[1].toUpperCase()] : null;
}

export const END_CLOCK_SYSTEM =
  'You read the clock time at which a request says a change should stop. Reply with one JSON object and nothing else.';

export const END_CLOCK_TOKENS = 24;

export const endClockPrompt = (question: string) =>
  `Request: ${JSON.stringify(question)}
The clock time at which the change should stop, as {"hour": the hour as the request says it, "minute": the minute or 0, "ampm": "am" or "pm" only if the request says or means that half of the day}:`;

/** Digits a request says, any script (full-width ones read as plain digits). */
const numbersSaid = (q: string): number[] => (q.normalize('NFKC').match(/\d+/g) ?? []).map(Number);

/**
 * The clock the reply writes: the hour (0 to 23) and minute, and the half of the day when it or a
 * 24-hour hour says it. Null when the reply is no such object, or its hour is none of the
 * request's own numbers (on either half of the day); a request with no digits is not checked.
 */
export function parseEndClock(
  reply: string,
  question: string,
): { h: number; m: number; half: 'am' | 'pm' | null } | null {
  const text = reply.normalize('NFKC');
  const num = (key: string) => {
    const m = new RegExp(`"${key}"\\s*:\\s*"?(\\d{1,2})"?`).exec(text);
    return m ? +m[1] : null;
  };
  const h = num('hour');
  if (h === null || h > 24) return null;
  const m = num('minute') ?? 0;
  if (m > 59) return null;
  const said = numbersSaid(question);
  if (said.length && !said.some((n) => n <= 24 && n % 12 === h % 12)) return null;
  if (said.length && m !== 0 && m % 15 !== 0 && !said.includes(m) && !said.includes(60 - m))
    return null;
  const half = /"ampm"\s*:\s*"\s*(am|pm|a\.m\.|p\.m\.)\s*"/i.exec(text)?.[1]?.toLowerCase();
  if (h === 0 || h === 24) return { h: 0, m, half: 'am' };
  if (h > 12) return { h, m, half: 'pm' };
  if (half?.startsWith('p')) return { h: h === 12 ? 12 : h + 12, m, half: 'pm' };
  if (half?.startsWith('a')) return { h: h === 12 ? 0 : h, m, half: 'am' };
  return { h, m, half: null };
}

export const END_MINUTES_SYSTEM =
  'You read the length of time a request names. Reply with digits only.';

export const END_MINUTES_TOKENS = 6;

export const endMinutesPrompt = (question: string) =>
  `Request: ${JSON.stringify(question)}
The length of time it says the change should last, in minutes, digits only:`;

/** A week: no change of a phone setting is asked to last longer by a length of time. */
const MAX_END_MINUTES = 7 * 24 * 60;

/**
 * The minutes the reply writes, or null when it is no length of time or is at odds with the
 * request's own digits: with a number said, the minutes are that number, or that many hours or
 * days. A request with no digits (a length in words) is not checked here.
 */
export function parseEndMinutes(reply: string, question: string): number | null {
  const m = /^\D{0,3}(\d{1,5})(?![\d.,:])/.exec(reply.normalize('NFKC').trim());
  const minutes = m ? +m[1] : 0;
  if (minutes < 1 || minutes > MAX_END_MINUTES) return null;
  const said = numbersSaid(question);
  if (said.length && !said.some((n) => [n, n * 60, n * 1440].includes(minutes))) return null;
  return minutes;
}

/**
 * When the change ends, read by the model ([ask]) for a request the patterns read no end in:
 * a time in ms after [now], or null (no end said, or none that is sure). Null with no question
 * asked when the request has no digit and no word for a time.
 */
export async function settingEndAsked(
  question: string,
  now: Date,
  ask: EndAsk,
): Promise<number | null> {
  const q = question.trim();
  if (!q || !mayNameTime(q)) return null;
  const kind = parseEndKind(await ask(endKindPrompt(q), END_KIND_SYSTEM, END_KIND_TOKENS).catch(() => '')); // prettier-ignore
  if (!kind || kind === 'none') return null;
  const length = async () => {
    const minutes = parseEndMinutes(
      await ask(endMinutesPrompt(q), END_MINUTES_SYSTEM, END_MINUTES_TOKENS).catch(() => ''),
      q,
    );
    return minutes ? now.getTime() + minutes * 60_000 : null;
  };
  if (kind === 'length') return length();
  // The day the request's own words name, if it names one that is not today.
  const days = [...new Set(momentsIn(q, now).flatMap((m) => (m.day !== null ? [m.day] : [])))];
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const day = days.length === 1 && days[0] > today ? days[0] : null;
  // A part of a day with no clock time: the morning of the day named ("until tomorrow"), as the
  // patterns have it. With no day named and a number in the request, the letter may be wrong (it
  // was for a 24-hour time, "até às 21h": neutral bench, 22 Dec), so the clock is asked for and
  // must be the request's own number; with no number it is not read here.
  if (kind === 'part' && day !== null) return new Date(day).setHours(9, 0, 0, 0);
  if (kind === 'part' && !numbersSaid(q).length)
    // "The hour ahead" was read as a part of the day: hours or minutes named are a length.
    return namesHours(q) ? length() : null;
  const c = parseEndClock(
    await ask(endClockPrompt(q), END_CLOCK_SYSTEM, END_CLOCK_TOKENS).catch(() => ''),
    q,
  );
  if (!c) return null;
  if (day !== null) {
    // On a day named: an hour with no half said is the morning's up to 11, as a clock reads it.
    return new Date(day).setHours(c.h, c.m, 0, 0);
  }
  if (c.half) {
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate(), c.h, c.m).getTime();
    return at > now.getTime() ? at : at + 86_400_000;
  }
  return nextClock(c.h, c.m, now);
}

/**
 * When the change ends: as the patterns read it, and for a request they read no end in (they
 * know English wording), as the model reads it ([settingEndAsked]). One place for the app
 * (tools.ts settingControlAsked) and the bench.
 */
export async function settingEndRead(
  question: string,
  now: Date,
  ask: EndAsk,
): Promise<number | null> {
  return namesAnEnd(question) ? settingEnd(question, now) : settingEndAsked(question, now, ask);
}

/** True when the request says where the change ends (a time or a length), readable or not. */
export function namesAnEnd(question: string): boolean {
  return (
    UNTIL.test(question) ||
    DURATION.test(question) ||
    REST_OF.test(question) ||
    OVERNIGHT.test(question)
  );
}

type Named = { setting: string; ringerMode?: 'silent' | 'vibrate' | 'ring' };

/** Which phone setting a request is about: its own words for it, one setting or none. */
const SETTING_WORDS: [RegExp, string][] = [
  [/\b(?:do\s+not\s+disturb|don'?t\s+disturb|dnd)\b/i, 'dnd'],
  [/\b(?:wi-?\s?fi|wireless\s+internet)\b/i, 'wifi'],
  [/\bbluetooth\b/i, 'bluetooth'],
  [/\b(?:air\s?plane|aeroplane|flight)\s+mode\b|\bairplane\b/i, 'airplane'],
  [/\bhotspot\b|\btethering\b/i, 'hotspot'],
  [/\bmobile\s+data\b|\bcellular\s+data\b/i, 'internet'],
  [/\bnfc\b/i, 'nfc'],
  [/\blocation(?:\s+services)?\b/i, 'location'],
  [/\bbattery\s+saver\b|\bpower\s+saving\b/i, 'battery_saver'],
  [/\bdark\s+mode\b/i, 'dark_mode'],
  [/\bnight\s+light\b/i, 'night_light'],
  [/\b(?:torch|flash\s?light)\b/i, 'torch'],
  [/\bauto[-\s]?rotat\w*|\brotation\s+lock\b/i, 'auto_rotate'],
  [/\b(?:ringer|ringtone|silent\s+mode|vibrate|sounds?)\b|\b(?:phone|ring)\b/i, 'ringer'],
];

/** The request names a phone setting by its own words (one or more). */
export function namesPhoneSetting(question: string): boolean {
  return SETTING_WORDS.some(([re, id]) => id !== 'ringer' && re.test(question));
}

const OFF_WORDS = /\b(?:off|disable|disabled|mute|silence|silent|stop|kill|cut)\b/i;
const ON_WORDS = /\b(?:on|enable|enabled|unmute|start)\b/i;

/**
 * The phone_setting arguments a state change names, by code: the setting from its own words and
 * its value from the verb ("off", "disable", "mute", "silence" are off; "on", "enable" on). Null
 * when no setting, or more than one, is named, or the value is not plain: the model fills those.
 */
export function phoneSettingByCode(question: string): Record<string, unknown> | null {
  const named: Named[] = [];
  for (const [re, setting] of SETTING_WORDS) if (re.test(question)) named.push({ setting });
  // "my phone" and "sounds" are weak: they count only when nothing stronger was named.
  const strong = named.filter((n) => n.setting !== 'ringer');
  const pick = strong.length ? strong : named;
  if (pick.length !== 1) return null;
  const setting = pick[0].setting;
  if (setting === 'ringer') {
    const q = question.toLowerCase();
    if (/\bunmute\b|\bringer\s+on\b|\bturn\s+on\b.*\bring/.test(q))
      return { setting, change: 'ring' };
    if (/\bvibrat/.test(q)) return { setting, change: 'vibrate' };
    if (/\b(?:mute|silence|silent|quiet|off)\b/.test(q)) return { setting, change: 'silent' };
    return null;
  }
  const off = OFF_WORDS.test(question);
  const on = ON_WORDS.test(question);
  if (off === on) return null;
  return { setting, on };
}

/** Words for the phone's own screen: what makes "brightness" the phone's, not a lamp's. */
const SCREEN_WORDS =
  /^(?:screen|display|brightness|backlight|panel|monitor|dim|dimming|bright|brighter|dimmer|auto|automatic)$/i;
/** Words that carry no thing of their own: articles, possessives, particles, the phone itself. */
const FUNCTION_WORDS =
  /^(?:the|a|an|my|our|your|all|of|it|its|this|that|these|those|please|off|on|up|down|in|to|and|or|me|us|can|could|would|will|you|hey|ok|okay|turn|switch|put|set|enable|disable|mute|unmute|silence|phone|device|for|until|till|til|at|by|just|now|then|back|again|out|over|everything|anything)$/i;

/**
 * The request names a thing of its own as the object of the switch (a room, a lamp, a named
 * device: anything that is not the phone or its screen). Read from structure: what is left of the
 * request once the verb frame, the end clause and the function words are gone. Screen brightness
 * needs the screen or display named, or nothing named; a named object that is neither is the
 * home's (smart home), not the phone's.
 */
export function namesOtherThing(question: string): boolean {
  const body = question
    .replace(/\b(?:until|till|til|for|overnight|through)\b.*$/i, '')
    .replace(/[^\p{L}\p{N}\s'-]/gu, ' ');
  const rest = body.split(/\s+/).filter((t) => t && !FUNCTION_WORDS.test(t));
  if (!rest.length) return false;
  return !rest.some((t) => SCREEN_WORDS.test(t));
}

/** The clock time of an end, as the reply says it. */
export function endClock(at: number): string {
  return new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

/**
 * What the reply adds when Sidekick cannot undo the change at the end by itself (Android lets an
 * app end only Do Not Disturb and the ringer): said plainly, with the reminder offered.
 */
export function cannotEndNote(what: string, at: number | null): string {
  return at
    ? ` I can’t switch ${what} back at ${endClock(at)} myself (Android doesn’t let apps do that). Say “remind me at ${endClock(at)} to switch ${what} back” and I’ll nudge you.`
    : '';
}

/**
 * The same on the card of a switch the person flips themselves, in their language and with no name
 * in it: the card already says which switch. Empty when no end was read.
 */
export const wontGoBackNote = (at: number | null): string =>
  at
    ? t(
        'It won’t go back by itself at {time}. Switch it back yourself, or ask me for a reminder.',
        { time: endClock(at) },
      )
    : '';
