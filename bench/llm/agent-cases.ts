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
  kind: 'find-send' | 'read-act' | 'query-act' | 'if' | 'each' | 'twice' | 'single';
  q: string;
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

export const AGENT_CASES: AgentCase[] = [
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
];
