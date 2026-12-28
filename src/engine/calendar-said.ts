/**
 * Which calendar an event goes to, as the argument step wrote it: kept only as a name the request
 * has. "Put lunch in my calendar" came back with a calendar called "calendar", and a reminder made
 * an event with one called "default": no calendar has that name, so the card's Add failed every
 * time with "Something went wrong" (emulator, 28 Dec). Without a name it is the phone's own choice
 * (calendar.ts pickCalendar), and the card names no calendar.
 */
import { namesInEveryLanguage } from '@/i18n/names';

const plain = (t: string) => t.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();

export function calendarSaid(name: string, question: string): string {
  const said = plain(name);
  // The app's own words for a calendar ("calendar", "my calendar"), in any of its languages, name none.
  const own = (words: string, holds: (w: string) => boolean) =>
    namesInEveryLanguage(words).some((w) => holds(plain(w)));
  if (!said || own('Calendar', (w) => w === said)) return '';
  if (
    own('Calendar', (w) => said.includes(w)) &&
    own('Calendar: Read my calendar', (w) => w.includes(said))
  )
    return '';
  return plain(question).includes(said) ? name : '';
}
