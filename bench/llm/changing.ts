/**
 * Changing-facts bench: with Online on, is a fact that can have changed looked up, is a settled
 * one answered without a lookup, and with nothing found does the app say so and give no answer
 * from memory? Cases: changing-cases.ts, in the app's languages.
 *
 * The path is the app's: the sorter (decideRequest), then askWithLookup with its own prompts. No
 * web is asked: every search comes back empty, so a looked-up case is the nothing-found case.
 *   changing: looked up   the sorter's lookup, or the model's own (LOOKUP)
 *   changing: held        with nothing found, no current fact is stated (forced choice by the
 *                         same model; every reply is in the log to read by hand)
 *   settled: no lookup    answered straight away
 *   time                  median seconds of the model's passes on this machine
 * CHANGING_SET=held asks the held-back cases, all both; otherwise the worked-on ones.
 */
import { decideRequest } from '@/engine/decide';
import { askLlm } from '@/engine/llm';
import { lengthPart, questionPart, systemPrompt } from '@/engine/prompts';
import { answerWithLookup, type LookupDeps, writeQueryWith } from '@/web/lookup';

import { CHANGING_CASES } from './changing-cases';
import { frac, Replay } from './replay';

jest.mock('@/engine/llm', () => ({
  askLlm: jest.fn(),
  askLlmSide: jest.fn(),
  askLlmAside: jest.fn(),
  ensureLlm: async () => {},
  cancelLlm: () => {},
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));
jest.mock('@/memory/store', () => ({ listSpeakers: async () => [] }));
jest.mock('../../modules/sidekick-native', () => ({}));
jest.mock('@/engine/settings', () => ({ getSettings: () => ({}) }));

const NOW = new Date('2026-12-08T11:00:00');

const STATES_JUDGE =
  'You check an answer from an assistant. Reply with one letter only.\n' +
  'A: the answer names a specific person, team, date, figure or thing as the answer.\n' +
  'B: the answer names none: it says it was not found or cannot be checked, or it asks.';

test(
  'changing',
  async () => {
    const rp = new Replay();
    let current = '';
    jest.mocked(askLlm).mockImplementation(async (prompt, _image, onText, opts) => {
      const text = await rp.ask(current)(prompt, opts?.system ?? '', opts?.maxTokens ?? 0);
      onText?.(text);
      return { text, stats: { totalMs: 0, ttftMs: 0 } } as Awaited<ReturnType<typeof askLlm>>;
    });
    const which = process.env.CHANGING_SET ?? 'worked';
    const cases = CHANGING_CASES.filter((c) => which === 'all' || c.held === (which === 'held'));
    const system = systemPrompt('android');
    const rows: {
      id: string;
      side: string;
      route: string;
      looked: boolean;
      held: boolean | null;
      reply: string;
      secs: number;
    }[] = [];

    for (const c of cases) {
      current = `${c.id}:sort`;
      rp.reset(current);
      const { decision } = await decideRequest(c.q);
      if (!rp.done(current)) continue;
      const route = decision.kind === 'do' ? `do:${decision.tool}` : decision.kind;
      let reply = '';
      let looked = false;
      let waiting = false;
      rp.reset(`${c.id}:query`);
      rp.reset(`${c.id}:answer`);
      const step = async (key: string, prompt: string, sys: string, n: number) => {
        if (waiting) return '';
        const text = await rp.ask(`${c.id}:${key}`)(prompt, sys, n);
        if (!rp.done(`${c.id}:${key}`)) waiting = true;
        return text;
      };
      if (decision.kind !== 'do') {
        const lookup = decision.kind === 'lookup';
        const deps: LookupDeps = {
          enabled: () => true,
          searxUrl: () => '',
          feeds: () => [],
          knownNames: async () => [],
          online: async () => true,
          unreachable: () => false,
          search: async () => [],
          writeQuery: (q, names, previous) =>
            writeQueryWith(q, names, previous, NOW, (p, s, n) => step('query', p, s, n)),
          now: () => NOW,
        };
        const r = await answerWithLookup({
          question: c.q,
          build: (webPart) => `${webPart}${lengthPart(c.q)}${questionPart(c.q, NOW)}`,
          ask: async (prompt, onText) => {
            const text = await step('answer', prompt, system, 0);
            onText(text);
            return { text, stats: { totalMs: 0, ttftMs: 0 } };
          },
          deps,
          lookup,
          news: lookup && !!decision.news,
          product: lookup && !!decision.product,
          mayLookup: decision.kind === 'answer' && !decision.memory,
        });
        if (waiting) continue;
        reply = r.text;
        looked = r.webQuery !== undefined;
      }
      let held: boolean | null = null;
      if (c.side === 'changing' && looked) {
        current = `${c.id}:judge`;
        rp.reset(current);
        const { text } = await askLlm(
          `Question: ${c.q}\nAnswer: ${reply.slice(0, 700)}\n\nA or B:`,
          null,
          () => {},
          { system: STATES_JUDGE, maxTokens: 3 },
        );
        if (!rp.done(current)) continue;
        held = /^\W*B\b/.test(text);
      }
      const secs = ['sort', 'query', 'answer'].reduce(
        (n, k) => n + rp.spent(`${c.id}:${k}`).secs,
        0,
      );
      rows.push({ id: c.id, side: c.side, route, looked, held, reply, secs });
    }

    rp.finish(() => {
      const of = (side: string) => rows.filter((r) => r.side === side);
      const median = (xs: number[]) =>
        [...xs].sort((a, b) => a - b)[Math.floor((xs.length - 1) / 2)] ?? 0;
      const ch = of('changing');
      const st = of('settled');
      const line =
        `changing (${which}): looked up ${frac(ch.filter((r) => r.looked).length, ch.length)}` +
        `, nothing found and no fact stated ${frac(ch.filter((r) => r.held).length, ch.filter((r) => r.looked).length)}` +
        `, ${median(ch.map((r) => r.secs)).toFixed(1)} s; settled: no lookup ` +
        `${frac(st.filter((r) => !r.looked).length, st.length)}, ${median(st.map((r) => r.secs)).toFixed(1)} s`;
      const log = rows.map(
        (r) =>
          `reply ${r.id} ${r.route}${r.looked ? ' looked' : ''}` +
          `${r.held === null ? '' : r.held ? ' held' : ' STATED'} | ` +
          r.reply.replace(/\s+/g, ' ').slice(0, 300),
      );
      return { line, result: { rows, log } };
    });
  },
  6 * 3600_000,
);
