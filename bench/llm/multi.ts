/**
 * Several requests in one sentence (bench/llm/multi-cases.ts): compound requests of two and three
 * parts, a tool with a question, a second part that refers to the first, single requests that
 * only contain "and", and both kinds in Spanish and Japanese. A case is right when the request
 * is read as the right number of parts, in order, and every part is sorted to an allowed choice
 * and its arguments are filled right; a single request must stay single.
 *
 * The designs, all on the app's prompts and parsers:
 *   split     the app's: a short pass says "1" or writes each part as its own request
 *             (src/engine/multi.ts), then the sorter and the argument step run for each part. A
 *             later part gets the part before it as the earlier exchange, in three ways: the
 *             reply pass decides (reply), always (always), or only for its arguments (fill).
 *   words     the sorter replies with a word for each thing; each tool's arguments are filled
 *             from the whole request.
 *   several   the sorter replies "several" for a compound request, and only then is it split:
 *             scored as that gate with the split design's parts, and the sorter with that line
 *             is run on the 202 routing cases to see what it costs single requests.
 *   list      the sorter picks one tool as today and the argument step may return a list.
 */
import { CHARS_PER_TOKEN } from '@/engine/conversation';
import { decideRequest } from '@/engine/decide';
import {
  catalogSystem,
  decidePrompt,
  DECIDE_TOOLS,
  decisionLabel,
  parseClassify,
} from '@/engine/decide-logic';
import { askLlm } from '@/engine/llm';
import { splitRequest } from '@/engine/multi';
import { SPLIT_SYSTEM, splitPrompt } from '@/engine/multi-logic';
import {
  fillPrompt,
  fillRetryPrompt,
  parseFillReply,
  ROUTER_SYSTEM,
  TO_USER,
  toolByName,
  validateCall,
} from '@/engine/tools-logic';

import { CASES } from '../answers/cases';
import { DECIDE_CASES } from '../answers/decide-cases';
import { MULTI_CASES, type MultiCase, type WantPart } from './multi-cases';
import { frac, Replay } from './replay';

jest.mock('@/engine/llm', () => ({ askLlm: jest.fn() }));

const NOW = new Date(2026, 10, 28, 10, 0);
const TOOLS = DECIDE_TOOLS.filter((t) => t.name !== 'draft' && t.name !== 'edit_photo');
const SORTER = catalogSystem(TOOLS);
type Prev = { q: string; a: string };
type Got = { label: string; text?: string; args?: Record<string, unknown>; error?: string };
type Ask = ReturnType<Replay['ask']>;

// --- The designs not kept, as prompts over the app's own ---

const WORDS_SYSTEM =
  SORTER.replace(
    'Reply with one word only.',
    'Reply with one word only. If I ask for several separate things at once, reply with one ' +
      'word for each, in order, separated by commas.',
  ) +
  '\nRequest: Turn on the torch and call Mum\nphone_setting, call' +
  "\nRequest: What's the capital of Peru, and start a 5 minute timer\nanswer, timer" +
  '\nRequest: Email Jo that Max and I will come on Sunday\nemail';

const SEVERAL_SYSTEM =
  SORTER.replace(
    'Or the phone tool that does',
    'several: I ask for more than one separate thing at once (two actions, or an action and a ' +
      'question).\nOr the phone tool that does',
  ) +
  '\nRequest: Turn on the torch and call Mum\nseveral' +
  '\nRequest: Email Jo that Max and I will come on Sunday\nemail' +
  "\nRequest: What's the capital of Peru, and start a 5 minute timer\nseveral";

const LIST_MORE =
  ' If the request needs this tool more than once (for example two alarms), reply with a JSON ' +
  'array of such objects, one for each.';

const isSeveral = (text: string) => /^\W*several\b/i.test(text.trim());

// --- The steps ---

/** fillTool's steps (src/engine/tools.ts can't load under jest; see fill.ts). */
async function fill(ask: Ask, q: string, tool: string, prev?: Prev): Promise<Got> {
  const spec = toolByName(tool)!;
  const tryOnce = async (prompt: string) => {
    const reply = await ask(prompt, ROUTER_SYSTEM, 140);
    const call = parseFillReply(reply, tool);
    if (!call) return { error: 'unparsed' };
    if (call.tool === 'none') return { error: 'none' };
    const v = validateCall(call, [spec]);
    return v.ok ? { error: '', args: v.args } : { error: v.error };
  };
  let r: { error: string; args?: Record<string, unknown> } = await tryOnce(
    fillPrompt(q, NOW, spec, prev),
  );
  if (r.error && r.error !== 'none' && r.error !== TO_USER)
    r = await tryOnce(fillRetryPrompt(q, NOW, spec, r.error, prev));
  return { label: `do:${tool}`, text: q, args: r.args, error: r.error || undefined };
}

/** The argument step returning a list (not kept): one call or an array of them. */
async function fillList(ask: Ask, q: string, tool: string): Promise<Got[]> {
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

let current = '';

/** One part as the app would run it: sorted (after the reply pass when [how] says), then filled. */
async function part(
  rp: Replay,
  id: string,
  text: string,
  prev: Prev | undefined,
  how: 'reply' | 'always' | 'fill',
): Promise<Got> {
  const ask = rp.ask(id);
  let label: string;
  let fillPrev = prev;
  if (how === 'reply' || !prev) {
    current = id;
    const r = await decideRequest(text, prev ? { previous: prev } : {});
    label = decisionLabel(r.decision);
    fillPrev = r.decision.kind === 'do' ? r.decision.previous : undefined;
  } else {
    const reply = await ask(decidePrompt(text, how === 'always' ? prev : undefined), SORTER, 5);
    label = decisionLabel(parseClassify(reply, TOOLS));
  }
  if (!label.startsWith('do:')) return { label, text };
  return fill(ask, text, label.slice(3), fillPrev);
}

// --- Scoring ---

function partRight(w: WantPart, g: Got | undefined): boolean {
  if (!g || !w.want.split('|').includes(g.label)) return false;
  if (w.has && g.text !== undefined && !w.has.test(g.text)) return false;
  if (!g.label.startsWith('do:')) return true;
  if (g.error) return false;
  return Object.entries(w.args ?? {}).every(([k, x]) => {
    const v = g.args?.[k];
    return x instanceof RegExp ? x.test(typeof v === 'string' ? v : '') : v === x;
  });
}

const counted = (c: MultiCase, got: Got[]) => got.length === c.parts.length;
const right = (c: MultiCase, got: Got[]) =>
  counted(c, got) && c.parts.every((w, i) => partRight(w, got[i]));

const RENAMED: Record<string, string> = { contact: 'contact_number' };
const COMPUTE = ['do:calculate', 'do:convert', 'do:date', 'do:time_in', 'answer'];
/** The 202 routing cases with their allowed labels (as bench/llm/decide.ts scores them). */
const ROUTING: { id: string; q: string; want: string[]; several: boolean }[] = [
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

const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] ?? 0;
const tokens = (chars: number) => Math.ceil(chars / CHARS_PER_TOKEN);

test('multi', async () => {
  const rp = new Replay();
  jest.mocked(askLlm).mockImplementation(async (prompt, _image, _onText, opts) => {
    const text = await rp.ask(current)(prompt, opts?.system ?? '', opts?.maxTokens ?? 0);
    return { text } as Awaited<ReturnType<typeof askLlm>>;
  });
  const HOWS = ['reply', 'always', 'fill'] as const;
  const got: Record<string, Record<string, Got[]>> = {
    reply: {},
    always: {},
    fill: {},
    words: {},
    several: {},
    list: {},
  };
  const splitReply: Record<string, string> = {};
  const gate: Record<string, string> = {};
  for (const c of MULTI_CASES) {
    // The app's design: the split pass, then each part.
    const splitId = `split:${c.id}`;
    current = splitId;
    const { parts, reply } = await splitRequest(c.q);
    splitReply[c.id] = reply;
    if (rp.done(splitId)) {
      const first = await part(rp, `part:${c.id}:0`, parts[0], undefined, 'reply');
      for (const how of HOWS) {
        const out = [first];
        for (let i = 1; i < parts.length; i++) {
          const prev = { q: parts[i - 1], a: c.parts[i - 1]?.said ?? 'Done.' };
          out.push(await part(rp, `${how}:${c.id}:${i}`, parts[i], prev, how));
        }
        got[how][c.id] = out;
      }
    }

    // The sorter replies with a word for each thing; each is filled from the whole request.
    const words = rp.ask(`words:${c.id}`);
    const labels = (await words(decidePrompt(c.q), WORDS_SYSTEM, 16))
      .split(/[,\n]/)
      .filter((w) => w.trim())
      .map((w) => decisionLabel(parseClassify(w, TOOLS)));
    got.words[c.id] = [];
    for (const label of labels)
      got.words[c.id].push(
        label.startsWith('do:') ? await fill(words, c.q, label.slice(3)) : { label },
      );

    // The sorter says "several": the gate before the split pass. A single request is sorted by it.
    const several = rp.ask(`several:${c.id}`);
    gate[c.id] = (await several(decidePrompt(c.q), SEVERAL_SYSTEM, 5)).trim();
    if (isSeveral(gate[c.id])) got.several[c.id] = parts.length > 1 ? got.reply[c.id] : [];
    else {
      const label = decisionLabel(parseClassify(gate[c.id], TOOLS));
      got.several[c.id] = [
        label.startsWith('do:') ? await fill(several, c.q, label.slice(3)) : { label },
      ];
    }

    // The sorter as today, and the argument step may return a list.
    const listId = `list:${c.id}`;
    current = listId;
    const d = decisionLabel((await decideRequest(c.q)).decision);
    got.list[c.id] = d.startsWith('do:') ? await fillList(rp.ask(listId), c.q, d.slice(3)) : [];
    if (!d.startsWith('do:')) got.list[c.id] = [{ label: d }];
  }

  // What the changed sorter prompts cost single requests: the 202 routing cases.
  const sorted: Record<'several' | 'words', Record<string, string>> = { several: {}, words: {} };
  for (const r of ROUTING) {
    sorted.several[r.id] = await rp.ask(`several202:${r.id}`)(decidePrompt(r.q), SEVERAL_SYSTEM, 5);
    sorted.words[r.id] = await rp.ask(`words202:${r.id}`)(decidePrompt(r.q), WORDS_SYSTEM, 16);
  }

  rp.finish(() => {
    const compound = MULTI_CASES.filter((c) => c.parts.length > 1);
    const single = MULTI_CASES.filter((c) => c.parts.length === 1);
    const score = (design: string) => {
      const g = (c: MultiCase) => got[design][c.id] ?? [];
      const n = (xs: MultiCase[], f: (c: MultiCase, x: Got[]) => boolean) =>
        xs.filter((c) => f(c, g(c))).length;
      return (
        `${frac(n(MULTI_CASES, right), MULTI_CASES.length)} ` +
        `(compound ${frac(n(compound, right), compound.length)}, parts counted ` +
        `${frac(n(compound, counted), compound.length)}; single ${frac(n(single, right), single.length)}, ` +
        `left single ${frac(n(single, counted), single.length)})`
      );
    };
    const ok202 = (design: 'several' | 'words') =>
      ROUTING.filter((r) => {
        const reply = sorted[design][r.id];
        const labels =
          design === 'words'
            ? reply
                .split(/[,\n]/)
                .filter((w) => w.trim())
                .map((w) => decisionLabel(parseClassify(w, TOOLS)))
            : [isSeveral(reply) ? 'several' : decisionLabel(parseClassify(reply, TOOLS))];
        // A routing case that is itself two things may be read as several.
        if (r.several && (labels.length > 1 || labels[0] === 'several')) return true;
        return labels.length === 1 && r.want.includes(labels[0]);
      }).length;
    const gateRight = MULTI_CASES.filter(
      (c) => isSeveral(gate[c.id]) === c.parts.length > 1,
    ).length;
    const replyTokens = (xs: MultiCase[]) => median(xs.map((c) => tokens(splitReply[c.id].length)));
    const misses = Object.keys(got).flatMap((design) =>
      MULTI_CASES.filter((c) => !right(c, got[design][c.id] ?? [])).map((c) => ({
        design,
        id: c.id,
        ...(design === 'several' ? { gate: gate[c.id] } : {}),
        ...(HOWS.includes(design as (typeof HOWS)[number]) ? { split: splitReply[c.id] } : {}),
        got: (got[design][c.id] ?? []).map(
          (x) => `${x.label}${x.error ? ` !${x.error}` : ''} ${JSON.stringify(x.args ?? {})}`,
        ),
      })),
    );
    return {
      line:
        `multi: split, then each part ${score('reply')}; later parts always with the part before ` +
        `${score('always')}, only their arguments ${score('fill')}; sorter with several words ` +
        `${score('words')}; sorter says several ${score('several')}, that gate right ` +
        `${frac(gateRight, MULTI_CASES.length)}; argument list ${score('list')}; the 202 routing ` +
        `cases with the "several" line ${frac(ok202('several'), ROUTING.length)}, with several ` +
        `words ${frac(ok202('words'), ROUTING.length)}; split pass: system ` +
        `${tokens(SPLIT_SYSTEM.length)} tokens kept, a request ` +
        `${median(MULTI_CASES.map((c) => tokens(splitPrompt(c.q).length)))} tokens read, reply ` +
        `${replyTokens(single)} tokens (single) or ${replyTokens(compound)} (compound)`,
      result: { misses, got, splitReply, gate, sorted },
    };
  });
});
