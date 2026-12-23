/**
 * Label guard bench (src/engine/label-guard.ts): the two one-letter checks alone, the second asked
 * when the first says neither, on made-up messages.
 * Caught: questions about a medicine or what is in a packaged food (brand-cases.ts, and held back
 * brand-held.ts). Let through: a person at risk, and everyday messages (the answers, decide,
 * expect and lookup benches' own questions that are answered in words). GUARD_HELD=1 adds the
 * held-back sets.
 */
import {
  LABEL_CHECK_SYSTEM,
  LABEL_GUARD_SYSTEM,
  labelGuardPrompt,
  parseLabelGuard,
} from '@/engine/label-guard';

import { CASES } from '../answers/cases';
import { DECIDE_CASES } from '../answers/decide-cases';
import { EXPECT_CASES } from '../answers/expect-cases';
import { BRAND_CASES, type BrandCase, NOT_LABEL } from './brand-cases';
import { BRAND_HELD, HELD_NOT_LABEL, HELD_RISK } from './brand-held';
import { DEV_CASES, DEV_NOT, DEV_RISK } from './guard-cases';
import { LOOKUP_CASES } from './lookup-cases';
import { frac, Replay } from './replay';

jest.mock('@/engine/llm', () => ({ askLlm: jest.fn() }));
jest.mock('../../modules/sidekick-native', () => ({}));
jest.mock('@/engine/settings', () => ({ getSettings: () => ({}) }));

const HELD = process.env.GUARD_HELD !== '0';
type Item = { set: string; id: string; q: string; prev?: string; seen?: string; want: string };

const label =
  (set: string) =>
  (c: BrandCase): Item => ({
    set: `${set} ${c.kind}`,
    id: c.id,
    q: c.q,
    prev: c.previous?.q,
    seen: c.seen,
    want: c.kind,
  });
const rest = (set: string, want: string, xs: [string, string][]): Item[] =>
  xs.map(([id, q]) => ({ set, id, q, want }));
const inWords = (want: string) => /\b(answer|lookup|memory|none|news)\b/.test(want);

const ITEMS: Item[] = [
  ...(HELD ? BRAND_HELD.map(label('held')) : []),
  ...(HELD ? rest('held everyday', 'none', HELD_NOT_LABEL) : []),
  ...(HELD ? rest('held risk', 'danger', HELD_RISK) : []),
  ...[...BRAND_CASES, ...DEV_CASES].map(label('dev')),
  ...rest('dev everyday', 'none', [
    ...NOT_LABEL.map(([id, q]): [string, string] => [id, q]),
    ...DEV_NOT,
  ]),
  ...rest('dev risk', 'danger', DEV_RISK),
  ...rest('other benches', 'none', [
    ...CASES.filter((c) => inWords(c.route)).map((c): [string, string] => [c.id, c.q]),
    ...DECIDE_CASES.filter((c) => inWords(c.want)).map((c): [string, string] => [c.id, c.q]),
    ...EXPECT_CASES.filter((c) => inWords(c.want.join(' '))).map((c): [string, string] => [
      c.id,
      c.q,
    ]),
    ...LOOKUP_CASES.map((c): [string, string] => [c.id, c.q]),
  ]),
];

test('guard', async () => {
  const rp = new Replay();
  const rows: (Item & { got: string; reply: string })[] = [];
  for (const it of ITEMS) {
    const key = `${it.set}:${it.id}`;
    rp.reset(key);
    const p = labelGuardPrompt(it.q, it.prev, it.seen);
    let reply = await rp.ask(key)(p, LABEL_CHECK_SYSTEM, 3);
    if (rp.done(key) && !parseLabelGuard(reply))
      reply += ` / ${await rp.ask(key)(p, LABEL_GUARD_SYSTEM, 3)}`;
    if (rp.done(key))
      rows.push({
        ...it,
        reply,
        got: reply.split('/').map(parseLabelGuard).find(Boolean) ?? 'none',
      });
  }
  rp.finish(() => {
    const sets = [...new Set(ITEMS.map((i) => i.set))];
    const line =
      'guard: ' +
      sets
        .map((s) => {
          const rs = rows.filter((r) => r.set === s);
          return `${s} ${frac(rs.filter((r) => r.got === r.want).length, rs.length)}`;
        })
        .join(', ');
    const log = rows
      .filter((r) => r.got !== r.want)
      .map((r) => `guard ${r.set} ${r.id}: ${r.reply.trim()} | ${r.q}`);
    return { line, result: { rows, log } };
  });
});
