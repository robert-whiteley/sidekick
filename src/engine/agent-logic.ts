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
  look: 'what the live camera sees now, not saved photos',
  scan: 'read a QR code or barcode with the camera',
  app_search: 'search inside an app or the web',
  weather: 'the weather forecast (gives text)',
  contact_number: "a contact's number or email (gives text)",
  note: 'write, read, search or change my notes (gives text)',
  texts: 'read my text messages (gives text)',
  calendar: 'what is in my calendar (gives text)',
  message: 'text someone (a draft I confirm)',
  email: 'email someone (a draft I confirm)',
  reminder: 'remind me at a time',
  event: 'add a calendar event',
  alarm: 'set an alarm',
  translate: 'translate text',
  save_as: 'make a file (PDF, spreadsheet, …)',
  file_action: 'share, rename or open the file just found',
  clipboard: 'the text I copied',
  screen_text: 'read the screenshot sent with the request',
  research: 'web research report',
  recap: 'summary of a time span or topic from memory',
  calculate: 'exact sums',
  convert: 'units and money',
  date: 'dates, weekdays, days between',
  navigate: 'directions',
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

/** Made up (not bench lines): a plan with a loop, one with a condition, one that is a single step. */
export const AGENT_EXAMPLES: [string, string[], 'photo'?][] = [
  [
    'Look for my photos of broken fences from this week and email Ola the sizes written on them',
    [
      '{"tool":"find_on_phone","do":"photos of broken fences from this week"}',
      '{"tool":"ask","each":1,"do":"What size is written on this? Reply NONE if there is no fence"}',
      '{"tool":"email","attach":2,"do":"Email Ola these fence photos and their sizes: {2}"}',
    ],
  ],
  [
    'If it is going to snow on Friday, put a reminder in for 7 to buy salt',
    [
      '{"tool":"weather","do":"What is the weather on Friday?"}',
      '{"tool":"reminder","after":1,"is":"it will snow","do":"Remind me at 7 on Friday to buy salt"}',
    ],
  ],
  [
    'Put every date on this flyer in my reminders',
    [
      '{"tool":"ask","on":0,"list":true,"do":"List each date on this flyer with what it is for, one per line"}',
      '{"tool":"reminder","each":1,"do":"Remind me on that date: {item}"}',
    ],
    'photo',
  ],
  [
    "Look up Ben's number and send it to Pat",
    [
      '{"tool":"contact_number","do":"What is Ben\'s number?"}',
      '{"tool":"message","do":"Text Pat: {1}"}',
    ],
  ],
  ['Remind me to call the bank at 3', ['1']],
];

export const AGENT_SYSTEM =
  'You plan what a phone assistant does for one request. Reply with the steps, one JSON object ' +
  'per line, in order, and nothing else. Use as few steps as possible, but every thing asked ' +
  'is a step. When the request is one step, reply only 1.\n' +
  '"tool" is one of the tools below. "do" is that step as a short request in my own words and ' +
  'language. Steps are numbered from 1. Where a step needs the words an earlier step gave, ' +
  'write that step\'s number in braces in its "do", like {1}. Other keys, only when needed: "each":N runs the step once for every ' +
  'photo, file or line step N gave. "attach":N sends the photos or files a find step gave with a ' +
  'message or email (never use it for words). "on":N shows an ask step the photos step N gave. ' +
  '"list":true makes each line of an ask reply an item. "after":N with "is":"…" runs the step ' +
  'only if step N shows that is true. Number 0 is the photo or file sent with the request. ' +
  'A line of tools the phone first guessed may help; it can be wrong.\n\n' +
  'Tools:\n' +
  planToolLines().join('\n') +
  '\n\n' +
  AGENT_EXAMPLES.map(([q, steps, sent]) => `${agentPrompt(q, sent)}\n${steps.join('\n')}`).join(
    '\n\n',
  );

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
  return steps.length >= 2 ? steps : null;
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
