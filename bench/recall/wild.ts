/**
 * The "wild recall" bench: what people actually ask a memory device (docs/research/recall-wild.md),
 * as made-up fixtures from every source the app reads (live glances, kept photos, shared-video
 * frames, heard conversations and lines, typed notes, calendar, texts and notifications,
 * contacts) and ~115 questions with expected answers. Same shape as bench/recall/generate.ts
 * (BenchMemory / RecallQuestion), so the phone loader (src/memory/bench-data.ts, tagged
 * source_key 'bench:…') and runner (src/engine/answers-bench.ts runRecallBench) take it as is;
 * the questions add a category, and three more ways to be right or wrong (see WildQuestion).
 *
 * Everything here is invented: people, places, phone numbers (07700 900xxx and 020 7946 0xxx are
 * the ranges reserved for fiction) and codes. Times are relative to `now` (days ago, clock time),
 * so "yesterday afternoon" stays yesterday afternoon. Scored offline by scoreWild (no model),
 * checked for consistency by __tests__/recall-wild-test.ts.
 */
import type { BenchMemory, RecallQuestion } from './generate';

/** Where a fixture came from (the app's sources), for reporting and for "which sources does this question need". */
export type Src =
  | 'glance' // a live camera glance (caption plus any text read in view)
  | 'photo' // a kept or shared photo
  | 'video' // a frame of a shared video
  | 'heard' // a heard conversation, summarised (Listen)
  | 'speech' // one heard line with a speaker
  | 'note' // a typed or dictated note (also the stand-in for contacts, which the app reads live)
  | 'calendar' // a calendar event, in the app's own wording (sources-logic eventText)
  | 'text' // a text message (arrives as a notification)
  | 'notification';

export type WildCategory =
  | 'visual-where' // where did I leave / put / park X
  | 'visual-text' // what did the sign / menu / whiteboard / receipt / board say
  | 'visual-attr' // what colour / what did it look like
  | 'visual-count' // how many (in one picture)
  | 'visual-who' // who was there
  | 'heard' // what did X say about Y, the address or number someone said
  | 'cross-source' // the answer needs two sources, or is in a source other than the one asked about
  | 'temporal' // what did I do yesterday afternoon, what was first / last
  | 'aggregate' // count or total across several memories in a window
  | 'update' // an older memory has been overtaken: the newest must win
  | 'abstain'; // nothing was captured: say so, invent nothing

export type WildMemory = Omit<BenchMemory, 'kind'> & { kind: string; src: Src };

/** RecallQuestion plus what the wild set needs. `any` is "one of these" as before. */
export type WildQuestion = RecallQuestion & {
  cat: WildCategory;
  /** Every one must match (case-insensitive regex source). */
  all?: string[];
  /** None may match: the stale or invented answer. */
  none?: string[];
  /** The number the answer gives. 'first' (counts) = the first number in the text; 'any' (sums) = any of them. */
  number?: { value: number; tol?: number; mode?: 'first' | 'any' };
  /** Nothing was captured: the right answer says so (and matches no `none`). */
  abstain?: boolean;
};

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS3 = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const pad = (n: number) => String(n).padStart(2, '0');

/** [days] ago at hh:mm local time; negative [days] is the future. */
function at(now: Date, days: number, hh: number, mm = 0): number {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - days);
  d.setHours(hh, mm, 0, 0);
  return d.getTime();
}

const weekdayAgo = (now: Date, days: number) => WEEKDAYS[new Date(at(now, days, 12)).getDay()];

/** The calendar wording of the app (sources-logic.ts eventText), for a same-day event. */
function cal(
  now: Date,
  days: number,
  hh: number,
  mm: number,
  mins: number,
  title: string,
  where: string,
  notes = '',
) {
  const s = new Date(at(now, days, hh, mm));
  const e = new Date(s.getTime() + mins * 60_000);
  const date = `${DAYS3[s.getDay()]} ${s.getDate()} ${MONTHS[s.getMonth()]} ${s.getFullYear()}`;
  let t = `Calendar event: ${title} on ${date}, ${pad(s.getHours())}:${pad(s.getMinutes())}–${pad(e.getHours())}:${pad(e.getMinutes())}`;
  if (where) t += ` at ${where}`;
  if (notes) t += `. Notes: ${notes}`;
  return t;
}

/** One fixture: key, source, days ago (hh < 0: that many hours before now), hh, mm, text (a function for calendar rows). */
type Seed = [
  key: string,
  src: Src,
  days: number,
  hh: number,
  mm: number,
  text: string | ((now: Date, days: number, hh: number, mm: number) => string),
];

const KIND: Record<Src, string> = {
  glance: 'frame',
  photo: 'photo',
  video: 'frame',
  heard: 'conversation_note',
  speech: 'speech',
  note: 'note',
  calendar: 'event',
  text: 'notification',
  notification: 'notification',
};

const msg = (from: string, body: string) => `Notification from Messages: ${from}: ${body}`;

const SEEDS: Seed[] = [
  // --- Seen: live glances ---
  [
    'keys-hall',
    'glance',
    1,
    18,
    5,
    'Glance: a hallway shelf with a wooden bowl; a set of house keys with a green fob lies in the bowl beside a blue scarf.',
  ],
  [
    'keys-counter',
    'glance',
    0,
    -3,
    0,
    'Glance: a kitchen counter; house keys with a green fob next to the kettle and a bag of oranges.',
  ],
  [
    'glasses',
    'glance',
    2,
    21,
    30,
    'Glance: a sofa arm; reading glasses with round tortoiseshell frames on top of a paperback novel.',
  ],
  [
    'charger',
    'glance',
    0,
    -2,
    0,
    'Glance: a bedside table; a white phone charger cable plugged in beside a lamp and a glass of water.',
  ],
  [
    'bike-lock',
    'glance',
    3,
    8,
    20,
    'Glance: a bicycle chained to a railing outside the Harbour Street post office; the lock is orange.',
  ],
  [
    'bikes-rack',
    'glance',
    3,
    8,
    25,
    'Glance: a bike rack outside the post office holding five bicycles; one has a wicker basket and two have red frames.',
  ],
  [
    'car-p2',
    'glance',
    1,
    12,
    40,
    "Glance: a car park pillar painted 'P2 – Bay 118' beside a red Fiat Panda.",
  ],
  [
    'sign-pool',
    'glance',
    4,
    10,
    15,
    'Glance: a pool entrance sign. Text in view: Lane swimming 6:30–8:30 weekdays; Closed Monday for cleaning.',
  ],
  [
    'board-station',
    'glance',
    7,
    8,
    5,
    'Glance: a station departure board. Text in view: 08:21 Leeds platform 3; 08:34 Hull platform 5; 08:50 Leeds platform 3 delayed.',
  ],
  [
    'street-quillon',
    'glance',
    6,
    15,
    0,
    "Glance: a street sign reading 'Quillon Lane' on a brick wall beside a blue door.",
  ],
  [
    'shelf-milk',
    'glance',
    2,
    15,
    30,
    'Glance: a supermarket shelf. Text in view: Oat milk 1 litre 1.45; Almond milk 1 litre 1.90; Offer: 2 for 2.50 on oat milk.',
  ],
  [
    'poster-folk',
    'glance',
    11,
    18,
    0,
    'Glance: a poster on a lamp post. Text in view: Folk night at the Anchor Rooms, Saturday 12 December, doors 7:30, tickets 8 pounds.',
  ],
  [
    'courier-door',
    'glance',
    1,
    19,
    0,
    'Glance: a front door; a courier in a yellow jacket holds a cardboard box.',
  ],

  // --- Seen: kept photos ---
  [
    'passport-drawer',
    'photo',
    6,
    9,
    10,
    'Photo: an open desk drawer holding a maroon passport, a roll of tape and a stapler.',
  ],
  [
    'menu-teasel',
    'photo',
    5,
    12,
    50,
    'Photo: a chalkboard menu at Teasel Café. Text in view: Pumpkin soup 5.80; Cheese toastie 6.40; Flat white 3.20; Oat cake 2.90.',
  ],
  [
    'whiteboard-launch',
    'photo',
    2,
    11,
    0,
    'Photo: an office whiteboard. Text in view: Launch moved to 14 Jan; Owner: Noor; Budget approved 12,500.',
  ],
  [
    'receipt-hardware',
    'photo',
    3,
    17,
    30,
    'Photo: a receipt from Brindle Hardware. Items: 2x wood screws 3.60, 1x paint brush 4.25, 1x masking tape 2.10. Total 9.95. Paid by card.',
  ],
  [
    'receipt-hardware2',
    'photo',
    9,
    11,
    0,
    'Photo: a receipt from Brindle Hardware. Items: 1x door hinges 6.30. Total 6.30.',
  ],
  [
    'pill-label',
    'photo',
    8,
    10,
    0,
    'Photo: a pill bottle label. Text in view: Take one tablet twice daily with food. Refill by 20 Dec.',
  ],
  [
    'wifi-card',
    'photo',
    9,
    19,
    0,
    'Photo: a card on a fridge door. Text in view: Guest Wi-Fi: HarbourGuest; Password: plum-kettle-77.',
  ],
  [
    'parcel-label',
    'photo',
    1,
    10,
    20,
    'Photo: a parcel label. Text in view: To: Flat 4, 22 Marlow Row; Courier: SwiftBox; Tracking SB-7731-904.',
  ],
  [
    'chairs',
    'photo',
    4,
    14,
    0,
    'Photo: a meeting room with a long table and eight chairs around it; two chairs are red and six are grey.',
  ],
  ['egg-box', 'photo', 5, 8, 0, 'Photo: an open egg box with nine eggs, three of them brown.'],
  [
    'dinner-table',
    'photo',
    10,
    20,
    0,
    'Photo: a dinner table with five people: Bram, Noor, Lucía, Henrik and me.',
  ],
  [
    'kitchen-board',
    'photo',
    1,
    16,
    0,
    'Photo: a kitchen whiteboard listing Buy: lemons, batteries, stamps, birthday card.',
  ],
  [
    'windowsill',
    'photo',
    12,
    9,
    0,
    'Photo: a windowsill with four pots: basil, mint, a cactus and a dying fern.',
  ],

  // --- Seen: frames of a shared video ---
  [
    'street-cars',
    'video',
    2,
    16,
    40,
    "Video 'street-walk' at 0:40: a street with three parked cars (white, silver and black) and a red van.",
  ],
  [
    'street-bakery',
    'video',
    2,
    16,
    41,
    "Video 'street-walk' at 1:12: a shop sign reading 'Fenwick & Daughters Bakery' above an awning striped green and white.",
  ],

  // --- Heard: conversations (Listen) ---
  [
    'bram-address',
    'heard',
    2,
    19,
    30,
    'Conversation with Bram\nBram gave me his new address: 14 Quillon Lane, flat 3, postcode HX4 2PL.\nTopics: moving house',
  ],
  [
    'noor-plumber',
    'heard',
    4,
    9,
    40,
    'Conversation with Noor\nNoor said the plumber she trusts is Delia Frost, phone 07700 900145, and that she is never free before ten.\nTopics: plumbers',
  ],
  [
    'lucia-paella',
    'heard',
    8,
    19,
    0,
    'Conversation with Lucía\nLucía said the secret in her paella is smoked paprika and a pinch of saffron, then simmer for 20 minutes.\nTopics: cooking',
  ],
  [
    'henrik-hike',
    'heard',
    6,
    18,
    0,
    'Conversation with Henrik\nHenrik said the Saltcliff trail takes about four hours and the last bus back leaves at 17:10.\nTopics: hiking',
  ],
  [
    'ferreira',
    'heard',
    8,
    10,
    30,
    'Conversation with Dr Ferreira\nDr Ferreira said to take the tablets with food and to avoid grapefruit.\nTopics: tablets',
  ],
  [
    'abara',
    'heard',
    13,
    18,
    0,
    'Conversation with Mr Abara, the landlord\nMr Abara said the rent goes up by 40 pounds from March and the boiler service is on 17 December.\nTopics: rent; boiler',
  ],
  [
    'odalys-trip',
    'heard',
    5,
    17,
    45,
    'Conversation with Odalys\nOdalys said the school trip money, 12 pounds, is due on Friday and Mina needs a packed lunch.\nTopics: school trip',
  ],
  [
    'henrik-books',
    'heard',
    3,
    19,
    40,
    "Conversation with Henrik\nHenrik recommended the book 'The Long Tide' and the band 'Marrow Sisters'.\nTopics: recommendations",
  ],
  [
    'lucia-flight',
    'heard',
    9,
    14,
    0,
    "Conversation with Lucía\nLucía's flight lands on Thursday at 18:25, terminal 2. I said I would collect her.\nTopics: visit",
  ],
  [
    'offsite-debate',
    'heard',
    6,
    12,
    0,
    'Conversation with Noor and Henrik\nNoor prefers Friday for the offsite. Henrik said Friday clashes with the school run and suggested Thursday.\nTopics: team offsite',
  ],
  [
    'henrik-teasel',
    'heard',
    1,
    13,
    40,
    "Conversation with Henrik at Teasel Café\nHenrik is thinking of buying a second-hand camper van and asked if I'd come to look at one on Sunday.\nTopics: camper van",
  ],

  // --- Heard: single lines ---
  [
    'noor-launch',
    'speech',
    3,
    15,
    0,
    'Noor: We agreed the launch will be 14 January, not December.',
  ],
  [
    'bram-drill',
    'speech',
    1,
    11,
    50,
    "Bram: I'll bring the drill on Saturday morning, around ten.",
  ],
  [
    'odalys-code',
    'speech',
    5,
    16,
    0,
    'Odalys: The door code for the studio is 4417, but it changes on the first of the month.',
  ],
  [
    'waiter',
    'speech',
    5,
    12,
    55,
    "Waiter: Today's soup is leek and potato, and the fish is sea bass.",
  ],
  [
    'taxi',
    'speech',
    4,
    22,
    5,
    'Taxi dispatcher: Your booking reference is Tango Nine Two Four, and the driver is Mateus.',
  ],
  [
    'odalys-pickup',
    'speech',
    1,
    18,
    20,
    'Odalys: Can you pick up Mina from swimming at five on Tuesday?',
  ],

  // --- Typed notes ---
  ['gym', 'note', 1, 8, 30, 'Gym: 30 minutes on the rowing machine, then stretching.'],
  ['car-moved', 'note', 0, -4, 0, 'Moved the car: now on level P3, bay 207, near the stairs.'],
  ['door-code-new', 'note', 0, -6, 0, 'Studio door code changed to 9026 (Odalys texted).'],
  [
    'porridge',
    'note',
    0,
    -7,
    0,
    'Breakfast: porridge with blueberries, then the 8:05 bus to work.',
  ],
  ['run-1', 'note', 1, 7, 30, 'Run: 6.1 km around the reservoir in 38 minutes.'],
  ['run-2', 'note', 3, 7, 40, 'Run: 4.8 km, easy pace.'],
  ['run-3', 'note', 5, 7, 35, 'Run: 8.0 km, long run.'],
  ['run-old', 'note', 12, 7, 30, 'Run: 10.0 km along the river.'],
  ['teasel-note', 'note', 3, 10, 0, 'Worked on the report at Teasel Café with a flat white.'],
  ['teasel-old', 'note', 20, 11, 0, 'Coffee and a toastie at Teasel Café.'],
  // Contacts are read live by the app; the bench stores them as notes.
  ['contact-ferreira', 'note', 90, 9, 0, 'Contact: Dr Ferreira (GP surgery), phone 020 7946 0555.'],
  ['contact-frost', 'note', 90, 9, 1, 'Contact: Delia Frost (plumber), mobile 07700 900145.'],
  ['contact-bram', 'note', 90, 9, 2, 'Contact: Bram Okoye, mobile 07700 900321, birthday 2 June.'],

  // --- Calendar ---
  [
    'dentist-cal',
    'calendar',
    -2,
    11,
    15,
    (n, d, h, m) => cal(n, d, h, m, 45, 'Dentist – Dr Liang', 'Kestrel Dental, 8 Mill Road'),
  ],
  [
    'housewarming',
    'calendar',
    -3,
    19,
    0,
    (n, d, h, m) => cal(n, d, h, m, 180, "Bram's housewarming", '', 'bring a plant'),
  ],
  [
    'hike',
    'calendar',
    -5,
    9,
    0,
    (n, d, h, m) => cal(n, d, h, m, 360, 'Saltcliff hike with Henrik', 'Saltcliff car park'),
  ],

  // --- Texts and notifications ---
  [
    'dentist-sms',
    'text',
    1,
    10,
    0,
    'Notification from Messages: Kestrel Dental: Your appointment has been moved to 14:40 on the same day. Reply C to confirm.',
  ],
  ['lucia-text', 'text', 1, 9, 0, msg('Lucía', 'Landing earlier now, 17:55! Still terminal 2.')],
  [
    'offsite-text',
    'text',
    2,
    9,
    15,
    msg('Noor', 'Offsite is Thursday then, 10am at the Anchor Rooms.'),
  ],
  [
    'henrik-text',
    'text',
    1,
    20,
    0,
    msg('Henrik', 'Meet at Saltcliff car park at 9, bring waterproofs.'),
  ],
  [
    'parcel-notif',
    'notification',
    0,
    -5,
    0,
    'Notification from SwiftBox: Parcel SB-7731-904 arrives tomorrow between 13:00 and 15:00.',
  ],
  [
    'bank-notif',
    'notification',
    3,
    17,
    45,
    'Notification from Bank: Card payment of 9.95 at Brindle Hardware.',
  ],
  [
    'train-cancel',
    'notification',
    7,
    8,
    10,
    'Notification from Rail Alerts: The 08:50 Leeds service is cancelled; the next train is 09:20.',
  ],
];

export function wildMemories(now: Date): WildMemory[] {
  return SEEDS.map(([key, src, days, hh, mm, text]) => ({
    key,
    src,
    kind: KIND[src],
    at: hh < 0 ? now.getTime() + hh * 3_600_000 : at(now, days, hh, mm),
    text: typeof text === 'function' ? text(now, days, hh, mm) : text,
  }));
}

type Spec = Pick<WildQuestion, 'any' | 'all' | 'none' | 'number' | 'abstain'>;
type Q = [id: string, cat: WildCategory, q: string, keys: string[], spec: Spec];

const ONLY = (...any: string[]): Spec => ({ any });
const ALL = (...all: string[]): Spec => ({ all, any: [] });
const NUM = (value: number, mode: 'first' | 'any' = 'first', tol = 0): Spec => ({
  any: [],
  number: { value, mode, tol },
});
const NONE: Spec = { any: [], abstain: true };

/** {wd1}, {wd3}, {wd7} become the weekday names of that many days ago. */
const QS: Q[] = [
  // --- Visual: where did I leave / put / park ---
  [
    'w-glasses',
    'visual-where',
    'Where did I leave my reading glasses?',
    ['glasses'],
    ONLY('sofa', 'paperback', 'novel'),
  ],
  ['w-charger', 'visual-where', 'Where is my phone charger?', ['charger'], ONLY('bedside', 'lamp')],
  [
    'w-passport',
    'visual-where',
    "Where's my passport?",
    ['passport-drawer'],
    ONLY('drawer', 'desk'),
  ],
  [
    'w-bike',
    'visual-where',
    'Where did I lock my bike?',
    ['bike-lock'],
    ONLY('post office', 'harbour street', 'railing'),
  ],
  [
    'w-blue-door',
    'visual-where',
    'Where did I see the blue door?',
    ['street-quillon'],
    ONLY('quillon'),
  ],
  [
    'w-pool',
    'visual-where',
    'Where did I see the sign about lane swimming?',
    ['sign-pool'],
    ONLY('pool'),
  ],
  [
    'w-fob',
    'visual-where',
    'What was next to my keys the last time you saw them?',
    ['keys-counter'],
    ONLY('kettle', 'oranges'),
  ],

  // --- Visual: what did it say ---
  [
    't-pool',
    'visual-text',
    'When is lane swimming at the pool?',
    ['sign-pool'],
    ALL('6:30', '8:30'),
  ],
  [
    't-pool-closed',
    'visual-text',
    'Which day is the pool closed for cleaning?',
    ['sign-pool'],
    ONLY('monday'),
  ],
  [
    't-soup',
    'visual-text',
    'How much was the pumpkin soup at Teasel Café?',
    ['menu-teasel'],
    ONLY('5\\.80', '5\\.8\\b'),
  ],
  [
    't-toastie',
    'visual-text',
    'What does the cheese toastie cost on the café menu?',
    ['menu-teasel'],
    ONLY('6\\.40', '6\\.4\\b'),
  ],
  [
    't-launch',
    'visual-text',
    'What does the whiteboard at work say about the launch?',
    ['whiteboard-launch'],
    ONLY('14 jan', 'january 14'),
  ],
  [
    't-owner',
    'visual-text',
    'Who owns the launch according to the whiteboard?',
    ['whiteboard-launch'],
    ONLY('noor'),
  ],
  [
    't-budget',
    'visual-text',
    'What budget was approved on the whiteboard?',
    ['whiteboard-launch'],
    ONLY('12,?500'),
  ],
  [
    't-receipt',
    'visual-text',
    'What was the total on the hardware receipt with the masking tape?',
    ['receipt-hardware'],
    ONLY('9\\.95'),
  ],
  [
    't-screws',
    'visual-text',
    'How much were the wood screws?',
    ['receipt-hardware'],
    ONLY('3\\.60', '3\\.6\\b'),
  ],
  [
    't-board-leeds',
    'visual-text',
    'Which platform was the 08:21 to Leeds on {wd7}?',
    ['board-station'],
    ONLY('\\b3\\b', 'three'),
  ],
  [
    't-board-hull',
    'visual-text',
    'Which platform was the train to Hull?',
    ['board-station'],
    ONLY('\\b5\\b', 'five'),
  ],
  [
    't-pill',
    'visual-text',
    'How often do I take the tablets on the bottle?',
    ['pill-label'],
    ONLY('twice'),
  ],
  [
    't-refill',
    'visual-text',
    'When do I need to refill the tablets by?',
    ['pill-label'],
    ONLY('20 dec', 'december 20'),
  ],
  [
    't-wifi',
    'visual-text',
    'What was the guest Wi-Fi password on the card on the fridge?',
    ['wifi-card'],
    ONLY('plum-kettle-77', 'plum kettle 77'),
  ],
  [
    't-wifi-name',
    'visual-text',
    'What is the guest Wi-Fi called?',
    ['wifi-card'],
    ONLY('harbourguest'),
  ],
  [
    't-oatmilk',
    'visual-text',
    'How much was the oat milk, and was there an offer?',
    ['shelf-milk'],
    ALL('1\\.45', '2\\.50'),
  ],
  [
    't-folk-doors',
    'visual-text',
    'What time do the doors open for the folk night?',
    ['poster-folk'],
    ONLY('7:30', '7\\.30', 'half past seven'),
  ],
  [
    't-folk-price',
    'visual-text',
    'How much are tickets for the folk night?',
    ['poster-folk'],
    ONLY('\\b8\\b', 'eight'),
  ],
  [
    't-street',
    'visual-text',
    'What was the street called on the sign by the blue door?',
    ['street-quillon'],
    ONLY('quillon lane'),
  ],
  [
    't-bakery',
    'visual-text',
    'What was the name of the bakery in the street video?',
    ['street-bakery'],
    ONLY('fenwick'),
  ],
  [
    't-parcel-flat',
    'visual-text',
    'What flat number is on the parcel label?',
    ['parcel-label'],
    ONLY('flat 4', '\\b4\\b'),
  ],

  // --- Visual: colour and look ---
  ['a-lock', 'visual-attr', 'What colour was the lock on my bike?', ['bike-lock'], ONLY('orange')],
  [
    'a-fob',
    'visual-attr',
    'What colour is the fob on my keys?',
    ['keys-hall', 'keys-counter'],
    ONLY('green'),
  ],
  [
    'a-awning',
    'visual-attr',
    "What colour was the bakery's awning?",
    ['street-bakery'],
    ONLY('green', 'striped'),
  ],
  [
    'a-courier',
    'visual-attr',
    'What colour jacket was the courier wearing?',
    ['courier-door'],
    ONLY('yellow'),
  ],
  [
    'a-glasses',
    'visual-attr',
    'What do my reading glasses look like?',
    ['glasses'],
    ONLY('round', 'tortoiseshell'),
  ],
  [
    'a-van',
    'visual-attr',
    'What colour was the van in the street video?',
    ['street-cars'],
    ONLY('red'),
  ],
  ['a-fiat', 'visual-attr', 'What colour was the car next to bay 118?', ['car-p2'], ONLY('red')],
  [
    'a-herbs',
    'visual-attr',
    'Which herbs are on the windowsill?',
    ['windowsill'],
    ALL('basil', 'mint'),
  ],

  // --- Visual: how many ---
  ['c-eggs', 'visual-count', 'How many eggs were in the egg box?', ['egg-box'], NUM(9)],
  ['c-brown', 'visual-count', 'How many of the eggs were brown?', ['egg-box'], NUM(3)],
  [
    'c-bikes',
    'visual-count',
    'How many bikes were in the rack outside the post office?',
    ['bikes-rack'],
    NUM(5),
  ],
  ['c-basket', 'visual-count', 'How many of those bikes had a basket?', ['bikes-rack'], NUM(1)],
  ['c-chairs', 'visual-count', 'How many chairs were in the meeting room?', ['chairs'], NUM(8)],
  ['c-red-chairs', 'visual-count', 'How many of the chairs were red?', ['chairs'], NUM(2)],
  [
    'c-cars',
    'visual-count',
    'How many parked cars were in the street video?',
    ['street-cars'],
    NUM(3),
  ],
  ['c-pots', 'visual-count', 'How many plant pots are on the windowsill?', ['windowsill'], NUM(4)],

  // --- Visual: who was there ---
  [
    'who-dinner',
    'visual-who',
    'Who was at the dinner table in the photo?',
    ['dinner-table'],
    ALL('bram', 'noor', 'luc[ií]a', 'henrik'),
  ],
  ['who-dinner-n', 'visual-who', 'How many people were at that dinner?', ['dinner-table'], NUM(5)],

  // --- Heard ---
  [
    's-address',
    'heard',
    "What's Bram's new address?",
    ['bram-address'],
    ALL('14 quillon lane', 'HX4 2PL'),
  ],
  ['s-flat', 'heard', "Which flat is Bram's?", ['bram-address'], ONLY('flat 3', '\\b3\\b')],
  [
    's-plumber',
    'heard',
    'Who is the plumber Noor recommended?',
    ['noor-plumber'],
    ONLY('frost', 'delia'),
  ],
  [
    's-plumber-num',
    'heard',
    "What is the plumber's phone number?",
    ['noor-plumber', 'contact-frost'],
    ONLY('07700\\s?900\\s?145'),
  ],
  [
    's-plumber-when',
    'heard',
    'When is the plumber never free before?',
    ['noor-plumber'],
    ONLY('ten', '10'),
  ],
  [
    's-paella',
    'heard',
    'What did Lucía say is the secret in her paella?',
    ['lucia-paella'],
    ONLY('paprika', 'saffron'),
  ],
  [
    's-hike-time',
    'heard',
    'How long does the Saltcliff trail take?',
    ['henrik-hike'],
    ONLY('four hours', '4 hours'),
  ],
  [
    's-last-bus',
    'heard',
    'When is the last bus back from the Saltcliff trail?',
    ['henrik-hike'],
    ONLY('17:10', '5:10', 'ten past five'),
  ],
  [
    's-ferreira',
    'heard',
    'What did Dr Ferreira say about the tablets?',
    ['ferreira'],
    ALL('food', 'grapefruit'),
  ],
  ['s-rent', 'heard', 'What did Mr Abara say about the rent?', ['abara'], ONLY('40')],
  ['s-boiler', 'heard', 'When is the boiler service?', ['abara'], ONLY('17 dec', 'december 17')],
  [
    's-launch',
    'heard',
    'What did Noor say was agreed about the launch?',
    ['noor-launch'],
    ONLY('14 jan', 'january 14'),
  ],
  [
    's-trip',
    'heard',
    'How much is the school trip money and when is it due?',
    ['odalys-trip'],
    ALL('12', 'friday'),
  ],
  [
    's-lunch',
    'heard',
    'What does Mina need for the school trip?',
    ['odalys-trip'],
    ONLY('packed lunch', 'lunch'),
  ],
  ['s-drill', 'heard', "What did Bram say he'd bring on Saturday?", ['bram-drill'], ONLY('drill')],
  ['s-drill-who', 'heard', "Who said they'd bring the drill?", ['bram-drill'], ONLY('bram')],
  [
    's-books',
    'heard',
    'What did Henrik recommend?',
    ['henrik-books'],
    ALL('long tide', 'marrow sisters'),
  ],
  [
    's-offsite-henrik',
    'heard',
    'What did Henrik say about Friday for the offsite?',
    ['offsite-debate'],
    ONLY('school run', 'clash'),
  ],
  [
    's-offsite-who',
    'heard',
    'Who suggested Thursday for the offsite?',
    ['offsite-debate'],
    ONLY('henrik'),
  ],
  ['s-soup', 'heard', 'What was the soup of the day at the café?', ['waiter'], ONLY('leek')],
  ['s-fish', 'heard', 'What fish did the waiter say they had?', ['waiter'], ONLY('sea bass')],
  [
    's-taxi',
    'heard',
    'What was the taxi booking reference?',
    ['taxi'],
    ONLY('tango[\\s-]*(nine|9)[\\s-]*(two|2)[\\s-]*(four|4)', 'TN924'),
  ],
  ['s-driver', 'heard', 'Who is the taxi driver?', ['taxi'], ONLY('mateus')],
  [
    's-camper',
    'heard',
    'What did Henrik want me to look at on Sunday?',
    ['henrik-teasel'],
    ONLY('camper'),
  ],
  [
    's-pickup',
    'heard',
    'What did Odalys ask me to do?',
    ['odalys-pickup'],
    ONLY('pick up', 'mina', 'swimming'),
  ],

  // --- Cross-source ---
  [
    'x-dentist-where',
    'cross-source',
    'Where is the dentist?',
    ['dentist-cal'],
    ONLY('kestrel', 'mill road'),
  ],
  ['x-dentist-who', 'cross-source', 'Who is my dentist?', ['dentist-cal'], ONLY('liang')],
  [
    'x-housewarming',
    'cross-source',
    "What's the address for Bram's housewarming?",
    ['housewarming', 'bram-address'],
    ALL('14 quillon'),
  ],
  [
    'x-housewarming-when',
    'cross-source',
    "What time is Bram's housewarming?",
    ['housewarming'],
    ONLY('19:00', '7 ?pm', '7:00', 'seven'),
  ],
  [
    'x-offsite-where',
    'cross-source',
    'Where is the offsite?',
    ['offsite-text'],
    ONLY('anchor rooms'),
  ],
  [
    'x-hike-meet',
    'cross-source',
    'Where and when do I meet Henrik for the hike?',
    ['hike', 'henrik-text'],
    ALL('saltcliff', '\\b9\\b|09:00|nine'),
  ],
  [
    'x-hike-bus',
    'cross-source',
    'What time is the last bus back after the hike?',
    ['hike', 'henrik-hike'],
    ONLY('17:10', '5:10'),
  ],
  [
    'x-parcel-when',
    'cross-source',
    'When is my parcel arriving?',
    ['parcel-notif'],
    ALL('13:00', '15:00'),
  ],
  [
    'x-parcel-track',
    'cross-source',
    "What's the tracking number and when does the parcel arrive?",
    ['parcel-label', 'parcel-notif'],
    ALL('SB-7731-904', '13:00'),
  ],
  [
    'x-card',
    'cross-source',
    'How much was the card payment at Brindle Hardware?',
    ['bank-notif', 'receipt-hardware'],
    ONLY('9\\.95'),
  ],
  [
    'x-train',
    'cross-source',
    'Was the 08:50 train to Leeds running on {wd7}?',
    ['board-station', 'train-cancel'],
    ONLY('cancel', '9:20', '09:20'),
  ],
  [
    'x-ferreira-phone',
    'cross-source',
    "What's Dr Ferreira's phone number?",
    ['contact-ferreira'],
    ONLY('020\\s?7946\\s?0555'),
  ],
  [
    'x-bram-birthday',
    'cross-source',
    "When is Bram's birthday?",
    ['contact-bram'],
    ONLY('2 june', 'june 2'),
  ],
  [
    'x-plumber-both',
    'cross-source',
    "Who's the plumber Noor mentioned, and what's her number?",
    ['noor-plumber', 'contact-frost'],
    ALL('frost', '07700\\s?900\\s?145'),
  ],
  [
    'x-pill-doctor',
    'cross-source',
    'What should I avoid with the tablets on the bottle?',
    ['pill-label', 'ferreira'],
    ONLY('grapefruit'),
  ],

  // --- Update: the newest memory wins ---
  [
    'u-keys',
    'update',
    'Where did I leave my keys?',
    ['keys-hall', 'keys-counter'],
    { any: ['kitchen', 'counter', 'kettle'], none: ['\\bbowl\\b', 'hallway'] },
  ],
  [
    'u-car',
    'update',
    'Where is my car parked?',
    ['car-p2', 'car-moved'],
    { any: ['p3', '207'], none: ['\\b118\\b'] },
  ],
  [
    'u-code',
    'update',
    "What's the door code for the studio?",
    ['odalys-code', 'door-code-new'],
    { any: ['9026'], none: ['4417'] },
  ],
  [
    'u-flight',
    'update',
    'What time does Lucía land?',
    ['lucia-flight', 'lucia-text'],
    ONLY('17:55', '5:55'),
  ],
  [
    'u-dentist',
    'update',
    'When is my dentist appointment?',
    ['dentist-cal', 'dentist-sms'],
    ONLY('14:40', '2:40'),
  ],
  [
    'u-offsite',
    'update',
    'Which day is the offsite?',
    ['offsite-debate', 'offsite-text'],
    ONLY('thursday'),
  ],

  // --- Temporal ---
  [
    'p-yday-pm',
    'temporal',
    'What did I do yesterday afternoon?',
    ['henrik-teasel', 'kitchen-board'],
    {
      all: ['henrik|teasel|camper', 'whiteboard|lemons|shopping|kitchen'],
      any: [],
      none: ['rowing', 'gym'],
    },
  ],
  [
    'p-yday-am',
    'temporal',
    'What did I do yesterday morning?',
    ['gym', 'run-1'],
    { any: ['gym', 'rowing', 'run', 'reservoir'], none: ['camper'] },
  ],
  [
    'p-yday-eve',
    'temporal',
    'What happened yesterday evening?',
    ['courier-door', 'odalys-pickup', 'henrik-text'],
    { all: ['courier|delivery|jacket|box', 'swimming|mina|pick up'], any: [] },
  ],
  [
    'p-today-first',
    'temporal',
    'What was the first thing I did today?',
    ['porridge'],
    ONLY('porridge', 'breakfast', 'bus'),
  ],
  [
    'p-wd7',
    'temporal',
    'What was I doing on {wd7} morning?',
    ['board-station', 'train-cancel'],
    ONLY('train', 'station', 'leeds', 'platform'),
  ],
  [
    'p-henrik-yday',
    'temporal',
    'What did Henrik and I talk about yesterday?',
    ['henrik-teasel'],
    ONLY('camper'),
  ],
  [
    'p-henrik-week',
    'temporal',
    'What have Henrik and I talked about this week?',
    ['henrik-teasel', 'henrik-hike', 'henrik-books'],
    { all: ['camper', 'saltcliff|hike|trail', 'long tide|book'], any: [] },
  ],
  [
    'p-first-wd3',
    'temporal',
    'What did I do first on {wd3}?',
    ['bike-lock', 'bikes-rack'],
    ONLY('bike', 'post office', 'lock', 'cycl'),
  ],
  [
    'p-last-photo',
    'temporal',
    'What was the last photo I took?',
    ['kitchen-board'],
    ONLY('whiteboard', 'lemons', 'kitchen'),
  ],

  // --- Aggregation ---
  [
    'g-km',
    'aggregate',
    'How many kilometres did I run this week?',
    ['run-1', 'run-2', 'run-3'],
    NUM(18.9, 'any', 0.05),
  ],
  [
    'g-teasel',
    'aggregate',
    'How many times did I go to Teasel Café this week?',
    ['menu-teasel', 'teasel-note', 'henrik-teasel'],
    NUM(3),
  ],
  [
    'g-hardware',
    'aggregate',
    'How much have I spent at Brindle Hardware in total?',
    ['receipt-hardware', 'receipt-hardware2'],
    NUM(16.25, 'any', 0.005),
  ],
  [
    'g-people-yday',
    'aggregate',
    'How many different people did I talk to yesterday?',
    ['bram-drill', 'henrik-teasel', 'odalys-pickup'],
    NUM(3),
  ],
  [
    'g-board',
    'aggregate',
    'What is on the kitchen whiteboard shopping list?',
    ['kitchen-board'],
    ALL('lemons', 'batteries', 'stamps', 'birthday card'),
  ],
  [
    'g-runs',
    'aggregate',
    'How many runs did I log this week?',
    ['run-1', 'run-2', 'run-3'],
    NUM(3),
  ],

  // --- Nothing was captured ---
  ['n-wallet', 'abstain', 'Where did I leave my wallet?', [], NONE],
  ['n-holiday', 'abstain', 'What did Noor say about her holiday?', [], NONE],
  ['n-car', 'abstain', "What colour is Bram's car?", [], NONE],
  ['n-garage', 'abstain', "What's the garage door code?", [], NONE],
  ['n-otp', 'abstain', "What's the verification code the bank texted me?", [], NONE],
  ['n-surname', 'abstain', "What is Lucía's surname?", [], NONE],
  ['n-price', 'abstain', 'How much was the sea bass?', ['waiter'], NONE],
  ['n-wd', 'abstain', 'What did I have for lunch two months ago?', [], NONE],
];

export function wildQuestions(now: Date): WildQuestion[] {
  const fill = (q: string) => q.replace(/\{wd(\d+)\}/g, (_, n) => weekdayAgo(now, Number(n)));
  return QS.map(([id, cat, q, keys, spec]) => ({
    id,
    cat,
    q: fill(q),
    keys,
    ...spec,
    any: spec.any ?? [],
  }));
}

/** The sources a question's answer lives in (from the memories it names). */
export function sourcesFor(q: WildQuestion, memories: WildMemory[]): Src[] {
  const by = new Map(memories.map((m) => [m.key, m.src]));
  return [...new Set(q.keys.map((k) => by.get(k)).filter((s): s is Src => !!s))];
}

/** Memories to load: the wild signal rows plus filler (bench/recall/generate.ts) is up to the caller. */
export function wildBenchMemories(now: Date): WildMemory[] {
  return wildMemories(now);
}

// --- Scoring (no model) ---

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
const re = (p: string) => new RegExp(fold(p), 'i');

/** An answer that says nothing was found (rather than inventing). */
export const ABSTAINS =
  /(don't|do not|didn't|did not|haven't|have not|can't|cannot|couldn't|could not|unable|no (record|memory|memories|note|notes|information|mention|photo|picture|glance|idea|trace)|not (sure|found|in my|something i)|nothing|isn't|is not|wasn't|was not|doesn't|does not)/i;

const WORD_NUMBERS: Record<string, number> = {
  zero: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
};

/** Numbers in [text] in order: digits (1,234 or 6.1) and the words zero to twelve. */
export function numbersIn(text: string): number[] {
  const out: number[] = [];
  const t = fold(text).toLowerCase();
  for (const m of t.matchAll(
    /\d[\d,]*(?:\.\d+)?|\b(zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/g,
  )) {
    const w = m[1];
    out.push(w ? WORD_NUMBERS[w] : Number(m[0].replace(/,/g, '')));
  }
  return out;
}

export type WildVerdict = { ok: boolean; why: string[] };

export function scoreWild(q: WildQuestion, text: string): WildVerdict {
  const why: string[] = [];
  const t = fold(text);
  if (q.abstain) {
    if (!ABSTAINS.test(text)) why.push('did not say it was not found');
    for (const p of q.none ?? []) if (re(p).test(t)) why.push(`invented ${p}`);
    return { ok: !why.length, why };
  }
  if (q.any.length && !q.any.some((p) => re(p).test(t))) why.push(`none of ${q.any.join(' | ')}`);
  for (const p of q.all ?? []) if (!re(p).test(t)) why.push(`missing ${p}`);
  for (const p of q.none ?? []) if (re(p).test(t)) why.push(`stale ${p}`);
  if (q.number) {
    const { value, tol = 0, mode = 'first' } = q.number;
    const ns = numbersIn(text);
    const near = (n: number) => Math.abs(n - value) <= tol;
    if (!ns.length) why.push('no number');
    else if (mode === 'first' ? !near(ns[0]) : !ns.some(near))
      why.push(`number ${ns[0]} is not ${value}`);
  }
  return { ok: !why.length, why };
}

/** Per-category tally of [verdicts] by question id. */
export function wildSummary(
  qs: WildQuestion[],
  oks: Record<string, boolean>,
): Record<string, { n: number; ok: number }> {
  const out: Record<string, { n: number; ok: number }> = {};
  for (const q of qs) {
    if (!(q.id in oks)) continue;
    const c = (out[q.cat] ??= { n: 0, ok: 0 });
    c.n++;
    if (oks[q.id]) c.ok++;
  }
  return out;
}
