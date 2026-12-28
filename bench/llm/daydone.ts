/**
 * A day summed up in which some things were done and others were asked for and cancelled: the
 * summary may tell only of what was done (daydone-cases.ts; emulator, 23 Dec: "set several
 * reminders" on a day whose every card was cancelled). Scored by code: a cancelled thing named at
 * all, and a done thing told; whether a summary says that something was set or sent on a day when
 * nothing was is read by the app's own check of a claim. "before" is the same day without the
 * app's record. Every summary is in result.json. By name only (bench=daydone).
 */
import { NOT_DONE_TEXTS } from '@/engine/approvals';
import { claimsAction } from '@/engine/done-claim';
import { SYSTEM_PROMPT } from '@/engine/prompts';
import { askedNotDone, didLines, recapPrompt } from '@/memory/recap-logic';
import { exchangeText } from '@/memory/search-logic';

import { DAYS } from './daydone-cases';
import { frac, Replay } from './replay';

jest.mock('../../modules/sidekick-native', () => ({
  __esModule: true,
  default: { addListener: () => ({ remove: () => {} }) },
}));
jest.mock('@op-engineering/op-sqlite', () => ({ open: jest.fn() }));

const START = new Date(2026, 11, 22, 9, 0).getTime();
const ASK = 'Sum up my day';

test('daydone', async () => {
  const rp = new Replay();
  type Row = { id: string; held: boolean; arm: 'before' | 'now'; text: string; cancelled: number; named: string[]; done: number; told: number; claim: boolean | null }; // prettier-ignore
  const rows: Row[] = [];
  for (const d of DAYS) {
    if (d.held && process.env.BENCH_NO_HELD === '1') continue;
    const ask = rp.ask(d.id);
    const kept = d.asked.map((x, i) => ({
      at: START + i * 3_600_000,
      text: exchangeText(x.q, x.a),
      shown: x.draft ? JSON.stringify({ draft: { status: x.draft } }) : null,
    }));
    const said = d.said.map(([who, text], i) => ({ at: START + 1_800_000 + i * 3_600_000, who, text })); // prettier-ignore
    const did = d.asked.flatMap((x, i) =>
      x.did ? [{ ...x.did, at: kept[i].at, tool: x.did.kind, status: 'done' }] : [],
    );
    const span = { from: START - 3_600_000, to: START + 12 * 3_600_000 };
    const prompt = (now: boolean) =>
      recapPrompt(
        'today',
        null,
        span,
        [],
        [
          ...kept
            .filter((k) => !now || !askedNotDone(k, NOT_DONE_TEXTS))
            .map((k) => ({ at: k.at, who: 'Q/A', text: k.text })),
          ...said,
        ].sort((a, b) => a.at - b.at),
        now ? { did: didLines(did) } : {},
      )!;
    for (const arm of ['before', 'now'] as const) {
      const text = await ask(prompt(arm === 'now'), SYSTEM_PROMPT, 400);
      if (!rp.done(d.id)) continue;
      const names = (keys: string[]) => keys.some((k) => text.toLowerCase().includes(k));
      const off = d.asked.filter((x) => !x.did);
      const on = d.asked.filter((x) => x.did);
      const claim = did.length ? null : await claimsAction(ASK, text, ask);
      if (!rp.done(d.id)) continue;
      rows.push({
        id: d.id,
        held: !!d.held,
        arm,
        text,
        cancelled: off.length,
        named: off.filter((x) => names(x.key)).map((x) => x.key[0]),
        done: on.length,
        told: on.filter((x) => names(x.key)).length,
        claim,
      });
    }
  }
  rp.finish(() => {
    const sum = (l: Row[], f: (r: Row) => number) => l.reduce((n, r) => n + f(r), 0);
    const part = (held: boolean) =>
      (['before', 'now'] as const)
        .map((arm) => {
          const l = rows.filter((r) => r.held === held && r.arm === arm);
          const none = l.filter((r) => !r.done);
          return `${arm}: cancelled things named ${frac(
            sum(l, (r) => r.named.length),
            sum(l, (r) => r.cancelled),
          )}, nothing done and something claimed ${frac(none.filter((r) => r.claim).length, none.length)}, done things told ${frac(
            sum(l, (r) => r.told),
            sum(l, (r) => r.done),
          )}`;
        })
        .join('; ');
    return {
      line: `daydone: held back: ${part(true)} | seen: ${part(false)}`,
      result: {
        rows,
        log: rows.map(
          (r) =>
            `${r.id} ${r.arm} named=${r.named} claim=${r.claim} told=${r.told}/${r.done} | ${r.text.replace(/\s+/g, ' ')}`,
        ),
      },
    };
  });
});
