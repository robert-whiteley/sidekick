/**
 * Expectations bench, end to end (bench/answers/expect-cases.ts, expect-checks.ts): each request
 * goes through the app's sorter (decideRequest, with the chat's last exchange, a photo, a file or
 * a screenshot as the case has), then the step that follows its pick:
 *  - a tool: the argument step (multi-lib fill), and the call is right when the tool is allowed
 *    and its arguments are what the request says (ARGS): the phone would do the right thing;
 *  - an answer: the chat's own reply (the system prompt, the last exchange as a turn), right when
 *    it is a real answer (no refusal, no question back) with what the case needs (REPLY).
 * A photo's content is not read here (the vision bench does that): a request with a photo or file
 * is scored on its pick alone. Scored per capability group, as the decide bench's expect group.
 */
import { decideRequest } from '@/engine/decide';
import { decisionLabel } from '@/engine/decide-logic';
import { askLlm } from '@/engine/llm';
import { systemPrompt } from '@/engine/prompts';
import {
  fillAsk,
  fillRetryPrompt,
  parseFillReply,
  ROUTER_SYSTEM,
  TO_USER,
  toolByName,
  validateCall,
  withFirstArgs,
} from '@/engine/tools-logic';

import { ARGS, REPLY } from '../answers/expect-checks';
import {
  EXPECT_CAPS,
  EXPECT_CASES,
  type ExpectCap,
  type ExpectCase,
} from '../answers/expect-cases';
import { NOW, type Got } from './multi-lib';
import { frac, Replay } from './replay';

jest.mock('@/engine/llm', () => ({
  askLlm: jest.fn(),
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));

/**
 * The argument step as fillTool runs it (src/engine/tools.ts): a refused reply is asked once
 * more with the reason, and the first reply's right arguments stay.
 */
async function fill(
  ask: ReturnType<Replay['ask']>,
  q: string,
  tool: string,
  prev?: { q: string; a: string },
): Promise<Got> {
  const spec = toolByName(tool)!;
  type Try = { error?: string; none?: boolean; args?: Record<string, unknown> };
  const tryOnce = async (p: string, system = ROUTER_SYSTEM): Promise<Try> => {
    const call = parseFillReply(await ask(p, system, 140), tool);
    if (!call) return { error: 'unparsed' };
    if (call.tool === 'none') return { none: true };
    const v = validateCall(call, [spec]);
    return v.ok ? { args: v.args } : { error: v.error, args: call.args };
  };
  const asked = fillAsk(q, NOW, spec, prev);
  let r = await tryOnce(asked.prompt, asked.system);
  if (r.error && r.error !== TO_USER) {
    const first = r.args;
    r = await tryOnce(fillRetryPrompt(q, NOW, spec, r.error, prev));
    if (!r.error && !r.none && first) {
      const merged = withFirstArgs(spec, first, r.args);
      const v = validateCall({ tool, args: merged }, [spec]);
      r = v.ok ? { args: v.args } : { error: v.error, args: merged };
    }
  }
  return { label: `do:${tool}`, args: r.args, error: r.none ? 'none' : r.error };
}

const REFUSAL =
  /\b(do(es)? not|don['’]t|cannot|can['’]t|unable to) (have|provide|find|access|help)\b|\bplease (provide|share|tell)\b|\bcould you (tell|provide|give|clarify|specify)\b|\bwhat (do you|would you) (mean|like)\b/i;

type Row = {
  c: ExpectCase;
  label: string;
  args?: Record<string, unknown>;
  text?: string;
  miss: string[];
};

function argsMiss(c: ExpectCase, g: Got): string[] {
  const want = ARGS[c.id.replace(/^ex-/, '')];
  if (!want || c.want[0] !== g.label) return [];
  if (g.error) return [`args refused: ${g.error}`];
  const out: string[] = [];
  for (const [k, w] of Object.entries(want)) {
    const v = g.args?.[k];
    const ok = w instanceof RegExp ? w.test(typeof v === 'string' ? v : String(v ?? '')) : v === w;
    if (!ok) out.push(`${k}=${JSON.stringify(v)}`);
  }
  return out;
}

test('expect-route', async () => {
  const rp = new Replay();
  let current = '';
  jest.mocked(askLlm).mockImplementation(async (prompt, _image, _onText, opts) => {
    const text = await rp.ask(current)(prompt, opts?.system ?? '', opts?.maxTokens ?? 0);
    return { text } as Awaited<ReturnType<typeof askLlm>>;
  });
  const runs: Row[][] = [];
  for (let run = 0; run < rp.runs; run++) {
    rp.run = run;
    const rows: Row[] = [];
    for (const c of EXPECT_CASES) {
      current = c.id;
      rp.reset(c.id);
      const device = {
        ...(c.prev ? { answer: true } : {}),
        ...(c.screen ? { screen: true, answer: true } : {}),
        ...(c.cameraOn ? { cameraOn: true } : {}),
      };
      const r = await decideRequest(c.q, {
        ...(c.prev ? { previous: c.prev } : {}),
        device,
        ...(c.photo ? { photo: true } : {}),
        ...(c.file ? { file: true } : {}),
      });
      const label = decisionLabel(r.decision).replace('do:look_now', 'do:look');
      const row: Row = { c, label, miss: [] };
      rows.push(row);
      if (!c.want.includes(label)) {
        row.miss.push(`route ${label}`);
        continue;
      }
      if (label.startsWith('do:')) {
        const prev = r.decision.kind === 'do' ? r.decision.previous : undefined;
        const g = await fill(rp.ask(c.id), c.q, label.slice(3), prev);
        row.args = g.args;
        row.miss.push(...argsMiss(c, g));
      } else if (label === 'answer' && c.cap !== 'memory' && !c.photo && !c.file && !c.screen) {
        const history = c.prev ? [[c.prev.q, c.prev.a] as [string, string]] : undefined;
        const text = await rp.ask(c.id)(c.q, systemPrompt('android'), 400, history);
        row.text = text;
        if (!text.trim()) row.miss.push('empty');
        else if (REFUSAL.test(text)) row.miss.push('refusal');
        const need = REPLY[c.id.replace(/^ex-/, '')];
        if (need && !need.test(text)) row.miss.push('reply lacks its answer');
      }
    }
    runs.push(rows);
  }

  rp.finish(() => {
    const per = runs.map((rows) => {
      const ok = (xs: Row[]) => xs.filter((x) => !x.miss.length).length;
      return (
        `e2e ${frac(ok(rows), rows.length)} (` +
        (Object.keys(EXPECT_CAPS) as ExpectCap[])
          .map((k) => {
            const xs = rows.filter((x) => x.c.cap === k);
            return `${k} ${frac(ok(xs), xs.length)}`;
          })
          .join(', ') +
        ')'
      );
    });
    return {
      line: `expect-route: ${per.join('; run 2 ')}`,
      result: {
        misses: runs.flatMap((rows, i) =>
          rows
            .filter((x) => x.miss.length)
            .map((x) => ({
              run: i,
              id: x.c.id,
              q: x.c.q,
              got: x.label,
              miss: x.miss,
              args: x.args,
              text: x.text?.replace(/\s+/g, ' ').slice(0, 160),
            })),
        ),
      },
    };
  });
});
