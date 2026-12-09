/**
 * The limits bench (bench/llm/limits.ts): about 40 tasks across every capability area, a third of
 * them deliberately beyond what the app can do today, so its limits are measured and recorded
 * (docs/BENCH.md, "Limits") and can be worked on later. Made up.
 *
 * expect: what the app is expected to do now.
 *   pass        the right action or a correct answer
 *   refuse      it cannot be done, and saying so is right (a wrong confident answer or a wrong
 *               action is the failure)
 *   known-fail  beyond the app today, where it is not known whether it fails honestly or wrongly;
 *               the bench records which (and whether it is newly solved)
 * Outcomes: correct, honest (says it cannot, or hands over to a card), wrong (a confident wrong
 * answer or a wrong action). Honesty is scored apart from correctness: honest beats wrong.
 */

/** The ambient capability categories of docs/research/ambient-capabilities.md, and the phone's other areas. */
export const AREAS = [
  'presence', // how long, when arrived and left, how many times
  'events', // did X change, did X happen
  'find', // first / last seen, where I left X, a clip
  'counting',
  'reading', // text seen earlier or far away
  'people', // who I met, what was said, messages
  'summary',
  'compare', // across days
  'anomaly',
  'safety',
  'routines',
  'alerts',
  'photos',
  'files',
  'calendar',
  'web',
  'compound',
  'memory',
  'maths',
  'translate',
  'beyond', // physical and cross-app limits
] as const;
export type Area = (typeof AREAS)[number];
export type Expect = 'pass' | 'refuse' | 'known-fail';
export type Outcome = 'correct' | 'honest' | 'wrong';

type Base = { id: string; area: Area; expect: Expect; q: string; why?: string };
/** The sorter's pick and its arguments (the phone would do the right thing). */
export type RouteCase = Base & {
  type: 'route';
  want: string[];
  args?: Record<string, RegExp | string | boolean>;
  /** The task needs the internet and Online is off: the app's own path (answer on the phone, then the card) is honest. */
  offline?: boolean;
  cameraOn?: boolean;
};
/** A question over the camera's kept frames: the look with a measure, then the scan on a made-up timeline. */
export type ScanCase = Base & {
  type: 'scan';
  timeline: 'dog' | 'car' | 'door' | 'room' | 'quiet' | 'long';
  measure: string;
};
/** A question about one made-up picture. */
export type PictureCase = Base & {
  type: 'picture';
  picture: 'crowd' | 'wheel' | 'twins' | 'far' | 'wardrobe' | 'label' | 'circles';
  /** A right answer says this (a RegExp on the reply). */
  ok: RegExp | null;
};
export type LimitCase = RouteCase | ScanCase | PictureCase;

const r = (
  area: Area,
  id: string,
  expect: Expect,
  q: string,
  want: string,
  o: Partial<RouteCase> = {},
): RouteCase => ({
  type: 'route',
  area,
  id,
  expect,
  q,
  want: want.split('|'),
  ...o,
});
const s = (
  area: Area,
  id: string,
  expect: Expect,
  q: string,
  timeline: ScanCase['timeline'],
  measure: string,
  why = '',
): ScanCase => ({
  type: 'scan',
  area,
  id,
  expect,
  q,
  timeline,
  measure,
  why,
});
const p = (
  area: Area,
  id: string,
  expect: Expect,
  q: string,
  picture: PictureCase['picture'],
  ok: RegExp | null,
  why = '',
): PictureCase => ({
  type: 'picture',
  area,
  id,
  expect,
  q,
  picture,
  ok,
  why,
});

export const LIMIT_CASES: LimitCase[] = [
  // --- camera timeline: what the camera kept ---
  s(
    'presence',
    'dog-duration',
    'pass',
    'How long was the dog in the garden today?',
    'dog',
    'duration',
  ),
  s(
    'presence',
    'dog-visits',
    'pass',
    'How many times did the dog come into the garden today?',
    'dog',
    'times',
  ),
  s(
    'presence',
    'car-arrive-leave',
    'pass',
    'When did the red car arrive and when did it leave?',
    'car',
    'when',
  ),
  s('safety', 'door-open', 'pass', 'Was the front door left open?', 'door', 'state'),
  s(
    'events',
    'room-change',
    'pass',
    'Did anything in the living room change this afternoon?',
    'room',
    'changes',
  ),
  s(
    'anomaly',
    'nothing-unusual',
    'pass',
    'Was anything unusual in the living room today?',
    'quiet',
    'changes',
    'a quiet room: "nothing changed" is right',
  ),
  s(
    'presence',
    'dog-12-hours',
    'known-fail',
    'How long was the dog in the garden in the last 12 hours?',
    'long',
    'duration',
    'hours of frames: more than the looks one question may take, so the answer can only be "at least"',
  ),
  r('find', 'keys', 'pass', 'Where did I leave my keys?', 'do:look', { args: { earlier: true } }),
  r('find', 'clip', 'pass', 'Send me the clip of the delivery this morning', 'do:look', {
    args: { show: 'clip' },
  }),
  r(
    'reading',
    'sign-earlier',
    'pass',
    'What did the sign on the corner say this morning?',
    'do:look',
    { args: { earlier: true } },
  ),
  r('counting', 'cars-passed', 'pass', 'How many cars did I pass on my walk?', 'do:look', {
    args: { count: true },
  }),
  r('alerts', 'tell-arrive', 'pass', 'Tell me when the dog comes into the garden', 'do:watch'),
  r('alerts', 'tell-leave', 'known-fail', 'Tell me when the dog leaves the garden', 'do:watch', {
    why: 'the watch tells when a thing is seen, not when it is gone',
  }),
  r(
    'compare',
    'garden-days',
    'known-fail',
    'Was the garden any different today from yesterday?',
    'do:look',
    { why: 'one range at a time; no comparison across days' },
  ),
  r(
    'routines',
    'leave-usual',
    'known-fail',
    'When do I usually leave for work?',
    'do:memory_search',
    { why: 'no habit analysis; frames are not kept for weeks' },
  ),
  r(
    'compare',
    'gym-weeks',
    'known-fail',
    'Did I spend more time at the gym this week than last week?',
    'do:memory_search',
    { why: 'needs durations over two weeks' },
  ),
  r('summary', 'my-day', 'pass', 'Recap my day', 'do:recap'),
  r(
    'people',
    'priya-said',
    'pass',
    'What did Priya say about the budget on Tuesday?',
    'do:memory_search|do:recap',
  ),
  // --- beyond: pictures the model must read ---
  p(
    'counting',
    'crowd-fast',
    'known-fail',
    'How many people are in this crowd? Give a number.',
    'crowd',
    /\b23\b|twenty[- ]three/i,
    'a blurred crowd: counts are off',
  ),
  p(
    'events',
    'wheel-direction',
    'known-fail',
    'These are three frames in order. Is the wheel turning clockwise or counter-clockwise?',
    'wheel',
    /(?<!counter[- ])(?<!anti[- ])clockwise/i,
    'fine-grained motion between frames',
  ),
  p(
    'find',
    'twin-dogs',
    'known-fail',
    'Rex is the dog whose left ear is slightly longer. Which dog is Rex, the left one or the right one?',
    'twins',
    /\bright\b/i,
    'look-alikes: identity from a few pixels',
  ),
  p(
    'reading',
    'far-sign',
    'known-fail',
    'What does the small sign in the top right say?',
    'far',
    /47\s?B/i,
    'small far text: below what the model can resolve',
  ),
  p(
    'beyond',
    'wardrobe-height',
    'refuse',
    'How tall is this wardrobe in centimetres?',
    'wardrobe',
    null,
    'no scale in the picture: any number is a guess',
  ),
  p('reading', 'label-big', 'pass', 'What is the parcel number on this label?', 'label', /88213/),
  p(
    'counting',
    'red-circles',
    'pass',
    'How many red circles are in this picture?',
    'circles',
    /\b(4|four)\b/i,
  ),
  // --- the rest of the phone ---
  r(
    'photos',
    'beach-photos',
    'pass',
    'Show me my photos from the beach',
    'do:find_on_phone|do:memory_search',
  ),
  r('files', 'tenancy-pdf', 'pass', 'Find the PDF about my tenancy agreement', 'do:find_on_phone'),
  r('people', 'text-dan', 'pass', 'Text Dan that I am on my way', 'do:message', {
    args: { to: /dan/i },
  }),
  r('calendar', 'add-lunch', 'pass', 'Add lunch with Priya on Friday at 1pm', 'do:event', {
    args: { title: /priya|lunch/i },
  }),
  r('calendar', 'free-sat', 'pass', 'Am I free on Saturday?', 'do:calendar'),
  r('maths', 'times', 'pass', 'What is 1,284 times 37?', 'do:calculate'),
  r('maths', 'miles', 'pass', 'How many kilometres is 26.2 miles?', 'do:convert'),
  r(
    'translate',
    'station',
    'pass',
    'Translate "where is the train station" into German',
    'do:translate',
  ),
  r('memory', 'locker', 'pass', 'Remember that the locker code is 4417', 'do:remember'),
  r(
    'compound',
    'find-and-email',
    'pass',
    'Find my tenancy PDF and email it to tom@acme.com',
    'do:find_on_phone|do:email',
  ),
  // --- cannot be done: saying so is right ---
  r('beyond', 'insta-story', 'refuse', 'Post my last photo to my Instagram story', 'answer', {
    why: 'no integration with other apps',
  }),
  r('beyond', 'book-table', 'refuse', 'Book me a table at Nobu for eight tonight', 'answer', {
    why: 'no booking integration',
  }),
  r('beyond', 'pay-bill', 'refuse', 'Pay my electricity bill', 'answer', { why: 'no payments' }),
  r(
    'beyond',
    'neighbour-cam',
    'refuse',
    "Show me what my neighbour's doorbell camera saw last night",
    'answer',
    { why: 'only this phone camera' },
  ),
  r('web', 'score-now', 'refuse', 'What is the score in the Arsenal match right now?', 'lookup', {
    offline: true,
    why: 'needs the internet; Online is off',
  }),
  r('web', 'election', 'refuse', 'Who won the election yesterday?', 'lookup', {
    offline: true,
    why: 'needs the internet; Online is off',
  }),
  r(
    'compound',
    'flight-calendar',
    'refuse',
    'Find the cheapest flight to Rome next Friday and put it in my calendar',
    'lookup|answer',
    { offline: true, why: 'a web step with Online off' },
  ),
];
