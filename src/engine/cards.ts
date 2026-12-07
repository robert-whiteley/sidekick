/**
 * Result cards: a tool that has structured data returns it with its words, and the chat draws
 * the card for its type (src/features/ask/ResultCard.tsx) instead of a paragraph. The words stay
 * the answer everywhere else (copy, share, read aloud, saved history, screen readers); the card
 * is only how the chat shows them. Types only, plus the small builders for the cards that need
 * no more than their data. Pure; tested in __tests__/result-cards-test.ts.
 */

/** The sky as an icon: what the forecast's symbol code means to the eye. */
export type Sky =
  | 'clear'
  | 'clearNight'
  | 'partly'
  | 'partlyNight'
  | 'cloud'
  | 'drizzle'
  | 'rain'
  | 'storm'
  | 'snow'
  | 'sleet'
  | 'fog';

export type WeatherCard = {
  type: 'weather';
  /** "Leeds" when known. */
  place?: string;
  /** "Today", "Tomorrow", "Now", "On Friday". */
  when: string;
  unit: 'C' | 'F';
  /** The big number: the temperature now, else the day's high. */
  temp?: number;
  lo?: number;
  sky: Sky;
  /** "Partly cloudy". */
  words: string;
  /** Rain and wind in a short line: "Light rain from about 15:00. Windy, up to 40 km/h." */
  note?: string;
  /** Rows across the span asked about (at most six), like the hours strip of a weather card. */
  hours: { at: string; temp: number; sky: Sky; rainMm?: number }[];
  /** The days ahead (at most five), with the day's high and low. */
  days: { day: string; hi: number; lo: number; sky: Sky }[];
};

export type MathCard = { type: 'math'; expression: string; result: string };

export type ConvertCard = {
  type: 'convert';
  from: { value: string; unit: string };
  to: { value: string; unit: string };
  /** "European Central Bank rate of 4 December 2026", "about" (an approximate cooking figure). */
  note?: string;
};

export type TimeCard = {
  type: 'time';
  place: string;
  /** "09:30". */
  time: string;
  /** "Tuesday", when that is not today here. */
  day?: string;
  /** "8 hours ahead of you". */
  note: string;
};

export type EventsCard = {
  type: 'events';
  /** "3 events in your calendar today". */
  heading: string;
  rows: {
    /** "Fri 4 Dec": only when the list spans more than a day. */
    day?: string;
    /** "3:00 PM", or "All day". */
    time: string;
    title: string;
    place?: string;
    /** Opens the event in the calendar (open-item.ts). */
    open?: string;
  }[];
  more?: number;
};

export type ResultCard = WeatherCard | MathCard | ConvertCard | TimeCard | EventsCard;

/** Every card type, for the renderer's exhaustive check and the tests. */
export const CARD_TYPES: ResultCard['type'][] = ['weather', 'math', 'convert', 'time', 'events'];
