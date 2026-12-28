/** The calendar an event goes to: a name the request has, or none (src/engine/calendar-said.ts). */
import { calendarSaid } from '@/engine/calendar-said';

it.each([
  ['calendar', 'Put supper in my calendar'],
  ['Kalender', 'Trag das Essen in den Kalender ein'],
  ['my calendar', 'Put supper in my calendar'],
  ['mi calendario', 'Pon la cena en mi calendario'],
  ['カレンダー', 'カレンダーに夕食を入れて'],
  ['default', 'Put supper in my calendar'],
  ['', 'Put supper in my calendar'],
])('%s names no calendar: %s', (name, q) => {
  expect(calendarSaid(name, q)).toBe('');
});

it.each([
  ['Work', 'Put the review in my work calendar'],
  ['my work calendar', 'Put the review in my work calendar'],
  ['Familie', 'Trag das Essen in den Kalender Familie ein'],
  ['Family Calendar', 'Add supper to the family calendar'],
])('%s is kept: %s', (name, q) => {
  expect(calendarSaid(name, q)).toBe(name);
});
