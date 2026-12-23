/**
 * Requests that take several steps where a step uses what an earlier one found ("find the photos
 * of the red valves from the last 3 days, read each serial and email them to Dave"): the model
 * writes a short plan of tool steps from the tool catalog (tools-logic.ts); code only holds the
 * plan's shape, the references between steps and the limits. No word or phrase rules choose a
 * tool, a loop or a condition: the model does, and it may say "1" for a request that is one step.
 *
 * A step is one JSON object on a line:
 *   {"tool":"find_on_phone","do":"photos of red valves from the last 3 days"}
 *   {"tool":"ask","each":1,"do":"What serial number is on this valve? Reply NONE if it is not one"}
 *   {"tool":"email","attach":2,"do":"Email Dave these valves and their serial numbers: {2}"}
 * `do` is a request in the person's own words (the same words a single request would have, so the
 * tool's argument step fills it as usual). `{N}` is the text step N gave; `each` runs the step once
 * per item (photo, file or line of text) step N gave; `attach` sends step N's photos and files with
 * a message or email (0: the one that came with the request); `on` shows the model step N's
 * photos for an "ask" step; `list` makes the reply's lines the step's items; `if` with `is` runs a
 * step only when step N's result makes a condition true.
 *
 * Pure. Run by agent-run.ts, written by agent.ts; measured in bench/llm/agent.ts and
 * docs/BENCH.md ("Compound tasks").
 */
import { DECIDE_TOOLS } from './decide-logic';
import { type ToolSpec, toolByName } from './tools-logic';

/** What a step handed on: its words, and the things it found (photos, files, lines of text). */
export type Item = {
  kind: 'photo' | 'file' | 'text';
  /** What it is or says: a line of text, a file's name, what a photo was read as. */
  text: string;
  /** A photo or file on the phone (a path the app's own search found, never one the model wrote). */
  path?: string;
  name?: string;
  mime?: string;
};

export type StepResult = { text: string; items: Item[] };

export type PlanStep = {
  tool: string;
  do: string;
  /** Run once for each item step [each] gave. */
  each?: number;
  /** Send the photos and files step [attach] gave (0: the one sent with the request). */
  attach?: number;
  /** An "ask" step looks at the photos step [on] gave (0: the one sent with the request). */
  on?: number;
  /** Each line of the reply is an item. */
  list?: boolean;
  /** Run only when step [after]'s result makes [is] true. */
  after?: number;
  is?: string;
};

/** Tools that take the photo sent with the request themselves: no plan is asked for them. */
export const PHOTO_TOOLS = new Set(['edit_photo', 'translate']);

/**
 * Tools whose result is photos or files (what each tool gives is a fact about the tool): a plan
 * that loops over or attaches what one of them found, and it found none, stops there. A step
 * of any other tool gave words, and a reference to it as photos is read as the words.
 */
export const ITEM_TOOLS = new Set(['find_on_phone', 'memory_search', 'last_photo']);

/** The step that is the model itself: reads photos or text and says what is in it. */
export const ASK_TOOL = 'ask';

/** A step that is one part of a request that held several things: run as a request of its own. */
export const PART_TOOL = 'request';

/** More steps than this are never run, and a step runs for at most this many items. */
export const MAX_STEPS = 6;
export const MAX_ITEMS = 6;
/** One request's loop is cut off after this long (checked between steps and items). */
export const MAX_MS = 4 * 60_000;
/** Tool calls in one run, items included. */
export const MAX_CALLS = 14;

/** A short description of each tool for the plan: the first part of its catalog line. */
const SHORT: Record<string, string> = {
  find_on_phone:
    'find photos or files already on the phone, in the gallery or folders (gives photos or files)',
  memory_search: 'what I saw, heard, noted or was told (gives text)',
  last_photo: 'the photo I just took or sent (gives a photo)',
  look: 'camera earlier',
  look_now: 'camera now',
  scan: 'read a QR code or barcode with the camera',
  app_search: 'search inside an app or the web, not prices: links',
  weather: 'the weather forecast (gives text)',
  contact_number: "a contact's number or email (gives text)",
  note: 'write, read, search or change my notes (gives text)',
  texts: 'read my text messages (gives text)',
  calendar: 'what is in my calendar (gives text)',
  // Its catalog line's first words name only the catch-up: "snooze every notification for an hour"
  // was planned as a timer of an hour (phone, 22 Dec).
  missed: 'notifications: read, clear, snooze',
  message: 'text someone (a draft I confirm)',
  email: 'email someone (a draft I confirm)',
  reminder: 'remind me at a time',
  event: 'add a calendar event',
  alarm: 'set an alarm',
  translate: 'translate text',
  save_as: 'make a file (PDF, spreadsheet, …)',
  file_action: 'share, rename or open the file just found',
  clipboard: 'the text I copied',
  screen_text: 'read my screen',
  research: 'web research report',
  recap: 'summary of a time span or topic from memory',
  calculate: 'exact sums',
  run_js: 'exact work that needs code (lists, big numbers, many dates)',
  convert: 'units and money',
  date: 'dates, weekdays, days between',
  navigate: 'start live directions to one place',
  trip: 'links for one leg, used once per leg: flights, train, drive, walk (gives links)',
  links:
    'links for a table, hotel, tickets, shopping prices, trade, takeaway, parking, charging, recipe, film (gives links)',
  call: 'phone someone',
};

/** The first clause of a catalog line: before a bracket, colon, semicolon or "e.g.", whole words. */
const clause = (desc: string) => {
  const c = desc.split(/ \(|:|;| e\.g\.|, not /)[0].trim();
  return c.length <= 56 ? c : c.slice(0, 56).replace(/[ ,]+\S*$/, '');
};

/**
 * Left out of the plan: tools that change Sidekick or the camera itself, or only talk about it.
 * A request that needs one of them is a step of its own for the single-request path, and a plan
 * that names one is not a plan (the independent parts of multi.ts take it).
 */
export const NOT_PLANNED = new Set([
  'card',
  'draft',
  'edit_photo',
  'lens_search',
  'name_voice',
  'interpreter',
  'help',
  'feedback',
  'new_chat',
  'repeat',
  'reading',
  'play_recording',
  'speech_speed',
  'listening',
  'camera_setting',
  'app_setting',
  'name_place',
  'find_phone',
  'list_watches',
  'stop_watching',
  'watch',
  'activity',
  'camera_app',
  'change_contact',
  'delete_contact',
  'delete_event',
  'move_event',
]);

/** Every tool a plan may name: the sorter's, memory search, and the model itself. */
export const PLAN_TOOLS: ToolSpec[] = [
  ...DECIDE_TOOLS.filter((t) => !NOT_PLANNED.has(t.name)),
  ...(toolByName('memory_search') ? [toolByName('memory_search')!] : []),
];

/** A short description of each tool for the plan: the first part of its catalog line. */
export function planToolLines(tools: ToolSpec[] = PLAN_TOOLS): string[] {
  return [
    `${ASK_TOOL}: you read the photos or text given and say what they show or say, or work something out (gives text)`,
    ...tools.map((t) => `${t.name}: ${SHORT[t.name] ?? clause(t.desc)}`),
  ];
}

type Example = {
  q: string;
  steps: string[];
  /** What each step gave, as the next step's prompt shows it. */
  obs: string[];
  sent?: 'photo';
  tools: string[];
};
const ex = (q: string, steps: string[], sent?: 'photo'): Example => ({
  q,
  steps,
  obs: [],
  sent,
  tools: steps.flatMap((l) => /"tool":"(\w+)"/.exec(l)?.[1] ?? []),
});

/**
 * Made up (none is a bench line): worked plans for the kinds of chain there are. A few go in the
 * prompt, picked for the request ([pickExamples]), so the prompt holds the ones that help and
 * the library can grow without the prompt doing so.
 */
const LIBRARY: Example[] = [
  ex('Look for my photos of broken fences from this week and email Ola the sizes written on them', [
    '{"tool":"find_on_phone","do":"photos of broken fences from this week"}',
    '{"tool":"ask","each":1,"do":"What size is written on this? Reply NONE if there is no fence"}',
    '{"tool":"email","attach":2,"do":"Email Ola these fence photos and their sizes: {2}"}',
  ]),
  ex('If it is going to snow on Friday, put a reminder in for 7 to buy salt', [
    '{"tool":"weather","do":"What is the weather on Friday?"}',
    '{"tool":"reminder","after":1,"is":"it will snow","do":"Remind me at 7 on Friday to buy salt"}',
  ]),
  ex(
    'Put every date on this flyer in my reminders',
    [
      '{"tool":"ask","on":0,"list":true,"do":"List each date on this flyer with what it is for, one per line"}',
      '{"tool":"reminder","each":1,"do":"Remind me on that date: {item}"}',
    ],
    'photo',
  ),
  ex("Look up Ben's number and send it to Pat", [
    '{"tool":"contact_number","do":"What is Ben\'s number?"}',
    '{"tool":"message","do":"Text Pat: {1}"}',
  ]),
  ex('Tell Mum what is in my calendar on Monday', [
    '{"tool":"calendar","do":"What is in my calendar on Monday?"}',
    '{"tool":"message","do":"Text Mum: {1}"}',
  ]),
  ex(
    'Read the label on this jar and add the weight to my shopping note',
    [
      '{"tool":"ask","on":0,"do":"What weight is written on this label?"}',
      '{"tool":"note","do":"Add to my shopping note: {1}"}',
    ],
    'photo',
  ),
  ex(
    'Look at this timetable and put the first train in my calendar',
    [
      '{"tool":"ask","on":0,"do":"What is the first train on this timetable, with its time?"}',
      '{"tool":"event","do":"Add to my calendar: {1}"}',
    ],
    'photo',
  ),
  ex('Find the picture of the garage door and send it to Kim', [
    '{"tool":"find_on_phone","do":"picture of the garage door"}',
    '{"tool":"message","attach":1,"do":"Text Kim the garage door picture"}',
  ]),
  ex('Go through my photos from Monday and tell me which have cars in them', [
    '{"tool":"find_on_phone","do":"photos from Monday"}',
    '{"tool":"ask","each":1,"do":"Is there a car in this photo? Reply NONE if not"}',
  ]),
  ex('Convert 30 pounds to yen and tell Rae', [
    '{"tool":"convert","do":"Convert 30 pounds to yen"}',
    '{"tool":"message","do":"Text Rae: {1}"}',
  ]),
  ex('Copy what I copied into a note and text Pip it is saved', [
    '{"tool":"clipboard","do":"What did I copy?"}',
    '{"tool":"note","do":"Write this in a note: {1}"}',
    '{"tool":"message","do":"Text Pip that it is saved"}',
  ]),
  ex('If tomorrow is windy, text Kim to move the picnic', [
    '{"tool":"weather","do":"What is the weather tomorrow?"}',
    '{"tool":"message","after":1,"is":"it will be windy","do":"Text Kim to move the picnic"}',
  ]),
  ex('Add milk to my to-do list and email Tom that I did', [
    '{"tool":"todo_list","do":"Add milk to my to-do list"}',
    '{"tool":"email","do":"Email Tom that I added milk to my to-do list"}',
  ]),
  ex('Remind me to call the bank at 3', ['1']),
  ex('What is the quickest way to get to the Porto Christmas lights from here today', [
    '{"tool":"trip","do":"Drive from here to the nearest airport"}',
    '{"tool":"trip","do":"Flights today to Porto"}',
    '{"tool":"trip","do":"Public transport from Porto Airport to the Porto Christmas lights"}',
  ]),
  ex(
    'Drop the car at the garage, then collect Mia from the school, then get to Gatwick for a nine o clock flight',
    [
      '{"tool":"trip","do":"Drive to the garage"}',
      '{"tool":"trip","do":"Walk from the garage to the school"}',
      '{"tool":"trip","do":"Public transport from the school to Gatwick"}',
    ],
  ),
  // Several kinds of errand in one request: one links step for each kind, in the order asked.
  ex('Find me a hotel in Seville for Saturday night, a tapas place nearby, and flamenco tickets', [
    '{"tool":"links","do":"A hotel in Seville for Saturday night"}',
    '{"tool":"links","do":"A tapas restaurant in Seville"}',
    '{"tool":"links","do":"Tickets for a flamenco show in Seville"}',
  ]),
];

const OBSERVED: string[][] = [
  [
    '3 photos (fence1.jpg, fence2.jpg, fence3.jpg)',
    '"fence1.jpg: 2 m\\nfence3.jpg: 3 m"',
    '"Draft ready"',
  ],
  ['"Friday: snow, -1 C"', '"Reminder drafted"'],
  ['"3 May: rent due\\n9 May: tax"', '"2 reminders drafted"'],
  ['"Ben Ray: 07700 900555"', '"Draft ready"'],
  ['"Monday: dentist 9:00, lunch 12:30"', '"Draft ready"'],
  ['"500 g"', '"Added"'],
  ['"07:42 to Leeds"', '"Event drafted"'],
  ['1 photo (garage.jpg)', '"Draft ready"'],
  ['4 photos (mon1.jpg, mon2.jpg, mon3.jpg, mon4.jpg)', '"mon2.jpg: yes, a red car"'],
  ['"30 GBP is about 5700 JPY"', '"Draft ready"'],
  ['"Buy oat milk"', '"Saved"', '"Draft ready"'],
  ['"Tomorrow: windy, 12 C"', '"Draft ready"'],
  ['"Added"', '"Draft ready"'],
  ['"Reminder set"'],
  ['"Drive: link ready"', '"Flights: links ready"', '"Public transport: link ready"'],
  ['"Drive: link ready"', '"Walk: link ready"', '"Public transport: link ready"'],
  [
    '"Hotels in Seville: links ready"',
    '"Restaurants in Seville: links ready"',
    '"Events: links ready"',
  ],
];

export const AGENT_LIBRARY: Example[] = LIBRARY.map((e, i) => ({ ...e, obs: OBSERVED[i] }));

const STOP_WORDS = new Set(
  'the and for with that this from what then them they their have has are was were will not '.split(
    ' ',
  ),
);
const wordsOf = (t: string) =>
  new Set((t.toLowerCase().match(/[a-z]{3,}/g) ?? []).filter((w) => !STOP_WORDS.has(w)));

/**
 * The [k] library plans nearest the request: words they share, the tools the phone first guessed,
 * and a photo where one came. Ties keep the library's order. Not a rule on any phrase: it only
 * picks which worked plans the model sees.
 */
export function pickExamples(
  question: string,
  sent: 'photo' | 'file' | null,
  guess: string[] = [],
  k = 3,
): Example[] {
  const q = wordsOf(question);
  const score = (e: Example) => {
    let n = 0;
    for (const w of wordsOf(e.q)) if (q.has(w)) n++;
    for (const t of new Set(e.tools)) if (guess.includes(t)) n += 2;
    if (!!e.sent === !!sent) n += 1;
    if (e.sent && sent) n += 2;
    return n;
  };
  return AGENT_LIBRARY.map((e, i) => ({ e, i, s: score(e) }))
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .slice(0, k)
    .map((x) => x.e)
    .reverse();
}

/**
 * A worked example as the step-by-step prompt shows it: each step with what it gave, then DONE.
 * (The example of one request has one step, then DONE.)
 */
const traced = (e: Example) => {
  const steps =
    e.steps[0] === '1' ? [`{"tool":"reminder","do":"Remind me to call the bank at 3"}`] : e.steps;
  return `${agentPrompt(e.q, e.sent ?? null)}\n${[
    ...steps.map((st, i) => `Step ${i + 1}: ${st} -> ${e.obs[i] ?? 'done'}`),
    `Step ${steps.length + 1}: DONE`,
  ].join('\n')}`;
};

const shown = (e: Example) => `${agentPrompt(e.q, e.sent ?? null)}\n${e.steps.join('\n')}`;

export const AGENT_SYSTEM =
  'You plan what a phone assistant does for one request. Reply with the steps, one JSON object ' +
  'per line, in order, and nothing else. Use as few steps as possible: one per thing asked, ' +
  'never more. When the request is one step, reply only 1.\n' +
  '"tool" is one of the tools below. "do" is that step as a short request in my own words and ' +
  'language. Steps are numbered from 1. Where a step needs the words an earlier step gave, ' +
  'write that step\'s number in braces in its "do", like {1}. Other keys, only when needed: "each":N runs the step once for every ' +
  'photo, file or line step N gave. "attach":N sends the photos or files a find step gave with a ' +
  'message or email (never use it for words). "on":N shows an ask step the photos step N gave. ' +
  '"list":true makes each line of an ask reply an item. "after":N with "is":"…" runs the step ' +
  'only if step N shows that is true. Number 0 is the photo or file sent with the request. ' +
  'A line of tools the phone first guessed may help; it can be wrong. When "Step N:" ' +
  'lines follow the request, they are the steps done and what each gave: reply with only the ' +
  'next step, or DONE when everything asked is done.\n\n' +
  'Tools:\n' +
  planToolLines().join('\n');

/** The request as the plan pass reads it; [photo] when one came with it. */
export function agentPrompt(
  question: string,
  sent: 'photo' | 'file' | null = null,
  guess: string[] = [],
): string {
  return `${sent ? `(A ${sent} came with the request: number 0.)\n` : ''}${
    guess.length ? `(The phone first guessed these tools: ${guess.join(', ')}.)\n` : ''
  }Request: ${question}`;
}

/**
 * One step at a time (what was done so far goes to the model for each next step) rather than the
 * whole plan at once: docs/BENCH.md, "Compound tasks".
 */
export const AGENT_STEPWISE = true;

/** What a step did, as the next step's prompt reads it. */
export type Done = { step: PlanStep; text: string; items: Item[]; state?: string };

const stepJson = (st: PlanStep) =>
  JSON.stringify({
    tool: st.tool,
    ...(st.each !== undefined ? { each: st.each } : {}),
    ...(st.attach !== undefined ? { attach: st.attach } : {}),
    ...(st.on !== undefined ? { on: st.on } : {}),
    ...(st.list ? { list: true } : {}),
    ...(st.after !== undefined ? { after: st.after, is: st.is } : {}),
    do: st.do,
  });

/**
 * A step that gave links (trip, links) is seen as its title and "links ready": the addresses ate
 * the line, so the next step saw one leg's long links and nothing of what was still to do (bench:
 * the loop stopped after the first leg of a journey).
 */
export function linksSaid(text: string): string {
  if (!/\]\(https?:\/\//.test(text)) return text;
  const title = /^\*\*([^*]+?):?\*\*/.exec(text)?.[1]?.trim();
  return title ? `${title}: links ready` : 'links ready';
}

/** One line of what a step gave: its words (cut short) and how many photos or files. */
export function observed(d: Done): string {
  const kept = d.items.filter((i) => i.kind !== 'text');
  const names = kept
    .slice(0, 4)
    .map((i) => i.name)
    .filter(Boolean)
    .join(', ');
  const text = linksSaid(d.text.replace(/\s+/g, ' ').trim()).slice(0, 160);
  if (d.state && d.state !== 'done' && d.state !== 'waiting') return d.state;
  return (
    [
      text ? JSON.stringify(text) : '',
      kept.length
        ? `${kept.length} ${kept[0].kind}${kept.length > 1 ? 's' : ''}${names ? ` (${names})` : ''}`
        : '',
    ]
      .filter(Boolean)
      .join(', ') || 'nothing'
  );
}

/**
 * What the planner is asked: a few worked plans picked for the request, then the request, and,
 * one step at a time, what the steps done so far gave. [done] undefined asks for the whole plan.
 */
export function planPrompt(
  question: string,
  sent: 'photo' | 'file' | null,
  guess: string[] = [],
  done?: Done[],
): string {
  const asked = agentPrompt(question, sent, guess);
  // Three worked traces every turn: one after the first turn was no faster on the bench (32 s
  // against 33 s) and worse on the conditions.
  const examples = pickExamples(question, sent, guess, 3);
  if (!done) return `${examples.map(shown).join('\n\n')}\n\n${asked}`;
  // One step at a time: the same trace the examples show, left open at the next step.
  return `${examples.map(traced).join('\n\n')}\n\n${asked}\n${[
    ...done.map((d, i) => `Step ${i + 1}: ${stepJson(d.step)} -> ${observed(d)}`),
    `Step ${done.length + 1}:`,
  ].join('\n')}`;
}

/** What the next-step reply holds: a step, DONE, or something that is neither. */
export type Next = { kind: 'step'; step: PlanStep } | { kind: 'done' } | { kind: 'bad' };

export function parseNext(text: string, soFar: PlanStep[], sent = false): Next {
  if (/^\W*(done|1)\W*$/i.test(text.trim())) return { kind: 'done' };
  const lines = [...soFar.map(stepJson), text].join('\n');
  const steps = parseSteps(lines, undefined, sent);
  if (!steps) return { kind: 'bad' };
  // The same step again (the model repeating itself) is the end.
  if (steps.length <= soFar.length) return { kind: 'done' };
  if (steps.length > MAX_STEPS) return { kind: 'done' };
  // A step that was already done, written again after another one (the model going round the
  // request a second time: "mute, alarm, mute, alarm"; bench/llm/multi-steps.ts, 15 Dec) is the
  // end too: nothing asked is done twice. A step with its own item or condition is not a repeat.
  const next = steps[soFar.length];
  const key = (st: PlanStep) => `${st.tool}\n${st.do.trim().toLowerCase()}`;
  if (next.each === undefined && soFar.some((st) => key(st) === key(next))) return { kind: 'done' };
  return { kind: 'step', step: next };
}

/**
 * Tools whose result is only that something was done or started (a fact about each tool, like
 * [ITEM_TOOLS]): an alarm set, a message drafted, a setting changed. No later part of a request
 * can use what one of them gave, so parts after it never wait on it.
 */
export const STATUS_TOOLS = new Set([
  'alarm',
  'timer',
  'reminder',
  'event',
  'message',
  'email',
  'call',
  'call_back',
  'reply_message',
  'navigate',
  'ride',
  'play',
  'media',
  'open_app',
  'run_automation',
  'phone_setting',
  'smart_home',
  'add_contact',
  'routine',
]);

/**
 * Whether the parts the sorter named ("timer, message, answer") may use each other's results, so
 * the plan is asked for (one model pass a step, each given what the steps before it gave): some
 * part before the last one named is a tool that gives something (a lookup, the weather, a
 * contact's number, a calculation), or a word that is no tool (an answer). When every part before
 * the last only does something ([STATUS_TOOLS], or a tool no plan names: [NOT_PLANNED]), none can
 * feed another, and the request's parts
 * are written out in one pass (multi.ts): the plan, asked for such requests, lost parts, did one
 * twice and sent questions to the research tool (bench/llm/multi-steps.ts, 15 Dec; docs/BENCH.md).
 * The sorter's reply is cut after a few tokens, so its last word may be cut short: it is never
 * one that another part waits on as far as the reply shows.
 */
export function partsMayChain(sorterReply: string): boolean {
  const words = sorterReply
    .split(/[,\n]/)
    .map((w) => w.trim().toLowerCase())
    .filter(Boolean);
  if (words.length < 2) return true;
  // A tool no plan may name (it changes Sidekick or the camera itself) gives nothing either.
  return words.slice(0, -1).some((w) => !STATUS_TOOLS.has(w) && !NOT_PLANNED.has(w));
}

/** The tools the sorter named for a request that holds several ("weather, reminder"). */
export function guessedTools(sorterReply: string): string[] {
  const known = PLAN_TOOLS.map((t) => t.name);
  return sorterReply
    .split(/[,\n]/)
    .map((w) => w.trim())
    .filter((w) => known.includes(w))
    .slice(0, MAX_STEPS);
}

/** Room for six short steps. */
export const AGENT_MAX_TOKENS = 330;

const int = (v: unknown, max: number): number | undefined =>
  typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max ? v : undefined;

/**
 * The steps the reply holds, one per line, whatever fences or numbering surround them. A line
 * of the form "tool: request" (a plan written as a list) is read as a step with no keys.
 */
function objects(text: string, known: string[]): unknown[] {
  const out: unknown[] = [];
  for (const line of text.replace(/```[a-z]*/g, '').split('\n')) {
    const at = line.indexOf('{');
    const end = line.lastIndexOf('}');
    if (at >= 0 && end > at) {
      try {
        out.push(JSON.parse(line.slice(at, end + 1)));
        continue;
      } catch {
        // Not JSON: it may still be a "tool: request" line.
      }
    }
    const m = /^\s*(?:\d+[.)]\s*)?([a-z_]+)\s*:\s*(\S.*)$/.exec(line);
    if (m && known.includes(m[1])) out.push({ tool: m[1], do: m[2].trim() });
  }
  return out;
}

/** A step written twice in a row (the model repeating a line) is one; later numbers close up. */
function dropRepeats(list: unknown[]): unknown[] {
  const out: Record<string, unknown>[] = [];
  const at: number[] = []; // original number (1-based) -> number kept
  for (const raw of list) {
    const o = raw as Record<string, unknown>;
    const last = out[out.length - 1];
    const same = (x: Record<string, unknown>, y: Record<string, unknown>) =>
      JSON.stringify(x) === JSON.stringify(y) ||
      // Another asking of the same photos (the model writing the question twice): one step.
      (x.tool === 'ask' &&
        y.tool === 'ask' &&
        x.each !== undefined &&
        x.each === y.each &&
        x.on === y.on);
    if (last && o && same(o, last)) {
      at.push(out.length);
      continue;
    }
    at.push(out.push(o));
  }
  const renumber = (v: unknown) =>
    typeof v === 'number' && v >= 1 && v <= at.length ? at[v - 1] : v;
  return out.map((o) =>
    o && typeof o === 'object'
      ? {
          ...o,
          each: renumber(o.each),
          attach: renumber(o.attach),
          on: renumber(o.on),
          after: renumber(o.after),
          do:
            typeof o.do === 'string'
              ? o.do.replace(/\{(\d+)\}/g, (_m, d: string) => `{${renumber(Number(d))}}`)
              : o.do,
        }
      : o,
  );
}

/**
 * The plan the reply holds: null when it is one step or none (the request runs as one request),
 * or the steps checked against the catalog and each other. A step that names no tool, refers to
 * a later step, or loops over the model's own text without a list is dropped with the steps that
 * depend on it; the plan is cut at [MAX_STEPS].
 */
export function parsePlan(
  text: string,
  known: string[] = [ASK_TOOL, ...PLAN_TOOLS.map((t) => t.name)],
  sent = false,
): PlanStep[] | null {
  const steps = parseSteps(text, known, sent);
  return steps && steps.length >= 2 ? steps : null;
}

/** The steps the reply holds (one or more), or null when one of them is not a step. */
export function parseSteps(
  text: string,
  known: string[] = [ASK_TOOL, ...PLAN_TOOLS.map((t) => t.name)],
  sent = false,
): PlanStep[] | null {
  const steps: PlanStep[] = [];
  for (const raw of dropRepeats(objects(text, known)).slice(0, MAX_STEPS)) {
    const o = raw as Record<string, unknown>;
    if (!o || typeof o !== 'object') continue;
    const tool = typeof o.tool === 'string' ? o.tool.trim() : '';
    const doing = typeof o.do === 'string' ? o.do.trim() : '';
    if (!known.includes(tool) || !doing) return null;
    const n = steps.length; // earlier steps are 1..n
    const ref = (v: unknown) => {
      const r = int(v, n);
      return r === 0 && !sent ? undefined : r;
    };
    const bad = (v: unknown) => v !== undefined && ref(v) === undefined;
    if (bad(o.each) || bad(o.attach) || bad(o.on) || bad(o.after)) return null;
    // {N} must name an earlier step.
    for (const m of doing.matchAll(/\{(\d+)\}/g))
      if (Number(m[1]) < 1 || Number(m[1]) > n) return null;
    const step: PlanStep = { tool, do: doing };
    if (o.each !== undefined && Number(o.each) > 0) step.each = ref(o.each);
    if (o.attach !== undefined) step.attach = ref(o.attach);
    if (o.on !== undefined) step.on = ref(o.on);
    if (o.list === true) step.list = true;
    if (o.after !== undefined && typeof o.is === 'string' && o.is.trim()) {
      step.after = ref(o.after);
      step.is = o.is.trim().slice(0, 120);
    }
    steps.push(step);
  }
  // "For each" over an ask step that reads one photo or text is over its lines: the step says so
  // whether or not the model wrote "list" (a loop over nothing else could not run).
  for (const st of steps) {
    const src = st.each !== undefined ? steps[st.each - 1] : undefined;
    if (src && src.tool === ASK_TOOL && src.each === undefined) src.list = true;
  }
  return steps;
}

/** The step's request with each {N} replaced by step N's text and {item} by the item's text. */
export function fillRequest(
  step: PlanStep,
  results: (StepResult | undefined)[],
  item?: Item,
): string {
  return step.do
    .replace(/\{(\d+)\}/g, (_m, d: string) => results[Number(d)]?.text.trim() ?? '')
    .replace(/\{item\}/g, item?.text ?? '');
}

/**
 * What each step over [items] asks for one of them: the step's request with the item's own
 * text after it, when the item is a line of text (a photo is shown, not described).
 */
export function itemRequest(
  step: PlanStep,
  results: (StepResult | undefined)[],
  item: Item,
): string {
  const base = fillRequest(step, results, item);
  return item.kind === 'text' && !/\{item\}/.test(step.do) ? `${base}\n${item.text}` : base;
}

/** The lines of a "list" step's reply as items: no marks, no blanks, at most [MAX_ITEMS]. */
export function linesAsItems(text: string): Item[] {
  return text
    .split('\n')
    .map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').trim())
    .filter((l) => l && !/^none\.?$/i.test(l))
    .slice(0, MAX_ITEMS)
    .map((l) => ({ kind: 'text' as const, text: l }));
}

/** An "ask" reply that says the item does not fit (the plan asked for NONE then). */
export const isNone = (text: string) => /^\W*none\b/i.test(text.trim());

export const JUDGE_SYSTEM =
  'You answer one question about a result with only yes or no. Reply yes or no.';
export const judgePrompt = (result: string, condition: string) =>
  `Result: ${JSON.stringify(result.slice(0, 600))}\nIs this true: ${condition}?`;
export const isYes = (reply: string) => /^\W*yes\b/i.test(reply.trim());

/** What a step that could not run says. */
export const MISSING_LINE = (step: PlanStep) =>
  `I found nothing for “${step.do.replace(/\{\d+\}/g, '…').slice(0, 80)}”, so I stopped there.`;

/** The tools whose several parts the sorter names with one word: errands that end in links. */
export const ERRAND_TOOLS = new Set(['links', 'trip']);

/** Words that begin a part of a request: what is asked of the assistant ("find", "book", ...). */
const ASKS =
  /^(?:please\s+)?(?:also\s+)?(?:(?:i\s+)?(?:need|want|have|got|must|would like|'d like)\s+to\s+|first\s+)?(?:drop|find|book|get|compare|show|buy|order|check|plan|tell|look|search|reserve|send|text|call|collect|post|pick|drive|park|charge|stream|watch|make|set|add|remind|navigate|take|work|give|list|arrange|sort|organi[sz]e|grab|fetch|ring|email|message|write|schedule|cancel|pay|print|download|share|open|play)\b/i;

/**
 * How many things a request asks for, counted by the code from its words: the pieces between
 * "and", "then", "afterwards", commas and colons that each begin with something to do ("Book a
 * table ... and find where to stream Dune" is two). A floor under the sorter's own count, which
 * names one word for two parts when both are the same kind of thing (two links searches).
 */
export function requestParts(question: string): number {
  const pieces = question
    .split(/\s*(?:[,;:]|\band then\b|\bthen\b|\bafterwards?\b|\band\b)\s+/i)
    .map((p) => p.trim())
    .filter(Boolean);
  const n = pieces.filter((p) => ASKS.test(p)).length;
  return Math.min(n, MAX_STEPS);
}

const LOCATIVE = /\b(?:near|in|at|around|close to|by)\s+\S.*$/i;

/**
 * One errand step that holds several things of the same kind ("find charging points and parking
 * near the Roman Baths in Bath": the links tool takes one kind a call) as the things themselves,
 * each its own request. A place said once is shared with the parts that name none. Never split
 * by this alone: the caller knows the request has more parts than the plan has steps. One
 * element when the words hold a single thing (a part of one word, such as "salt and pepper").
 */
export function splitErrand(text: string): string[] {
  const parts = text
    .split(/\s*(?:,\s*(?:and\s+)?|\band\b|\bthen\b)\s+/i)
    .map((p) => p.trim().replace(/[.!?]+$/, ''))
    .filter(Boolean);
  if (parts.length < 2 || parts.length > MAX_STEPS || parts.some((p) => p.split(/\s+/).length < 2))
    return [text];
  const places = parts.map((p) => LOCATIVE.exec(p)?.[0]);
  const named = places.filter((x): x is string => !!x);
  // A place named once goes to the parts without one; two different places stay as said.
  if (named.length !== 1) return parts;
  return parts.map((p, i) => (places[i] ? p : `${p} ${named[0]}`));
}
