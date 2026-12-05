/**
 * Repeating alarms: the days a request names ("weekdays", "every day", "Mon and Wed") as the
 * numbers the Clock app takes (0 = Sunday to 6 = Saturday), and how they are said back. Pure;
 * tested in __tests__/alarm-logic-test.ts.
 */
const NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const ALL = [0, 1, 2, 3, 4, 5, 6];
const WEEKDAYS = [1, 2, 3, 4, 5];

/** The days said, sorted and without repeats; empty when none were named (a single alarm). */
export function parseDays(said: string): number[] {
  const s = said.toLowerCase();
  if (!s.trim()) return [];
  const out = new Set<number>();
  if (/\b(every ?day|daily|each day|7 days)\b/.test(s)) ALL.forEach((d) => out.add(d));
  if (/\bweek ?days?\b|\bmonday to friday\b|\bmon(?:day)?\s*(?:-|to)\s*fri(?:day)?\b/.test(s))
    WEEKDAYS.forEach((d) => out.add(d));
  if (/\bweek ?ends?\b/.test(s)) [6, 0].forEach((d) => out.add(d));
  NAMES.forEach((n, i) => {
    if (new RegExp(`\\b${n.slice(0, 3)}(?:${n.slice(3)})?s?\\b`).test(s)) out.add(i);
  });
  return [...out].sort((a, b) => a - b);
}

const cap = (n: string) => n.charAt(0).toUpperCase() + n.slice(1);

/** "every day", "on weekdays", "on Monday and Wednesday". */
export function daysText(days: number[]): string {
  const d = [...new Set(days)].sort((a, b) => a - b);
  if (d.length === 7) return 'every day';
  if (d.join() === WEEKDAYS.join()) return 'on weekdays';
  if (d.join() === '0,6') return 'at weekends';
  const names = d.map((x) => cap(NAMES[x]));
  const last = names.pop();
  return `every ${names.length ? `${names.join(', ')} and ${last}` : last}`;
}
