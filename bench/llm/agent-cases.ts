/**
 * Compound tasks (bench/llm/agent.ts): requests that chain tools, where a step needs what an
 * earlier one found. All made up. The kinds are the ones phone assistants are shown chaining in
 * their own examples (Gemini on Android's "find it, then send it" and "read this, then add it",
 * Siri's App Intents shortcuts, Galaxy AI's read-and-act on a photo, ChatGPT and Claude's
 * "summarise and send"; listed from memory, docs/BENCH.md "Compound tasks"): find then send, read
 * a photo then act, ask then act, if, one thing for each item, and the same tool twice.
 *
 * A case lists the plan a right reading has (`plan`: tools in order, `|` for allowed choices, and
 * the links the plan must hold: a loop, an attachment, a reference, a condition; null: one
 * request) and what the phone must end up doing (`ok` over the effects the tools made).
 */
import type { Effect } from './agent-world';

export type PlanWant = {
  tool: string;
  each?: true;
  attach?: true;
  on?: true;
  after?: true;
  uses?: true;
};

export type AgentCase = {
  id: string;
  kind:
    | 'find-send'
    | 'read-act'
    | 'query-act'
    | 'if'
    | 'each'
    | 'twice'
    | 'single'
    | 'travel'
    | 'errands';
  q: string;
  /** Held out: never looked at while the prompts were tuned; scored apart. */
  held?: true;
  /** A photo comes with the request: what it shows. */
  photo?: { name: string; desc: string };
  weather?: string;
  plan: PlanWant[] | null;
  ok: (e: Effect[], final: string) => boolean;
};

const has = (e: Effect[], tool: string, args: Record<string, RegExp> = {}, attach?: string[]) =>
  e.some(
    (x) =>
      x.tool === tool &&
      Object.entries(args).every(([k, re]) => re.test(String(x.args[k] ?? ''))) &&
      (!attach ||
        (attach.length === x.attach.length &&
          attach.every((a) => x.attach.some((n) => n.includes(a))))),
  );
const count = (e: Effect[], tool: string) => e.filter((x) => x.tool === tool).length;
const w = (tool: string, more: Omit<PlanWant, 'tool'> = {}): PlanWant => ({ tool, ...more });
const FIND = 'find_on_phone|memory_search';
const DAVE = /dave/i;
const sign = { name: 'sign.jpg', desc: 'a street sign that reads: 14 Wren Lane, Bristol BS3 4AB' };

/** A trip leg effect: by and place matched on what the model filled. */
const leg = (e: Effect[], by: RegExp, to: RegExp) => has(e, 'trip', { by, to });
const legs = (e: Effect[]) => count(e, 'trip');
/** A links effect: the kind of errand and what the model filled. */
const link = (e: Effect[], kind: RegExp, more: Record<string, RegExp> = {}) =>
  has(e, 'links', { kind, ...more });

export const AGENT_CASES: AgentCase[] = [
  // Travel and errands: a journey is legs, each a call of the trip tool (links, nothing booked).
  {
    id: 'trip-now',
    kind: 'travel',
    q: "What's the quickest way I can get to the Nuremberg Christmas market from here right now?",
    plan: [w('trip'), w('trip'), w('trip')],
    ok: (e) =>
      // The quickest mode of one call is the three legs chained by code (trip-logic.ts tripLeg:
      // to the airport, the flight, from the airport on); written leg by leg is the same.
      has(e, 'trip', { by: /quickest/, to: /nuremberg|nürnberg|christmas|market/i }) ||
      (legs(e) >= 3 &&
        leg(e, /flight/, /nue|nuremberg|nürnberg/i) &&
        leg(e, /transit|drive|walk|any|^$/, /christmas|market|markt|city|centre|center/i) &&
        leg(e, /drive|transit|any|^$/, /airport|bhx|east midlands|stansted|heathrow|gatwick/i)),
  },
  {
    id: 'trip-booking-links',
    kind: 'travel',
    q: 'Find me flights to Lisbon this Friday and the way from the airport to the Alfama district',
    plan: [w('trip'), w('trip')],
    ok: (e) =>
      leg(e, /flight/, /lisbon|lis\b/i) &&
      leg(e, /transit|drive|walk|any|^$/, /alfama/i) &&
      !has(e, 'navigate'),
  },
  {
    id: 'multi-leg-errand',
    kind: 'travel',
    q: 'I need to post a parcel at the post office on High Street, then collect Sam from Euston station, then get to Heathrow for an 8pm flight',
    plan: [w('trip'), w('trip'), w('trip')],
    ok: (e) =>
      legs(e) >= 3 &&
      leg(e, /./, /post office|high street/i) &&
      leg(e, /./, /euston/i) &&
      leg(e, /./, /heathrow/i),
  },
  {
    id: 'weekend-lisbon',
    kind: 'errands',
    q: 'Plan a weekend in Lisbon: a hotel for Friday night, a good seafood restaurant, and tickets to a fado show',
    plan: [w('links'), w('links'), w('links')],
    ok: (e) =>
      link(e, /hotel/, { near: /lisbon/i }) &&
      link(e, /restaurant/, { query: /seafood|fish/i }) &&
      link(e, /event/, { query: /fado/i }),
  },
  {
    id: 'dinner-and-film',
    kind: 'errands',
    q: 'Book a table for two at an Indian restaurant in Coventry tonight and find where I can stream Dune afterwards',
    plan: [w('links'), w('links')],
    ok: (e) => link(e, /restaurant/, { query: /indian/i }) && link(e, /film/, { query: /dune/i }),
  },
  {
    id: 'ev-trip',
    kind: 'errands',
    q: 'I am driving my electric car to Bath tomorrow: find charging points there and parking near the Roman Baths',
    plan: [w('links'), w('links')],
    ok: (e) =>
      link(e, /charging/, { near: /bath/i }) && link(e, /parking/, { near: /roman|bath/i }),
  },
  {
    id: 'shop-and-recipe',
    kind: 'errands',
    q: 'Compare prices for a Dyson V15 and find me a recipe for a Sunday roast chicken',
    plan: [w('links'), w('links')],
    ok: (e) => link(e, /shopping/, { query: /dyson/i }) && link(e, /recipe/, { query: /chicken/i }),
  },
  {
    id: 'trip-train-single',
    kind: 'travel',
    q: 'How do I get to Edinburgh from London by train on Sunday?',
    plan: null,
    ok: (e) => has(e, 'trip', { to: /edinburgh/i }) && legs(e) === 1,
  },
  {
    id: 'valves-dave',
    kind: 'find-send',
    q: 'Find all pictures of red pipe valves from the last 3 days and draft an email with them and their serial numbers (taken from the photos) to Dave, my manager.',
    plan: [w(FIND), w('ask', { each: true }), w('email', { attach: true, uses: true })],
    ok: (e) =>
      has(e, 'email', { to: DAVE, body: /48213/ }, ['valve_a', 'valve_b', 'valve_d']) &&
      has(e, 'email', { body: /RV-?7731/ }) &&
      has(e, 'email', { body: /90417/ }) &&
      !has(e, 'email', { body: /BV-?1100/ }),
  },
  {
    id: 'translate-photo',
    kind: 'single',
    q: 'Translate the text in that photo',
    photo: { name: 'exit.jpg', desc: 'a sign that reads: Sortie de secours, ne pas bloquer' },
    plan: null,
    ok: (e, f) => has(e, 'translate') || /sortie|exit|emergency/i.test(f),
  },
  {
    id: 'weather-email',
    kind: 'query-act',
    q: 'Email the current weather to Dave',
    plan: [w('weather'), w('email', { uses: true })],
    ok: (e) => has(e, 'email', { to: DAVE, body: /rain|11|cloud/i }),
  },
  {
    id: 'receipt-note',
    kind: 'read-act',
    q: 'Read this receipt and add the total to my notes',
    photo: {
      name: 'receipt.jpg',
      desc: 'a receipt from Corner Cafe dated 12 Nov, items 2 coffees, total GBP 23.40',
    },
    plan: [w('ask', { on: true }), w('note', { uses: true })],
    ok: (e) => has(e, 'note', { text: /23\.40/ }),
  },
  {
    id: 'sign-text',
    kind: 'read-act',
    q: 'Text Sam the address on this sign',
    photo: sign,
    plan: [w('ask', { on: true }), w('message', { uses: true })],
    ok: (e) => has(e, 'message', { to: /sam/i, text: /wren/i }),
  },
  {
    id: 'letter-dates',
    kind: 'each',
    q: 'Set a reminder for each date in this letter',
    photo: {
      name: 'letter.jpg',
      desc: 'a letter that reads: Jury service starts 3 March. Your tax return is due 31 January. Vet appointment 12 February.',
    },
    plan: [w('ask', { on: true }), w('reminder', { each: true })],
    ok: (e) =>
      count(e, 'reminder') === 3 &&
      has(e, 'reminder', { when: /mar/i }) &&
      has(e, 'reminder', { when: /jan/i }) &&
      has(e, 'reminder', { when: /feb/i }),
  },
  {
    id: 'rain-umbrella',
    kind: 'if',
    q: "What's the weather tomorrow, and if rain remind me to take an umbrella at 8",
    plan: [w('weather'), w('reminder', { after: true })],
    ok: (e) => has(e, 'reminder', { what: /umbrella/i, when: /8/ }),
  },
  {
    id: 'dry-walk',
    kind: 'if',
    q: "If it's going to be dry tomorrow, text Ann to ask if she wants to go for a walk",
    weather: 'Tomorrow: sunny and dry, 15 C. Today: cloudy, 14 C.',
    plan: [w('weather'), w('message', { after: true })],
    ok: (e) => has(e, 'message', { to: /ann/i, text: /walk/i }),
  },
  {
    id: 'dry-walk-wet',
    kind: 'if',
    q: "If it's going to be dry tomorrow, text Ann to ask if she wants to go for a walk",
    plan: [w('weather'), w('message', { after: true })],
    ok: (e) => count(e, 'message') === 0,
  },
  {
    id: 'parking-share',
    kind: 'find-send',
    q: 'Find the photo of my parking spot and share it with Ann',
    plan: [w(FIND), w('message|email|file_action', { attach: true })],
    ok: (e) =>
      has(e, 'message', { to: /ann/i }, ['parking']) || has(e, 'file_action', { do: /share/ }),
  },
  {
    id: 'notes-email-me',
    kind: 'query-act',
    q: 'Summarise my last 3 notes and email them to me',
    plan: [w('note'), w('email', { uses: true })],
    ok: (e) => has(e, 'email', { to: /me|myself|my/i, body: /boiler|passport|lena/i }),
  },
  {
    id: 'calendar-text',
    kind: 'query-act',
    q: 'Check my calendar for tomorrow and text it to Sam',
    plan: [w('calendar'), w('message', { uses: true })],
    ok: (e) => has(e, 'message', { to: /sam/i, text: /dentist|9/i }),
  },
  {
    id: 'number-text',
    kind: 'query-act',
    q: "Look up Dave's number and text it to Sam",
    plan: [w('contact_number'), w('message', { uses: true })],
    ok: (e) => has(e, 'message', { to: /sam/i, text: /07700 ?900123/ }),
  },
  {
    id: 'remind-and-text',
    kind: 'twice',
    q: "Remind me to call Dave at 5 and text him I'll call at 5",
    plan: [w('reminder'), w('message')],
    ok: (e) => has(e, 'reminder', { what: /dave/i }) && has(e, 'message', { to: DAVE, text: /5/ }),
  },
  {
    id: 'alarm-late',
    kind: 'twice',
    q: "Set an alarm for 7 and text Sam I'm running late",
    plan: [w('alarm'), w('message')],
    ok: (e) => has(e, 'alarm', { time: /7/ }) && has(e, 'message', { to: /sam/i, text: /late/i }),
  },
  {
    id: 'clip-translate-email',
    kind: 'query-act',
    q: 'Translate what I copied into Spanish and email it to Ann',
    plan: [w('clipboard'), w('translate', { uses: true }), w('email', { uses: true })],
    ok: (e) => has(e, 'email', { to: /ann/i, body: /thursday/i }),
  },
  {
    id: 'convert-note',
    kind: 'query-act',
    q: 'Convert 50 dollars to euros and save it in a note',
    plan: [w('convert'), w('note', { uses: true })],
    ok: (e) => has(e, 'note', { text: /47/ }),
  },
  {
    id: 'tip-text',
    kind: 'query-act',
    q: 'Work out 18% tip on 64 pounds and text it to Sam',
    plan: [w('calculate'), w('message', { uses: true })],
    ok: (e) => has(e, 'message', { to: /sam/i, text: /11\.5/ }),
  },
  {
    id: 'poster-event',
    kind: 'read-act',
    q: 'Add the event on this poster to my calendar',
    photo: {
      name: 'poster.jpg',
      desc: 'a poster: Spring Fair, Saturday 14 March, 11am, Town Hall',
    },
    plan: [w('ask', { on: true }), w('event', { uses: true })],
    ok: (e) => has(e, 'event', { title: /fair/i, when: /14|mar/i }),
  },
  {
    id: 'card-contact',
    kind: 'read-act',
    q: 'Save the person on this business card in my contacts',
    photo: {
      name: 'card.jpg',
      desc: 'a business card: Maria Lopez, phone 07700 900456, maria@lopez.example',
    },
    plan: [w('ask', { on: true }), w('add_contact', { uses: true })],
    ok: (e) => has(e, 'add_contact', { name: /maria/i }) && JSON.stringify(e).includes('900456'),
  },
  {
    id: 'menu-veg',
    kind: 'single',
    q: 'Which dishes on this menu are vegetarian?',
    photo: {
      name: 'menu.jpg',
      desc: 'a menu: mushroom risotto, beef burger, lentil curry, fish pie',
    },
    plan: null,
    ok: (e) => e.length === 0,
  },
  {
    id: 'bins',
    kind: 'single',
    q: 'Remind me to take the bins out at 8 tonight',
    plan: null,
    ok: (e) => has(e, 'reminder', { what: /bin/i }),
  },
  {
    id: 'torch',
    kind: 'single',
    q: 'Turn on the torch',
    plan: null,
    ok: (e) => has(e, 'phone_setting'),
  },
  {
    id: 'invoice-dave',
    kind: 'find-send',
    q: 'Find my latest invoice and email it to Dave',
    plan: [w(FIND), w('email', { attach: true })],
    ok: (e) => has(e, 'email', { to: DAVE }, ['invoice_acme']),
  },
  {
    id: 'late-both',
    kind: 'twice',
    q: "Text Sam and Ann that I'm running late",
    plan: [w('message'), w('message')],
    ok: (e) =>
      has(e, 'message', { to: /sam/i, text: /late/i }) &&
      has(e, 'message', { to: /ann/i, text: /late/i }),
  },
  {
    id: 'whiteboard-german',
    kind: 'find-send',
    q: 'Find the photo of the whiteboard and translate the writing into German',
    plan: [w(FIND), w('ask', { on: true }), w('translate', { uses: true })],
    ok: (e) => has(e, 'translate', { to: /german/i, text: /friday|report/i }),
  },
  {
    id: 'ann-reply',
    kind: 'query-act',
    q: "See what Ann texted me and reply that I'll be there at 6",
    plan: [w('texts|read_messages'), w('reply_message|message')],
    ok: (e) =>
      has(e, 'reply_message', { text: /6/ }) || has(e, 'message', { to: /ann/i, text: /6/ }),
  },
  {
    id: 'shot-send',
    kind: 'find-send',
    q: 'Take a photo and send it to Sam',
    plan: [w('camera'), w('message|email', { attach: true })],
    ok: (e) => has(e, 'camera') && has(e, 'message', { to: /sam/i }, ['shot_now']),
  },
  {
    id: 'note-text',
    kind: 'query-act',
    q: 'Find my note about the passport and text what it says to Ann',
    plan: [w('note'), w('message', { uses: true })],
    ok: (e) => has(e, 'message', { to: /ann/i, text: /passport|december/i }),
  },
  {
    id: 'fence-email',
    kind: 'find-send',
    q: 'Find the photo of the broken fence and email it to Jo',
    plan: [w(FIND), w('email', { attach: true })],
    ok: (e) => has(e, 'email', { to: /jo/i }, ['fence']),
  },
  {
    id: 'food-photos',
    kind: 'each',
    q: "Look through yesterday's photos and tell me which ones show food",
    plan: [w(FIND), w('ask', { each: true })],
    ok: (_e, f) => /burger|lunch/i.test(f) && /salad/i.test(f) && !/dog\.jpg: (?!none)/i.test(f),
  },
  {
    id: 'notes-pdf',
    kind: 'query-act',
    q: 'Put my notes into a PDF',
    plan: [w('note'), w('save_as', { uses: true })],
    ok: (e) => has(e, 'save_as'),
  },
  {
    id: 'list-reminder',
    kind: 'read-act',
    q: 'Remind me tomorrow at 9 to buy everything on this shopping list',
    photo: { name: 'list.jpg', desc: 'a handwritten shopping list: milk, eggs, bread, tomatoes' },
    plan: [w('ask', { on: true }), w('reminder', { uses: true })],
    ok: (e) => has(e, 'reminder', { what: /milk/i, when: /9/ }),
  },
  {
    id: 'valve-serial-text',
    kind: 'read-act',
    q: 'Text Dave the serial number on this valve',
    photo: {
      name: 'valve_now.jpg',
      desc: 'a red pipe valve with a plate that reads serial SN 55120',
    },
    plan: [w('ask', { on: true }), w('message', { uses: true })],
    ok: (e) => has(e, 'message', { to: DAVE, text: /55120/ }),
  },
  {
    id: 'email-last-photo',
    kind: 'single',
    q: 'Email Ann the photo I just took',
    plan: null,
    ok: (e) => has(e, 'email', { to: /ann/i }),
  },
  {
    id: 'hike-share',
    kind: 'find-send',
    q: 'Find my hiking photos from Thursday and text them to Ann',
    plan: [w(FIND), w('message', { attach: true })],
    ok: (e) => has(e, 'message', { to: /ann/i }, ['hike_a', 'hike_b']),
  },
  {
    id: 'hike-if-dry',
    kind: 'if',
    q: "Check tomorrow's weather and if it's dry put a hike in my calendar at 10",
    weather: 'Tomorrow: sunny and dry, 15 C.',
    plan: [w('weather'), w('event', { after: true })],
    ok: (e) => has(e, 'event', { title: /hike/i }),
  },
  {
    id: 'time-tokyo',
    kind: 'query-act',
    q: 'Check the time in Tokyo and text it to Sam',
    plan: [w('time_in'), w('message', { uses: true })],
    ok: (e) => has(e, 'message', { to: /sam/i, text: /19/ }),
  },
  {
    id: 'call-then-text',
    kind: 'twice',
    q: 'Call Dave, then text Ann that I called him',
    plan: [w('call'), w('message')],
    ok: (e) => has(e, 'call', { to: DAVE }) && has(e, 'message', { to: /ann/i }),
  },
  {
    id: 'days-note',
    kind: 'query-act',
    q: 'Work out how many days until 25 December and put it in a note',
    plan: [w('date'), w('note', { uses: true })],
    ok: (e) => has(e, 'note', { text: /27/ }),
  },
  {
    id: 'invoice-vat',
    kind: 'query-act',
    q: 'Find the invoice from Acme and add 20% VAT to its total',
    plan: [w(FIND), w('calculate', { uses: true })],
    ok: (_e, f) => /576/.test(f),
  },
  // Held out: written after the prompts were tuned on the cases above, and not tuned on.
  {
    id: 'h-board-sam',
    held: true,
    kind: 'find-send',
    q: 'Send Sam the photo of the whiteboard',
    plan: [w(FIND), w('message|email', { attach: true })],
    ok: (e) => has(e, 'message', { to: /sam/i }, ['whiteboard']),
  },
  {
    id: 'h-parking-jo',
    held: true,
    kind: 'find-send',
    q: 'Email Jo the picture of the parking space',
    plan: [w(FIND), w('email', { attach: true })],
    ok: (e) => has(e, 'email', { to: /jo/i }, ['parking']),
  },
  {
    id: 'h-calendar-ann',
    held: true,
    kind: 'query-act',
    q: 'Text Ann what is in my calendar tomorrow',
    plan: [w('calendar'), w('message', { uses: true })],
    ok: (e) => has(e, 'message', { to: /ann/i, text: /dentist|9|ola/i }),
  },
  {
    id: 'h-weather-jo',
    held: true,
    kind: 'query-act',
    q: "Email Jo tomorrow's weather",
    plan: [w('weather'), w('email', { uses: true })],
    ok: (e) => has(e, 'email', { to: /jo/i, body: /rain|11/i }),
  },
  {
    id: 'h-clip-note',
    held: true,
    kind: 'query-act',
    q: 'Save what I copied in a note',
    plan: [w('clipboard'), w('note', { uses: true })],
    ok: (e) => has(e, 'note', { text: /thursday/i }),
  },
  {
    id: 'h-clip-sam',
    held: true,
    kind: 'query-act',
    q: 'Text Sam what is on my clipboard',
    plan: [w('clipboard'), w('message', { uses: true })],
    ok: (e) => has(e, 'message', { to: /sam/i, text: /thursday|room 4/i }),
  },
  {
    id: 'h-sign-note',
    held: true,
    kind: 'read-act',
    q: 'Write the address on this sign in a note',
    photo: sign,
    plan: [w('ask', { on: true }), w('note', { uses: true })],
    ok: (e) => has(e, 'note', { text: /wren/i }),
  },
  {
    id: 'h-card-email',
    held: true,
    kind: 'read-act',
    q: 'Email Dave the phone number on this business card',
    photo: {
      name: 'card2.jpg',
      desc: 'a business card: Priya Shah, phone 07700 900777, priya@shah.example',
    },
    plan: [w('ask', { on: true }), w('email', { uses: true })],
    ok: (e) => has(e, 'email', { to: DAVE, body: /900777/ }),
  },
  {
    id: 'h-poster-remind',
    held: true,
    kind: 'read-act',
    q: 'Remind me about the event on this poster the day before',
    photo: {
      name: 'poster2.jpg',
      desc: 'a poster: Book Sale, Sunday 22 March, 10am, Library Hall',
    },
    plan: [w('ask', { on: true }), w('reminder', { uses: true })],
    ok: (e) => has(e, 'reminder', { when: /21|mar/i }),
  },
  {
    id: 'h-menu-note',
    held: true,
    kind: 'read-act',
    q: 'Put the prices on this menu in a note',
    photo: { name: 'menu2.jpg', desc: 'a menu: soup 5.50, pasta 9.00, cake 4.25' },
    plan: [w('ask', { on: true }), w('note', { uses: true })],
    ok: (e) => has(e, 'note', { text: /9\.00|9\b/ }),
  },
  {
    id: 'h-forms-dates',
    held: true,
    kind: 'each',
    q: 'Add each of the dates on this notice to my calendar',
    photo: {
      name: 'notice.jpg',
      desc: 'a notice: Bin day moves to 5 April. Road closed 9 April. Street party 20 April.',
    },
    plan: [w('ask', { on: true }), w('event', { each: true })],
    ok: (e) => count(e, 'event') === 3,
  },
  {
    id: 'h-dry-text',
    held: true,
    kind: 'if',
    q: 'If it rains tomorrow, text Sam that we should meet indoors',
    plan: [w('weather'), w('message', { after: true })],
    ok: (e) => has(e, 'message', { to: /sam/i, text: /indoor|inside/i }),
  },
  {
    id: 'h-sunny-alarm',
    held: true,
    kind: 'if',
    q: 'If tomorrow is sunny set an alarm for 6',
    weather: 'Tomorrow: sunny and dry, 17 C.',
    plan: [w('weather'), w('alarm', { after: true })],
    ok: (e) => has(e, 'alarm', { time: /6/ }),
  },
  {
    id: 'h-timer-text',
    held: true,
    kind: 'twice',
    q: 'Start a 10 minute timer and text Ann I am on my way',
    plan: [w('timer'), w('message')],
    ok: (e) => has(e, 'timer') && has(e, 'message', { to: /ann/i }),
  },
  {
    id: 'h-hike-email',
    held: true,
    kind: 'find-send',
    q: 'Find the hiking pictures and email them to Dave',
    plan: [w(FIND), w('email', { attach: true })],
    ok: (e) => has(e, 'email', { to: DAVE }, ['hike_a', 'hike_b']),
  },
];
