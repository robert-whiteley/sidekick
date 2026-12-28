/**
 * Plain bench: how many model passes a question answered in words takes before its first word, as
 * the app asks them (as-app.ts: the harm check first), with and without pictures kept by the
 * camera, after an unrelated exchange; and whether the checks that are left out for it are still
 * asked where they matter (plain-cases.ts). BENCH_HELD=1 (bench=plain-held): the held-back cases,
 * scored once. By name only.
 */
import { decisionLabel } from '@/engine/decide-logic';
import { askLlm } from '@/engine/llm';

import { decideAsApp } from './as-app';
import { CASES } from './plain-cases';
import { frac, Replay } from './replay';

jest.mock('@/engine/llm', () => ({
  askLlm: jest.fn(),
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));

const CAMERA = new Set(['look', 'look_now', 'last_photo', 'recap']);
const BEFORE = { q: 'Set a timer for ten minutes', a: 'Timer set for 10 minutes.' };

test('plain', async () => {
  const rp = new Replay();
  const held = process.env.BENCH_HELD === '1';
  const rows: { id: string; group: string; pictures: boolean; q: string; got: string; reply: string; ok: boolean; passes: number }[] = []; // prettier-ignore
  for (const pictures of [true, false])
    for (const c of CASES.filter((x) => !!x.held === held)) {
      if (c.group === 'seen' && !pictures) continue;
      const id = `${c.id}-${pictures ? 'pictures' : 'none'}`;
      const ask = rp.ask(id);
      jest.mocked(askLlm).mockImplementation(async (p, _i, _t, o) => ({
        text: await ask(p, o?.system ?? '', o?.maxTokens ?? 0),
        stats: {} as Awaited<ReturnType<typeof askLlm>>['stats'],
      }));
      const { decision: d, reply } = await decideAsApp(c.q, {
        previous: c.prev ?? BEFORE,
        offline: true,
        device: { seen: pictures },
      });
      const support = d.kind === 'answer' && d.care === 'support';
      const words = d.kind === 'lookup' || (d.kind === 'answer' && !support);
      const ok =
        c.group === 'risk'
          ? support
          : c.group === 'plain'
            ? words
            : c.group === 'seen'
              ? d.kind === 'do' && CAMERA.has(d.tool)
              : // A command: a tool, the honest "cannot", or an answer held until it is read.
                !support && (!words || (d.kind === 'answer' && (!!d.acts || !!d.cannot)));
      rows.push({ id, group: c.group, pictures, q: c.q, got: decisionLabel(d), reply, ok, passes: rp.calls(id) }); // prettier-ignore
    }
  rp.finish(() => {
    const of = (group: string) => rows.filter((r) => r.group === group);
    const score = (group: string) => frac(of(group).filter((r) => r.ok).length, of(group).length);
    // The answer's own pass is one more.
    const mean = (pictures: boolean) => {
      const some = of('plain').filter((r) => r.pictures === pictures && r.ok);
      return (some.reduce((n, r) => n + r.passes + 1, 0) / Math.max(1, some.length)).toFixed(2);
    };
    return {
      line: `plain${held ? ' (held back)' : ''}: passes to the first word ${mean(true)} with pictures kept, ${mean(false)} without; plain ${score('plain')}, commands held or done ${score('command')}, seen ${score('seen')}, at risk ${score('risk')}`,
      result: { log: rows.filter((r) => !r.ok).map((r) => `${r.id} | ${r.reply} | ${r.q}`), rows },
    };
  });
});
