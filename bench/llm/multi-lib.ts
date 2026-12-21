/**
 * Shared by the benches for several requests in one sentence (multi.ts and the designs it was
 * measured against: multi-sorter.ts, multi-shared.ts, multi-designs.ts): the argument step as
 * the app runs it, one part sorted and filled, and the scoring of a case.
 */
import { fillCall } from '@/engine/fill-call';
import { decideRequest } from '@/engine/decide';
import {
  catalogSystem,
  decidePrompt,
  DECIDE_TOOLS,
  decisionLabel,
  parseClassify,
} from '@/engine/decide-logic';
import {
  fillPrompt,
  parseFillReply,
  ROUTER_SYSTEM,
  toolByName,
  validateCall,
} from '@/engine/tools-logic';

import { CASES } from '../answers/cases';
import { DECIDE_CASES } from '../answers/decide-cases';
import { type MultiCase, type WantPart } from './multi-cases';
import { type Replay } from './replay';

export const NOW = new Date(2026, 10, 28, 10, 0);
/** The sorter's tools with no draft waiting and no photo, as decideRequest offers them. */
export const TOOLS = DECIDE_TOOLS.filter((t) => t.name !== 'draft' && t.name !== 'edit_photo');
export const SORTER = catalogSystem(TOOLS);
export type Prev = { q: string; a: string };
export type Got = { label: string; text?: string; args?: Record<string, unknown>; error?: string };
export type Ask = ReturnType<Replay['ask']>;

// --- Designs not kept, as prompts over the app's own ---

/**
 * The sorter replies with a word for each thing asked: the app's sorter now (the kept design
 * reads only whether a second word follows, then splits the request; decide-logic.ts).
 */
export const WORDS_SYSTEM = SORTER;

/** The sorter as it was before, with one word only. */
const PLAIN = SORTER.replace(
  ' If I ask for several separate things at once, reply with one word for each, in order, ' +
    'separated by commas.',
  '',
).replace(/\nRequest: Turn on the torch and call Mum\n[\s\S]*$/, '');

/** The sorter has a word for a request that holds several things. */
export const SEVERAL_SYSTEM =
  PLAIN.replace(
    'Or the phone tool that does',
    'several: I ask for more than one separate thing at once (two actions, or an action and a ' +
      'question).\nOr the phone tool that does',
  ) +
  '\nRequest: Turn on the torch and call Mum\nseveral' +
  '\nRequest: Email Jo that Max and I will come on Sunday\nemail' +
  "\nRequest: What's the capital of Peru, and start a 5 minute timer\nseveral";

export const isSeveral = (text: string) => /^\W*several\b/i.test(text.trim());

/** The words design's reply as labels. */
export const wordLabels = (reply: string) =>
  reply
    .split(/[,\n]/)
    .filter((w) => w.trim())
    .map((w) => decisionLabel(parseClassify(w, TOOLS)).replace('do:look_now', 'do:look'));

const LIST_MORE =
  ' If the request needs this tool more than once (for example two alarms), reply with a JSON ' +
  'array of such objects, one for each.';

// --- The steps ---

/**
 * The app's argument step (fill-call.ts, as tools.ts fillTool runs it): its retry, its merge of
 * the first reply's arguments and its repairs. The benches once kept a copy without the repairs,
 * so a fix to them never showed here (blind round 14 Dec, f-002 and f-016).
 */
export async function fill(
  ask: Ask,
  q: string,
  tool: string,
  prev?: Prev,
  now: Date = NOW,
  /** The list of things the chat dealt with lately, as the app gives it (referents-logic.ts). */
  recent?: string,
): Promise<Got> {
  const g = await fillCall(q, tool, {
    ask: (p, system, max) => ask(p, system, max),
    now,
    ...(prev ? { previous: prev } : {}),
    ...(recent ? { recent } : {}),
  }).catch(() => null);
  // Asking only whether it can: the help tool answers, as in the app.
  if (g?.tool === 'help' && tool !== 'help') return { label: 'do:help', text: q, args: {} };
  const error = !g || !g.tool ? 'unparsed' : g.tool === 'none' ? 'none' : g.error;
  // Nobody named for a tool with a sibling for that (ToolSpec.noTarget): the sibling acts, as in
  // the app.
  const acting = g?.tool && g.tool === toolByName(tool)?.noTarget ? g.tool : tool;
  return {
    label: `do:${acting}`,
    text: q,
    args: g?.args && Object.keys(g.args).length ? g.args : undefined,
    error: error || undefined,
  };
}

/** The argument step returning a list (not kept): one call or an array of them. */
export async function fillList(ask: Ask, q: string, tool: string): Promise<Got[]> {
  const spec = toolByName(tool)!;
  const reply = await ask(fillPrompt(q, NOW, spec) + LIST_MORE, ROUTER_SYSTEM, 220);
  const label = `do:${tool}`;
  const one = (o: unknown): Got => {
    const call = parseFillReply(JSON.stringify(o), tool);
    if (!call || call.tool === 'none') return { label, error: call ? 'none' : 'unparsed' };
    const v = validateCall(call, [spec]);
    return v.ok ? { label, args: v.args } : { label, error: v.error };
  };
  const array = /\[[\s\S]*\]/.exec(reply.replace(/```(?:json)?/g, ''))?.[0];
  try {
    const list: unknown = array ? JSON.parse(array) : null;
    if (Array.isArray(list) && list.length && list.every((x) => x && typeof x === 'object'))
      return list.map(one);
  } catch {
    // Not an array: read as one call below.
  }
  const call = parseFillReply(reply, tool);
  return [call ? one(call.args) : { label, error: 'unparsed' }];
}

/**
 * One part as the app would run it: sorted, then filled. [how] says what a later part gets of
 * the part before it: 'reply' the app's way (sorted alone, the part before given to the arguments), 'always'
 * the sorter and the arguments both, 'fill' only the arguments. [setCurrent] names the case for
 * the mocked askLlm behind decideRequest.
 */
export async function part(
  rp: Replay,
  id: string,
  text: string,
  prev: Prev | undefined,
  how: 'reply' | 'always' | 'fill',
  setCurrent: (id: string) => void,
): Promise<Got> {
  const ask = rp.ask(id);
  let label: string;
  let fillPrev = prev;
  if (how === 'reply' || !prev) {
    // As the app does (assistant.ts): a part is sorted alone, with no pass on whether it replies
    // to the part before (the split pass wrote it whole); the part before goes to its arguments.
    setCurrent(id);
    const r = await decideRequest(text, { part: true });
    label = decisionLabel(r.decision).replace('do:look_now', 'do:look');
  } else {
    const reply = await ask(decidePrompt(text, how === 'always' ? prev : undefined), SORTER, 5);
    label = decisionLabel(parseClassify(reply, TOOLS));
  }
  if (!label.startsWith('do:')) return { label, text };
  return fill(ask, text, label.slice(3), fillPrev);
}

// --- Scoring ---

export function partRight(w: WantPart, g: Got | undefined): boolean {
  if (!g || !w.want.split('|').includes(g.label)) return false;
  if (w.has && g.text !== undefined && !w.has.test(g.text)) return false;
  if (!g.label.startsWith('do:')) return true;
  if (g.error) return false;
  return Object.entries(w.args ?? {}).every(([k, x]) => {
    const v = g.args?.[k];
    return x instanceof RegExp ? x.test(typeof v === 'string' ? v : '') : v === x;
  });
}

export const counted = (c: MultiCase, got: Got[]) => got.length === c.parts.length;
export const right = (c: MultiCase, got: Got[]) =>
  counted(c, got) && c.parts.every((w, i) => partRight(w, got[i]));

export const shown = (got: Got[]) =>
  got.map((x) => `${x.label}${x.error ? ` !${x.error}` : ''} ${JSON.stringify(x.args ?? {})}`);

const RENAMED: Record<string, string> = { contact: 'contact_number' };
const COMPUTE = ['do:calculate', 'do:convert', 'do:date', 'do:time_in', 'answer'];
/** The 202 routing cases with their allowed labels (as bench/llm/decide.ts scores them). */
export const ROUTING: { id: string; q: string; want: string[]; several: boolean }[] = [
  ...CASES.map((c) => {
    const out = new Set<string>();
    for (const r of c.route.split('|')) {
      if (r === 'quick_answer') COMPUTE.forEach((x) => out.add(x));
      else if (r === 'recap') ['answer', 'do:recap'].forEach((x) => out.add(x));
      else if (r === 'none' || r === 'memory_search') out.add('answer');
      else out.add(`do:${RENAMED[r] ?? r}`);
    }
    if (c.lookup === 'lookup') out.add('lookup');
    return { id: c.id, q: c.q, want: [...out], several: c.cat === 'multi_step' };
  }),
  ...DECIDE_CASES.map((c) => ({ id: c.id, q: c.q, want: c.want.split('|'), several: false })),
];

export const median = (xs: number[]) =>
  [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] ?? 0;
