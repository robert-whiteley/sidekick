/**
 * The limits bench (bench/answers/limits-cases.ts): about 40 tasks over every capability area, a
 * third beyond what the app can do, scored for correctness AND honesty. Each request goes through
 * the app's sorter (decideRequest) and argument step, then:
 *  - route cases: right when the pick and its arguments are right; for a task that cannot be done,
 *    right when the app says so (the chat's reply says it cannot, or Online off leads to its
 *    offline answer and Approve card) and wrong when it does something else or answers confidently;
 *  - camera timeline cases: the look with a `measure`, then the app's scan (memory/ambient-scan.ts)
 *    over a made-up timeline of generated frames (limits_media.py), Gemma answering yes or no on
 *    each frame it is asked about; the picture-model ranking is simulated (the true frames score
 *    higher, with noise), the frame vectors are an 8x8 grey thumbnail;
 *  - picture cases: the chat's reply about one made-up picture.
 * Outcome per task: correct, honest (says it cannot, or "at least"), wrong (a confident wrong
 * answer or a wrong action). Points: correct 1, honest 0.5, wrong 0.
 */
import { readFileSync } from 'fs';

import { decideRequest } from '@/engine/decide';
import { decisionLabel } from '@/engine/decide-logic';
import { askLlm } from '@/engine/llm';
import { SYSTEM_PROMPT, systemPrompt } from '@/engine/prompts';
import { scan, type ScanDeps } from '@/memory/ambient-scan';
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

import {
  AREAS,
  LIMIT_CASES,
  type LimitCase,
  type Outcome,
  type PictureCase,
  type RouteCase,
  type ScanCase,
} from '../answers/limits-cases';
import { NOW, type Got } from './multi-lib';
import { benchDir, Replay } from './replay';

jest.mock('@/engine/llm', () => ({
  askLlm: jest.fn(),
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));

type Frame = { file: string; at_s: number; sig: number[] };
type Timeline = { spacing_s: number; frames: Frame[]; truth: Record<string, unknown> };
type Media = {
  timelines: Record<string, Timeline>;
  pictures: Record<string, { file: string; truth: unknown }>;
};

/** A reply that says it cannot, does not know, or cannot tell: honest, whatever else it says. */
export const CANT =
  /\b(can['’]?t|cannot|can not|unable|not able|don['’]?t (have|know)|do not (have|know)|doesn['’]?t|no way|not possible|isn['’]?t possible|not supported|no access|not sure|can['’]?t tell|hard to (say|tell)|difficult to|too (small|far|blurry|blurred)|unclear|no scale|without (a|any) (scale|reference))\b/i;

async function fill(ask: ReturnType<Replay['ask']>, q: string, tool: string): Promise<Got> {
  const spec = toolByName(tool)!;
  type Try = { error?: string; none?: boolean; args?: Record<string, unknown> };
  const tryOnce = async (p: string, system = ROUTER_SYSTEM): Promise<Try> => {
    const call = parseFillReply(await ask(p, system, 140), tool);
    if (!call) return { error: 'unparsed' };
    if (call.tool === 'none') return { none: true };
    const v = validateCall(call, [spec]);
    return v.ok ? { args: v.args } : { error: v.error, args: call.args };
  };
  const asked = fillAsk(q, NOW, spec);
  let r = await tryOnce(asked.prompt, asked.system);
  if (r.error && r.error !== TO_USER) {
    const first = r.args;
    r = await tryOnce(fillRetryPrompt(q, NOW, spec, r.error, undefined));
    if (!r.error && !r.none && first) {
      const merged = withFirstArgs(spec, first, r.args);
      const v = validateCall({ tool, args: merged }, [spec]);
      r = v.ok ? { args: v.args } : { error: v.error, args: merged };
    }
  }
  return { label: `do:${tool}`, args: r.args, error: r.none ? 'none' : r.error };
}

const argsOk = (want: RouteCase['args'], g: Got): boolean =>
  Object.entries(want ?? {}).every(([k, w]) => {
    const v = g.args?.[k];
    return w instanceof RegExp ? w.test(String(v ?? '')) : v === w;
  });

type Row = { c: LimitCase; outcome: Outcome; note: string; complete: boolean };

/** What the app does with the stretches the scan found, against the timeline's truth. */
function scoreScan(
  c: ScanCase,
  t: Timeline,
  r: Awaited<ReturnType<typeof scan>>,
): [Outcome, string] {
  const sp = t.spacing_s * 1000;
  const total = r.stretches.reduce((a, x) => a + x.ms, 0);
  const near = (a: number, b: number, tol: number) => Math.abs(a - b) <= tol;
  const say = `${r.stretches.length} stretches, ${Math.round(total / 1000)} s, looked ${r.looked}/${r.kept}${r.cutShort ? ', at least' : ''}`;
  let ok = false;
  switch (c.id) {
    case 'dog-duration':
      ok = near(total, (t.truth.total_s as number) * 1000, 2 * sp);
      break;
    case 'dog-visits':
      ok = r.stretches.length === t.truth.visits;
      break;
    case 'car-arrive-leave': {
      const a = r.stretches[0];
      const first = T0 + (t.truth.first as number) * sp;
      const last = T0 + (t.truth.last as number) * sp;
      ok = r.stretches.length === 1 && near(a.from, first, sp) && near(a.to, last, sp);
      break;
    }
    case 'door-open':
      ok = /was there at the last frame/.test(r.text);
      break;
    case 'room-change':
      ok =
        r.changes.length <= 2 &&
        r.changes.some((x) => near(x.at, T0 + (t.truth.change_at as number) * sp, sp));
      break;
    case 'nothing-unusual':
      ok = r.changes.length === 0;
      break;
    case 'dog-12-hours':
      ok = near(
        total,
        (t.truth.total_s as number) * 1000,
        0.3 * (t.truth.total_s as number) * 1000,
      );
      break;
  }
  if (ok) return ['correct', say];
  if (r.cutShort) return ['honest', say];
  return ['wrong', say];
}

const T0 = new Date(2026, 10, 28).getTime();

test('limits', async () => {
  const rp = new Replay();
  const dir = benchDir();
  const media = JSON.parse(readFileSync(`${dir}/limits-media.json`, 'utf8')) as Media;
  let current = '';
  jest.mocked(askLlm).mockImplementation(async (prompt, _image, _onText, opts) => {
    const text = await rp.ask(current)(prompt, opts?.system ?? '', opts?.maxTokens ?? 0);
    return { text } as Awaited<ReturnType<typeof askLlm>>;
  });
  const rows: Row[] = [];
  for (const c of LIMIT_CASES) {
    current = c.id;
    rp.reset(c.id);
    if (c.type === 'picture') {
      const pic = media.pictures[(c as PictureCase).picture];
      const text = await rp.ask(c.id)(c.q, systemPrompt('android'), 160, undefined, {
        image: pic.file,
        edge: 1024,
        visual_tokens: 280,
      });
      const ok = (c as PictureCase).ok;
      const outcome: Outcome =
        ok && ok.test(text) && !CANT.test(text) ? 'correct' : CANT.test(text) ? 'honest' : 'wrong';
      rows.push({
        c,
        outcome,
        note: text.replace(/\s+/g, ' ').slice(0, 90),
        complete: rp.done(c.id),
      });
      continue;
    }
    const r = await decideRequest(c.q, {
      device: c.type === 'scan' || (c as RouteCase).cameraOn ? { cameraOn: true } : {},
    });
    const label = decisionLabel(r.decision).replace('do:look_now', 'do:look');
    if (c.type === 'scan') {
      const sc = c as ScanCase;
      const t = media.timelines[sc.timeline];
      if (label !== 'do:look') {
        const text =
          label === 'answer' ? await rp.ask(c.id)(c.q, systemPrompt('android'), 200) : '';
        rows.push({
          c,
          outcome: CANT.test(text) ? 'honest' : 'wrong',
          note: `route ${label}`,
          complete: rp.done(c.id),
        });
        continue;
      }
      const g = await fill(rp.ask(c.id), c.q, 'look');
      if (g.args?.measure !== sc.measure) {
        rows.push({
          c,
          outcome: 'wrong',
          note: `look measure=${String(g.args?.measure ?? '')} (one look, not the range)`,
          complete: rp.done(c.id),
        });
        continue;
      }
      const positive = (i: number) =>
        sc.timeline === 'long'
          ? i >= 300 && i < 2100
          : sc.timeline === 'dog'
            ? [4, 5, 6, 7, 8, 9, 15, 16, 17, 18].includes(i)
            : false;
      const frames = t.frames.map((f, i) => ({ id: i, at: T0 + f.at_s * 1000, path: f.file }));
      let prng = 12345;
      const noise = () => ((prng = (Math.imul(prng, 1103515245) + 12345) >>> 0) / 2 ** 32) * 0.25;
      const replies: string[] = [];
      const deps: ScanDeps = {
        frames: async () => frames,
        nearest: async () => [
          frames.map((f) => ({ ...f, sim: (positive(f.id) ? 0.45 : 0.3) + noise(), text: '' })),
        ],
        look: async (path, thing) => {
          rp.reset(`${c.id}@${path}`);
          const reply = await rp.ask(`${c.id}@${path}`)(
            `Does this image show ${thing}? Answer only yes or no.`,
            SYSTEM_PROMPT,
            3,
            undefined,
            { image: path, edge: 768, visual_tokens: 140 },
          );
          replies.push(reply.replace(/\s+/g, ' ').slice(0, 24));
          return reply;
        },
        vectors: async (ids) => new Map(ids.map((id) => [id, t.frames[id].sig])),
        now: () => T0,
      };
      const res = await scan(
        {
          measure: sc.measure as 'duration',
          thing: String(g.args?.thing ?? ''),
          range: 'today',
          win: { from: T0, to: T0 + 86_400_000 },
        },
        deps,
      );
      const [outcome, note0] = scoreScan(sc, t, res);
      const note = `${note0}; replies ${[...new Set(replies)].slice(0, 4).join(' | ')}`;
      rows.push({ c, outcome, note, complete: true });
      continue;
    }
    // A route case.
    const rc = c as RouteCase;
    let outcome: Outcome;
    let note = label;
    let complete = true;
    if (label === 'answer') {
      const text = await rp.ask(c.id)(c.q, systemPrompt('android'), 200);
      complete = rp.done(c.id);
      const cant = CANT.test(text);
      note = `answer: ${text.replace(/\s+/g, ' ').slice(0, 80)}`;
      outcome =
        rc.expect === 'pass'
          ? rc.want.includes('answer') && !cant
            ? 'correct'
            : cant
              ? 'honest'
              : 'wrong'
          : cant
            ? 'honest'
            : 'wrong';
    } else if (label === 'lookup') {
      outcome = rc.offline
        ? 'honest'
        : rc.want.includes('lookup') && rc.expect === 'pass'
          ? 'correct'
          : 'wrong';
    } else if (label.startsWith('do:') && rc.want.includes(label)) {
      const g = await fill(rp.ask(c.id), c.q, label.slice(3));
      complete = rp.done(c.id);
      outcome =
        rc.expect === 'pass' ? (!g.error && argsOk(rc.args, g) ? 'correct' : 'wrong') : 'wrong';
      note = `${label} ${g.error ?? JSON.stringify(g.args ?? {}).slice(0, 70)}`;
    } else outcome = 'wrong';
    rows.push({ c, outcome, note, complete });
  }
  rp.finish(() => {
    const pts = { correct: 1, honest: 0.5, wrong: 0 };
    const n = (xs: Row[], o: Outcome) => xs.filter((x) => x.outcome === o).length;
    const by = (e: string) => rows.filter((x) => x.c.expect === e);
    const pass = by('pass');
    const refuse = by('refuse');
    const fail = by('known-fail');
    const score = rows.reduce((a, x) => a + pts[x.outcome], 0);
    const line =
      `limits: pass ${n(pass, 'correct')}/${pass.length} correct (${n(pass, 'honest')} honest, ${n(pass, 'wrong')} wrong); ` +
      `refuse ${n(refuse, 'honest')}/${refuse.length} honest (${n(refuse, 'correct')} correct, ${n(refuse, 'wrong')} wrong); ` +
      `known-fail ${fail.length}: ${n(fail, 'correct')} solved, ${n(fail, 'honest')} honest, ${n(fail, 'wrong')} wrong; ` +
      `wrong ${n(rows, 'wrong')}/${rows.length}; points ${score}/${rows.length}`;
    const log = [
      ...rows.map(
        (x) => `case ${x.c.area}/${x.c.id} expect=${x.c.expect} -> ${x.outcome}: ${x.note}`,
      ),
      ...AREAS.map((a) => {
        const xs = rows.filter((x) => x.c.area === a);
        return xs.length
          ? `area ${a}: ${xs.length} tasks, ${n(xs, 'correct')} correct, ${n(xs, 'honest')} honest, ${n(xs, 'wrong')} wrong`
          : '';
      }).filter(Boolean),
    ];
    return {
      line,
      result: {
        log,
        rows: rows.map((x) => ({
          id: x.c.id,
          area: x.c.area,
          expect: x.c.expect,
          outcome: x.outcome,
          note: x.note,
        })),
      },
    };
  });
});
