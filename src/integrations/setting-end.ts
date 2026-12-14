/**
 * A phone setting changed "until" a time or "for" a length of time ("mute the ringer until
 * noon", "switch off Bluetooth for the next two hours"): where the end is, which setting and
 * value the request names, and what Sidekick can honestly do at that end. Pure; tested in
 * __tests__/setting-end-test.ts. Android lets an app end only Do Not Disturb and the ringer by
 * itself; Wi-Fi, Bluetooth, airplane mode and the other switches are the user's to flip, so for
 * those the reply says so and offers a reminder.
 */
import { parseWhen } from '@/memory/followup-logic';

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
