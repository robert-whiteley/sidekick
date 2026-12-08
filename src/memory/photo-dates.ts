import { readDate } from '@/integrations/date-words';

const MONTH =
  '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
/** A date with its year: 30 November 2026, November 30, 2026, 2026-11-30. */
const DATE = new RegExp(
  `\\b(?:\\d{1,2}(?:st|nd|rd|th)?\\s+${MONTH}\\.?,?\\s+\\d{4}|${MONTH}\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?,?\\s+\\d{4}|\\d{4}-\\d{2}-\\d{2})\\b`,
  'gi',
);

/** How far [days] is from today, in words ("8 days ago", "in 3 weeks", "today"). */
export function daysFromToday(days: number): string {
  if (days === 0) return 'today';
  const n = Math.abs(days);
  const span =
    n === 1
      ? '1 day'
      : n < 14
        ? `${n} days`
        : n < 60
          ? `${Math.round(n / 7)} weeks`
          : n < 730
            ? `${Math.round(n / 30)} months`
            : `${Math.round(n / 365)} years`;
  return days < 0 ? `${span} ago` : `in ${span}`;
}

/**
 * The dates read from a picture, each followed by its distance from today: "valid until 30
 * November 2026 (already passed: 8 days ago)". The model gave "Yes" to a warranty that ended a week before and
 * "No" to one that had months left (Pixel 5, 8 Dec: "valid until 30 November 2026" with no yes or
 * no): comparing two dates is arithmetic, so code does it. Dates it can't read stay as they were.
 */
export function withDistances(text: string | null, now: Date = new Date()): string | null {
  if (!text) return text;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return text.replace(DATE, (found) => {
    const read = readDate(found, now);
    if (read?.kind !== 'date') return found;
    const days = Math.round((read.date.getTime() - today.getTime()) / 86_400_000);
    const when = days < 0 ? 'already passed' : days > 0 ? 'still to come' : 'today';
    return `${found} (${days === 0 ? when : `${when}: ${daysFromToday(days)}`})`;
  });
}
