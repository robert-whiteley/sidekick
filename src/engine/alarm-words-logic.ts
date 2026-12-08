/**
 * Alarm requests read from the user's words, for when the sorter sends them elsewhere ("Wake me
 * up at 5:40 on weekdays" went to the reminder list, "If my next alarm is before 6, move it to
 * 6:15" to the calendar: h2h D06, D10, real-model decide bench 7 Dec). Pure; tested in
 * __tests__/alarm-words-test.ts.
 */

export type AlarmWords =
  { do: 'set'; time: string; days: string } | { do: 'moveIfBefore'; before: number; time: string };

const DAYS =
  /\b(weekdays?|week days?|every ?day|daily|weekends?|every (?:mon|tues?|wednes|thurs?|fri|satur|sun)day|(?:mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?|sun)(?:day)?s?(?:(?:,| and| &) ?(?:mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?|sun)(?:day)?s?)*)\b/i;

/** "5:40", "6 pm", "half six" is not read: null when no clock time is said. Hour 24-hour, "HH:MM". */
export function clockTime(words: string, partOfDay = ''): string | null {
  const m = /\b(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?/i.exec(words);
  if (!m) return null;
  let h = +m[1];
  const min = m[2] ? +m[2] : 0;
  const ap = m[3]?.toLowerCase().replace(/\./g, '');
  if (h > 23 || min > 59) return null;
  if (ap === 'pm' && h < 12) h += 12;
  else if (ap === 'am' && h === 12) h = 0;
  else if (!ap && /\b(afternoon|evening|night|tonight)\b/i.test(partOfDay) && h < 12) h += 12;
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

export function alarmFromWords(question: string): AlarmWords | null {
  const q = question.trim().replace(/[.!?]+$/, '');
  // "If my next alarm is before 6, move it to 6:15"
  const cond =
    /\bif (?:my )?next alarm is (?:before|earlier than) (.+?),?\s+(?:move|change|push|set) (?:it )?to (.+)$/i.exec(
      q,
    );
  if (cond) {
    const before = clockTime(cond[1]);
    const to = clockTime(cond[2]);
    if (before && to)
      return { do: 'moveIfBefore', before: +before.slice(0, 2) * 60 + +before.slice(3), time: to };
  }
  // "Wake me up at 5:40 on weekdays", "Get me up at 7"
  const wake = /\b(?:wake me(?: up)?|get me up)\b.*?\b(?:at|for)\s+(.+)$/i.exec(q);
  if (wake) {
    const time = clockTime(wake[1], q);
    if (time) return { do: 'set', time, days: DAYS.exec(wake[1])?.[0] ?? '' };
  }
  return null;
}
